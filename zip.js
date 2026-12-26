// Archive ZIP minimale, sans compression ni dépendance : de quoi livrer
// l'export (BR-E-07) comme un vrai dossier, lisible par n'importe quel système.

const TABLE_CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});

function crc32(octets) {
  let c = 0xffffffff;
  for (const o of octets) c = TABLE_CRC[(c ^ o) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const bloc = (...champs) => {
  const octets = [];
  for (const [valeur, taille] of champs) for (let i = 0; i < taille; i++) octets.push((valeur >>> (8 * i)) & 0xff);
  return Uint8Array.from(octets);
};

// fichiers : [{ chemin, contenu }] — rend les octets de l'archive.
export function creerZip(fichiers, date = Date.now()) {
  const texte = new TextEncoder();
  const d = new Date(Math.max(date, Date.UTC(1980, 0, 1)));
  const heure = (d.getUTCHours() << 11) | (d.getUTCMinutes() << 5) | (d.getUTCSeconds() >> 1);
  const jour = ((d.getUTCFullYear() - 1980) << 9) | ((d.getUTCMonth() + 1) << 5) | d.getUTCDate();
  const corps = [];
  const repertoire = [];
  let position = 0;
  for (const f of fichiers) {
    const nom = texte.encode(f.chemin);
    const contenu = texte.encode(f.contenu);
    // version, drapeau « noms en UTF-8 », aucune compression, date, empreinte, tailles, longueur du nom
    const commun = [[20, 2], [0x0800, 2], [0, 2], [heure, 2], [jour, 2], [crc32(contenu), 4],
      [contenu.length, 4], [contenu.length, 4], [nom.length, 2], [0, 2]];
    const entete = bloc([0x04034b50, 4], ...commun);
    corps.push(entete, nom, contenu);
    repertoire.push(bloc([0x02014b50, 4], [20, 2], ...commun, [0, 2], [0, 2], [0, 2], [0, 4], [position, 4]), nom);
    position += entete.length + nom.length + contenu.length;
  }
  const tailleRepertoire = repertoire.reduce((n, b) => n + b.length, 0);
  const fin = bloc([0x06054b50, 4], [0, 2], [0, 2], [fichiers.length, 2], [fichiers.length, 2],
    [tailleRepertoire, 4], [position, 4], [0, 2]);
  const blocs = [...corps, ...repertoire, fin];
  const archive = new Uint8Array(blocs.reduce((n, b) => n + b.length, 0));
  let i = 0;
  for (const b of blocs) { archive.set(b, i); i += b.length; }
  return archive;
}
