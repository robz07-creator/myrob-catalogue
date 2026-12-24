import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';
import { actualiser } from '../src/actualiser.js';
import { classer } from '../src/classer.js';
import { lignesCsv } from '../src/csv.js';
import { lireProduit } from '../src/produit.js';
import { creerTamis } from '../src/selection.js';

const c = (nom, plus = {}) => classer({ nom, ...plus });
const reglages = { langues: ['French', 'fr'], boutiquesExclues: [], articlesParCase: 6, heuresMaxSansNouvelles: 48 };

test('CSV : guillemets, retours à la ligne et accents coupés en deux morceaux', async () => {
  const octets = Buffer.from('a,b\n"x, ""y""\nz",é\r\n1,2');
  const morceaux = [...octets].map((o) => Uint8Array.of(o));
  assert.deepEqual(await Array.fromAsync(lignesCsv(morceaux)), [['a', 'b'], ['x, "y"\nz', 'é'], ['1', '2']]);
});

test('type : le premier mot du nom décide', () => {
  assert.equal(c('Veste en jean bleue').type, 'veste');
  assert.equal(c('Jupe en jean bleue'), null);
  assert.equal(c('Pepe Jeans Chemise blanche', { marque: 'Pepe Jeans' }).type, 'chemise');
  assert.equal(c('Robe de chambre blanche'), null);
  assert.equal(c('T-shirt blanc').type, 'tshirt');
  assert.equal(c('Baskets basses blanches').type, 'baskets');
  assert.equal(c('Oxford blanc', { categorie: 'Homme > Chemises' }).type, 'chemise');
});

test('enfants et couleurs inconnues sont écartés', () => {
  assert.equal(c('Pull bébé crème'), null);
  assert.equal(c('Pull crème', { pour: 'Girls' }), null);
  assert.equal(c('Robe rouge'), null);
  assert.equal(c('Pull en laine'), null);
});

test('couleur, matière et coupe', () => {
  assert.deepEqual(c('Mocassins en cuir', { couleur: 'Noir' }), { type: 'chaussures', color: 'noir', material: 'cuir', cut: 'mocassin' });
  assert.equal(c('Pull', { couleur: 'Blanc cassé' }).color, 'crème');
  assert.equal(c('Jean droit brut').color, 'brut');
  assert.equal(c('Jean flare', { couleur: 'Bleu' }).cut, 'flare');
  assert.equal(c('Blazer', { couleur: 'Bleu marine' }).color, 'marine');
});

const titres = ['aw_deep_link', 'product_name', 'aw_product_id', 'merchant_image_url', 'search_price', 'merchant_name', 'currency', 'colour', 'in_stock'];
const ligne = (id, nom, prix, plus = {}) => ({
  aw_deep_link: `https://www.awin1.com/pclick.php?p=${id}`, product_name: nom, aw_product_id: String(id),
  merchant_image_url: `http://img.exemple.fr/${id}.jpg`, search_price: String(prix), merchant_name: 'Essai', currency: 'EUR', colour: '', in_stock: '1', ...plus,
});
const csv = (lignes) => [titres.join(','), ...lignes.map((l) => titres.map((t) => `"${l[t].replaceAll('"', '""')}"`).join(','))].join('\n');

test('produit : stock, monnaie, prix et adresses', () => {
  const p = lireProduit(ligne(1, 'Pull &amp; laine cr&egrave;me', '39.99'), 'Essai');
  assert.equal(p.name, 'Pull & laine crème');
  assert.equal(p.price, 39.99);
  assert.equal(p.image, 'https://img.exemple.fr/1.jpg');
  for (const plus of [{ in_stock: '0' }, { in_stock: '' }, { currency: 'GBP' }, { search_price: '' }, { aw_deep_link: 'javascript:alert(1)' }]) {
    assert.equal(lireProduit(ligne(1, 'Pull crème', 20, plus), 'Essai'), null);
  }
});

test('tamis : une seule taille par vêtement, même choix quel que soit l’ordre', () => {
  const articles = Array.from({ length: 40 }, (_, i) => ({ id: `awin-${i}`, name: `Pull ${i % 20}`, type: 'pull', color: 'noir', price: 20 }));
  const passer = (l) => { const t = creerTamis(6); l.forEach((a) => t.ajouter(a)); return t.resultat(); };
  const r = passer(articles);
  assert.equal(r.length, 6);
  assert.equal(new Set(r.map((a) => a.name)).size, 6);
  assert.deepEqual(passer(articles.toReversed()), r);
});

const TITRES_LISTE = 'Advertiser ID,Advertiser Name,Primary Region,Membership Status,Datafeed Format,Feed ID,Feed Name,Language,Vertical,Last Imported,Last Checked,No of products,URL';
function fauxAwin({ importe = 'a', panne = false } = {}) {
  const demandes = [];
  const rangee = (id, nom, statut = 'active', langue = 'French') =>
    `1,${nom},FR,${statut},Awin,${id},x,${langue},Fashion,${importe},x,2,https://productdata.awin.com/datafeed/download/apikey/SECRET/fid/${id}`;
  const fetch = async (url) => {
    url = String(url);
    demandes.push(url);
    if (url.includes('feedList')) return new Response([TITRES_LISTE, rangee(10, 'Alpha'), rangee(20, 'Beta'), rangee(30, 'Refusée', 'pending'), rangee(40, 'Allemande', 'active', 'German')].join('\n'));
    if (url.endsWith('/10')) return new Response(gzipSync(csv([ligne(1, 'Pull crème', 20), ligne(2, 'Robe rouge', 20)])));
    if (url.endsWith('/20')) return panne ? new Response('', { status: 500 }) : new Response(gzipSync(csv([ligne(3, 'Jean brut', 120)])));
    throw new Error('demande inattendue');
  };
  return { fetch, demandes };
}
const lancer = (awin, plus = {}) => {
  const journal = [];
  return actualiser({ editeur: '1', cle: 'SECRET', reglages, fetch: awin.fetch, pause: 0, log: (m) => journal.push(m), ...plus }).then((r) => ({ ...r, journal: journal.join('\n') }));
};

test('passage complet, puis rien de nouveau, puis panne', async () => {
  const un = await lancer(fauxAwin(), { maintenant: new Date('2026-12-24T12:00Z') });
  assert.deepEqual(un.catalogue.articles.map((a) => a.id), ['awin-1', 'awin-3']);

  const calme = fauxAwin();
  const deux = await lancer(calme, { ancien: un.catalogue, maintenant: new Date('2026-12-24T16:00Z') });
  assert.equal(calme.demandes.length, 1); // seulement la liste
  assert.equal(deux.catalogue.articles.length, 2);

  const panne = { importe: 'b', panne: true };
  const trois = await lancer(fauxAwin(panne), { ancien: deux.catalogue, maintenant: new Date('2026-12-25T12:00Z') });
  assert.equal(trois.echecs, 1);
  assert.equal(trois.catalogue.articles.length, 2); // articles de Beta gardés
  assert.ok(!trois.journal.includes('SECRET'));

  const quatre = await lancer(fauxAwin(panne), { ancien: trois.catalogue, maintenant: new Date('2026-12-28T12:00Z') });
  assert.deepEqual(quatre.catalogue.articles.map((a) => a.id), ['awin-1']); // trop vieux : retirés
});
