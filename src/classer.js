// Transforme un produit de boutique en vêtement compris par Allure : type, couleur, matière, coupe.
// Un produit dont le type ou la couleur n'est pas reconnu est laissé de côté.

export const simplifier = (s) => String(s ?? '').toLowerCase().replace(/œ/g, 'oe').replace(/[’']/g, ' ')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

const mots = (liste) => new RegExp(`\\b(?:${liste})\\b`);

// Pour le type, c'est le premier mot reconnu du nom qui compte :
// « veste en jean » est une veste, « jupe en jean » n'est pas un jean.
const TYPES = [
  [null, mots('robes? de chambre|pyjamas?|nuisettes?|peignoirs?|jupes?|shorts?|bermudas?|combinaisons?|combishorts?|salopettes?|leggings?|collants?|chaussettes?|sacs?|pochettes?|ceintures?|echarpes?|foulards?|bonnets?|casquettes?|chapeaux?|gants?|lunettes|montres?|colliers?|bracelets?|bagues?|boucles? d oreilles|parfums?|housses?|cintres?|semelles?|lacets?|cirages?|maillots?|soutiens? gorges?|culottes?|boxers?|calecons?|slips?|bodys?|cravates?|gilets?|polos?|doudounes?|debardeurs?|tops?|ensembles?|costumes?|chaussons?|pantoufles?|tongs|deguisements?|poupees?|patrons?|tissus?')],
  ['tshirt', mots('t ?shirts?|tee ?shirts?')],
  ['chemise', mots('chemises?|chemisiers?|blouses?|surchemises?')],
  ['pull', mots('pulls?|pullovers?|sweats?|sweatshirts?|hoodies?')],
  ['manteau', mots('manteaux?|trenchs?|trench coats?|impermeables?|pardessus|cabans?')],
  ['veste', mots('vestes?|blazers?|bombers?|blousons?|perfectos?')],
  ['robe', mots('robes?')],
  ['pantalon', mots('pantalons?|chinos?|cargos?')],
  ['jean', mots('jeans?')],
  ['baskets', mots('baskets?|sneakers?|tennis')],
  ['chaussures', mots('mocassins?|derby|derbys|derbies|richelieus?|bottines?|boots?|bottes?|sandales?|escarpins?|chaussures?|ballerines?|mules?')],
];

const ENFANT = mots('enfants?|bebes?|filles?|garcons?|kids?|junior|naissance|boys?|girls?|baby|\\d+ ?mois');

// De la plus précise à la plus générale.
const COULEURS = [
  ['fleuri', 'fleuris?|fleuries?|a fleurs|imprime floral|floral'],
  ['imprimé', 'imprimes?|imprimees?|a motifs?|leopard|zebre|a carreaux|a pois|multicolou?re|multi'],
  ['crème', 'blanc casse|blanc creme|creme|ecrus?|ecrues?|ivoire|off white'],
  ['marine', 'bleu marine|bleu nuit|marine|navy'],
  ['camel', 'camel|caramel|cognac|fauve'],
  ['anthracite', 'gris fonce|gris anthracite|anthracite|charcoal'],
  ['sauge', 'vert sauge|sauge|vert d eau'],
  ['kaki', 'vert kaki|vert olive|kaki|khaki|olive|vert militaire'],
  ['bordeaux', 'rouge bordeaux|bordeaux|lie de vin|burgundy'],
  ['sable', 'sable|sand'],
  ['doré', 'dores?|dorees?|gold|or'],
  ['marron', 'marrons?|chocolat|bruns?|brown|noisette|tabac'],
  ['beige', 'beiges?|taupe|nude|ficelle'],
  ['blanc', 'blancs?|blanches?|white'],
  ['noir', 'noirs?|noires?|black'],
  ['gris', 'gris|grise|grises|grey|gray'],
  ['bleu', 'bleus?|bleues?|blue'],
].map(([nom, liste]) => [nom, mots(liste)]);
// Couleurs qu'aucune tenue d'Allure n'utilise encore.
const AUTRE_COULEUR = mots('rouges?|roses?|verts?|vertes?|jaunes?|oranges?|violets?|violettes?|mauves?|lilas|turquoises?|fuchsia|corail|argente?s?|argentees?|moutarde|red|pink|green|yellow|purple');

const MATIERES = [
  ['cachemire', 'cachemire|cashmere'], ['daim', 'daim|suede|suedine|nubuck|velours de cuir'],
  ['synthétique', 'simili ?cuir|similicuir|effet cuir|faux cuir|synthetiques?'],
  ['satin', 'satin|satinee?s?'], ['soie', 'soie'], ['lin', 'lin'], ['laine', 'laine|merinos|tweed'],
  ['cuir', 'cuir|leather'], ['denim', 'denim|jean'], ['viscose', 'viscose'], ['nylon', 'nylon'], ['toile', 'toile|canvas'],
  ['coton', 'coton|cotton'], ['polyester', 'polyester'], ['acrylique', 'acrylique'],
].map(([nom, liste]) => [nom, mots(liste)]);

const trouver = (regles, ...textes) => {
  for (const t of textes) for (const [nom, re] of regles) if (re.test(t)) return nom;
  return null;
};

function typeDe(texte) {
  let place = Infinity;
  let type;
  for (const [nom, re] of TYPES) {
    const i = texte.search(re);
    if (i >= 0 && i < place) { place = i; type = nom; }
  }
  return type; // undefined : aucun mot connu ; null : article qu'Allure ne propose pas
}

function coupeDe(type, texte) {
  const a = (liste) => mots(liste).test(texte);
  if (type === 'chaussures') {
    if (a('mocassins?')) return 'mocassin';
    if (a('derby|derbys|derbies|richelieus?')) return 'derby';
    if (a('bottines?|boots?|bottes?')) return 'bottine';
    if (a('sandales?')) return a('talons?') ? 'sandale talon' : 'sandale';
    return '';
  }
  if (type === 'baskets') return a('montantes?|hautes?|high|mid|hi') ? 'montante' : 'basse';
  if (a('oversized?')) return 'oversize';
  if (a('ceinturee?s?|trenchs?')) return 'ceinturé';
  if (a('flare|evasee?s?|bootcut|patte d eph')) return 'flare';
  if (a('slim|skinny|ajustee?s?|cintree?s?|blazers?')) return 'ajusté';
  if (a('larges?|wide|baggy|cargos?|a pinces')) return type === 'robe' || type === 'chemise' ? 'ample' : 'large';
  if (a('amples?|fluides?|longue')) return 'ample';
  if (type === 'veste') return 'court';
  return type === 'robe' ? '' : 'droit';
}

/** @returns {{type: string, color: string, material: string, cut: string} | null} */
export function classer({ nom, marque, categorie, couleur, matiere, pour }) {
  let n = simplifier(nom);
  const m = simplifier(marque);
  if (m) n = ` ${n} `.replace(` ${m} `, ' ').trim(); // « Pepe Jeans » n'est pas un jean
  n = n.replace(/\b(?:pepe|tommy|calvin klein|armani|versace|trussardi) jeans\b/g, ' ');
  const cat = simplifier(categorie);
  if (ENFANT.test(`${n} ${cat} ${simplifier(pour)}`)) return null;

  let type = typeDe(n);
  if (type === undefined) type = typeDe(cat);
  if (!type) return null;

  const c = simplifier(couleur);
  let color = trouver(COULEURS, c);
  if (!color && AUTRE_COULEUR.test(c)) return null;
  if (!color) {
    if (AUTRE_COULEUR.test(n)) return null;
    color = trouver(COULEURS, n);
  }
  if (type === 'jean' && (color === 'bleu' || color === 'marine' || !color)) color = mots('brut|brute|fonce').test(`${c} ${n}`) ? 'brut' : color && 'bleu';
  if (!color) return null;

  // Pour un jean, « jean » décrit déjà la matière.
  const material = type === 'jean' ? 'denim' : trouver(MATIERES, simplifier(matiere), n) ?? '';
  return { type, color, material, cut: coupeDe(type, n) };
}
