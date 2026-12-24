// Lit une ligne d'un catalogue Awin et la convertit en article Allure (ou null si elle ne convient pas).
import { classer } from './classer.js';

const ENTITES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', eacute: 'é', egrave: 'è', agrave: 'à', ecirc: 'ê', ccedil: 'ç', rsquo: '’' };
const propre = (s) => String(s ?? '')
  .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (tout, e) => {
    if (e[0] !== '#') return ENTITES[e.toLowerCase()] ?? tout;
    const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : ' ';
  })
  .replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

/** Adresse web sûre, en https (l'iPhone refuse les images en http). */
function adresse(...choix) {
  for (const c of choix) {
    try {
      const u = new URL(String(c ?? '').trim());
      if (u.protocol === 'http:') u.protocol = 'https:';
      if (u.protocol === 'https:') return u.href;
    } catch { /* adresse vide ou abîmée : on essaie la suivante */ }
  }
  return null;
}

/** Une colonne remplie selon la boutique : « Fashion:size » ou « size ». */
const mode = (l, nom) => l[`Fashion:${nom}`] ?? l[nom] ?? '';
const non = (v) => /^(0|no|non|false|n)?$/i.test(String(v).trim());

export function lireProduit(l, boutique) {
  // Awin : une case « en stock » vide veut dire « pas en stock ».
  if (l.in_stock !== undefined && non(l.in_stock)) return null;
  if (l.is_for_sale && non(l.is_for_sale)) return null;
  if (l.currency && l.currency.trim().toUpperCase() !== 'EUR') return null;

  const id = String(l.aw_product_id ?? '').trim();
  const price = Math.round(Number(String(l.search_price ?? '').replace(',', '.')) * 100) / 100;
  const name = propre(l.product_name).slice(0, 90);
  const image = adresse(l.merchant_image_url, l.large_image, l.aw_image_url);
  const lien = adresse(l.aw_deep_link);
  if (!id || !name || !(price > 0) || !image || !lien) return null;

  const c = classer({
    nom: name, marque: l.brand_name, couleur: l.colour, matiere: mode(l, 'material'), pour: mode(l, 'suitable_for'),
    categorie: `${l.merchant_category ?? ''} ${l.merchant_product_category_path ?? ''} ${l.category_name ?? ''}`,
  });
  if (!c) return null;
  return {
    id: `awin-${id}`, ...c, name, price, shop: propre(l.merchant_name) || boutique,
    used: /used|occasion|seconde main|refurb|recondition/i.test(l.condition ?? ''), image, lien,
  };
}
