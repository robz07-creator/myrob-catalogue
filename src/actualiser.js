// Le robot : lit les catalogues des boutiques et écrit catalogue.json, que l'appli consulte.
import { readFile, rename, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { lireCatalogue, listerCatalogues } from './awin.js';
import { lireProduit } from './produit.js';
import { creerTamis, reunir } from './selection.js';

// À augmenter quand classer.js, produit.js ou selection.js change : tout est alors relu.
export const REGLES = 1;
const TAILLE_MAX = 1_800_000; // au-delà, un téléphone Android ne peut plus enregistrer le fichier

const lireJson = async (chemin) => {
  try { return JSON.parse(await readFile(chemin, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return null; throw e; }
};

/** Un article par ligne : les changements restent faciles à relire dans l'historique. */
const ecrire = (c) => `{"version":1,"majLe":${JSON.stringify(c.majLe)},"regles":${c.regles},"boutiques":${JSON.stringify(c.boutiques)},"articles":[\n${
  c.articles.map((a) => JSON.stringify(a)).join(',\n')}\n]}\n`;

export async function actualiser({ editeur, cle, reglages, ancien, maintenant = new Date(), fetch, pause, log = console.log }) {
  const reseau = { fetch, pause };
  const tous = await listerCatalogues({ editeur, cle, ...reseau });
  const choisis = tous.filter((c) => c.statut === 'active' && reglages.langues.includes(c.langue)
    && !reglages.boutiquesExclues.includes(c.boutique));
  log(`${tous.length} catalogues visibles, ${choisis.length} actifs en français.`);

  const parBoutique = new Map();
  const boutiques = [];
  let echecs = 0;
  for (const c of choisis) {
    if (!/^awin$/i.test(c.format)) { log(`- ${c.boutique} : format « ${c.format} » pas encore pris en charge, ignoré.`); continue; }
    const avant = ancien?.boutiques?.find((b) => b.id === c.id);
    const anciens = avant ? ancien.articles.filter((a) => a.source === c.id) : [];
    const garder = (majLe) => {
      parBoutique.set(c.id, anciens);
      boutiques.push({ id: c.id, nom: c.boutique, importe: avant.importe, majLe });
    };
    if (anciens.length && ancien.regles === REGLES && avant.importe === c.importe) {
      garder(maintenant.toISOString());
      log(`- ${c.boutique} : rien de nouveau, ${anciens.length} articles gardés.`);
      continue;
    }
    try {
      const tamis = creerTamis(reglages.articlesParCase);
      let lus = 0;
      for await (const l of lireCatalogue(c, reseau)) {
        lus++;
        const a = lireProduit(l, c.boutique);
        if (a) tamis.ajouter({ ...a, source: c.id });
      }
      const articles = tamis.resultat();
      if (!lus) throw new Error(`${c.boutique} : catalogue vide`);
      log(`- ${c.boutique} : ${lus} produits lus, ${articles.length} retenus.`);
      if (!articles.length) continue; // boutique sans vêtements
      parBoutique.set(c.id, articles);
      boutiques.push({ id: c.id, nom: c.boutique, importe: c.importe, majLe: maintenant.toISOString() });
    } catch (e) {
      echecs++;
      // En cas de panne, on garde les articles précédents, mais pas éternellement : les prix vieillissent.
      const age = avant ? (maintenant - new Date(avant.majLe)) / 3_600_000 : Infinity;
      const recents = anciens.length && age <= reglages.heuresMaxSansNouvelles;
      if (recents) garder(avant.majLe);
      log(`- ÉCHEC. ${e.code ? `${c.boutique} : fichier illisible` : e.message}.${recents ? ' Articles précédents gardés.' : ''}`);
    }
  }

  let max = reglages.articlesParCase;
  let catalogue;
  do {
    catalogue = { majLe: maintenant.toISOString(), regles: REGLES, boutiques, articles: reunir(parBoutique, max) };
    max--;
  } while (max > 0 && Buffer.byteLength(ecrire(catalogue)) > TAILLE_MAX);
  return { catalogue, echecs, actifs: choisis.length };
}

async function principal() {
  const racine = new URL('../', import.meta.url);
  const cible = new URL('catalogue.json', racine);
  const ancien = await lireJson(cible);
  const { AWIN_PUBLISHER_ID: editeur, AWIN_CLE_CATALOGUES: cle } = process.env;
  if (!editeur && !cle && !ancien) {
    // Avant la toute première mise en route : pas une panne, donc pas de courriel d'erreur 6 fois par jour.
    console.log('::notice::Robot installé. Il attend les secrets AWIN_PUBLISHER_ID et AWIN_CLE_CATALOGUES (voir README.md).');
    return;
  }
  if (!editeur || !cle) throw new Error('Il manque AWIN_PUBLISHER_ID ou AWIN_CLE_CATALOGUES dans les secrets du dépôt GitHub.');
  const { catalogue, echecs, actifs } = await actualiser({
    editeur, cle, reglages: await lireJson(new URL('reglages.json', racine)), ancien,
  });
  if (!catalogue.articles.length) {
    throw new Error(actifs ? 'Aucun vêtement récupéré : le catalogue précédent reste en place.' : 'Aucune boutique active en français sur ce compte Awin.');
  }
  const provisoire = new URL('catalogue.json.tmp', racine);
  await writeFile(provisoire, ecrire(catalogue));
  await rename(provisoire, cible);
  console.log(`Catalogue écrit : ${catalogue.articles.length} articles, ${catalogue.boutiques.length} boutiques.`);
  if (echecs) console.log(`::warning::${echecs} boutique(s) n'ont pas répondu correctement cette fois.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  principal().catch((e) => { console.error(`::error::${e.message}`); process.exitCode = 1; });
}
