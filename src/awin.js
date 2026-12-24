// Parle à Awin : liste des catalogues accessibles, puis téléchargement de chacun.
import { Readable } from 'node:stream';
import { createGunzip } from 'node:zlib';
import { objetsCsv } from './csv.js';

const attendre = (ms) => new Promise((r) => setTimeout(r, ms));

// Les adresses contiennent la clé secrète : elles ne doivent jamais apparaître dans un message.
async function telecharger(url, quoi, { fetch, pause }) {
  for (let essai = 1; ; essai++) {
    let raison;
    let definitif = false;
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(15 * 60_000) });
      if (r.ok && r.body) return r;
      raison = `réponse ${r.status}`;
      definitif = [400, 401, 403, 404].includes(r.status);
    } catch (e) {
      raison = e?.name === 'TimeoutError' ? 'trop long' : 'connexion impossible';
    }
    if (definitif || essai === 3) throw new Error(`${quoi} : ${raison}`);
    await attendre(pause);
  }
}

async function* contenu(reponse) {
  const flux = Readable.fromWeb(reponse.body);
  const it = flux[Symbol.asyncIterator]();
  const premier = await it.next();
  if (premier.done) return;
  async function* tout() { yield premier.value; for (;;) { const x = await it.next(); if (x.done) return; yield x.value; } }
  const gzip = premier.value[0] === 0x1f && premier.value[1] === 0x8b;
  if (!gzip) { yield* tout(); return; }
  const source = Readable.from(tout());
  const sortie = createGunzip();
  source.on('error', (e) => sortie.destroy(e));
  yield* source.pipe(sortie);
}

/** Les catalogues ouverts à ce compte. `pause` : attente entre deux essais (Awin demande 5 minutes). */
export async function listerCatalogues({ editeur, cle, fetch = globalThis.fetch, pause = 5 * 60_000 }) {
  const url = `https://ui.awin.com/productdata-darwin-download/publisher/${encodeURIComponent(editeur)}/${encodeURIComponent(cle)}/1/feedList`;
  const r = await telecharger(url, 'Liste des catalogues Awin', { fetch, pause });
  const liste = [];
  for await (const l of objetsCsv(contenu(r), ',')) {
    if (!l['Feed ID'] || !l.URL) continue;
    liste.push({
      id: l['Feed ID'], boutique: l['Advertiser Name'], statut: (l['Membership Status'] ?? '').toLowerCase(),
      format: l['Datafeed Format'] ?? 'Awin', langue: l.Language, region: l['Primary Region'],
      importe: l['Last Imported'], url: l.URL,
    });
  }
  return liste;
}

export async function* lireCatalogue(catalogue, { fetch = globalThis.fetch, pause = 5 * 60_000 } = {}) {
  const u = new URL(catalogue.url);
  if (u.protocol !== 'https:' || !u.hostname.endsWith('.awin.com')) throw new Error(`${catalogue.boutique} : adresse inattendue`);
  const r = await telecharger(u, catalogue.boutique, { fetch, pause });
  yield* objetsCsv(contenu(r));
}
