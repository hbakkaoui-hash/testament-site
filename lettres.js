// Lettres types : textes à trous, dans lettres/<langue>.json.
// Un champ s'écrit {nom}. Un paragraphe qui commence par « ? » est facultatif :
// il n'est gardé que si tous ses champs sont remplis, pour qu'une personne qui
// ne remplit que l'essentiel obtienne quand même une lettre complète.

const recueils = {};

export async function chargerLettres(langue) {
  if (!recueils[langue]) {
    const reponse = await fetch(new URL(`./lettres/${langue}.json`, import.meta.url));
    if (!reponse.ok) throw new Error(`lettres ${langue} : HTTP ${reponse.status}`);
    recueils[langue] = await reponse.json();
  }
  return recueils[langue];
}

export const lettresChargees = (langue) => recueils[langue] || null;

const CHAMP = /\{(\w+)\}/g;
const champsDuTexte = (s) => [...s.matchAll(CHAMP)].map((m) => m[1]);

// Les champs d'une lettre, dans l'ordre de lecture ; `facultatif` si le champ
// n'apparaît que dans des paragraphes facultatifs.
export function champsDe(lettre) {
  const obligatoires = new Set(champsDuTexte(lettre.sujet));
  const ordre = [...obligatoires];
  for (const p of lettre.texte.split('\n\n')) {
    for (const c of champsDuTexte(p)) {
      if (!ordre.includes(c)) ordre.push(c);
      if (!p.startsWith('?')) obligatoires.add(c);
    }
  }
  // La signature se remplit en dernier, comme sur une vraie lettre.
  return ordre.sort((a, b) => (a === 'signature') - (b === 'signature'))
    .map((nom) => ({ nom, facultatif: !obligatoires.has(nom) }));
}

const valeurDe = (valeurs, nom) => String(valeurs[nom] ?? '').trim().replace(/[.\s]+$/, '');

// Découpe la lettre en paragraphes de morceaux : texte, champ rempli, ou blanc.
export function paragraphes(lettre, valeurs, champs) {
  return lettre.texte.split('\n\n').map((brut) => {
    const facultatif = brut.startsWith('?');
    const texte = facultatif ? brut.slice(1) : brut;
    const noms = champsDuTexte(texte);
    const morceaux = texte.split(/(\{\w+\})/).filter(Boolean).map((m) => {
      const nom = /^\{(\w+)\}$/.exec(m)?.[1];
      if (!nom) return { texte: m };
      const v = valeurDe(valeurs, nom);
      return v ? { texte: v, rempli: true } : { texte: `[${champs[nom][2]}]`, blanc: true };
    });
    return { facultatif, omis: facultatif && noms.some((n) => !valeurDe(valeurs, n)), morceaux };
  });
}

export function composer(lettre, valeurs, champs) {
  const remplacer = (s) => s.replace(CHAMP, (_, n) => valeurDe(valeurs, n) || `[${champs[n][2]}]`);
  return {
    sujet: remplacer(lettre.sujet),
    note: lettre.note,
    texte: paragraphes(lettre, valeurs, champs).filter((p) => !p.omis)
      .map((p) => p.morceaux.map((m) => m.texte).join('')).join('\n\n'),
  };
}

// Espaces encore à remplir dans un texte : [prénom], [un souvenir]…
export const blancsRestants = (texte, champs) => {
  const connus = new Set(Object.values(champs).map((c) => `[${c[2]}]`));
  return [...new Set(String(texte ?? '').match(/\[[^\]\n]{1,60}\]/g) || [])].filter((b) => connus.has(b));
};
