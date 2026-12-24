// Garde un choix varié d'articles : le téléphone n'a pas besoin de 400 000 produits.
import { createHash } from 'node:crypto';
import { simplifier } from './classer.js';

const gamme = (a) => (a.used ? 'occasion' : a.price < 70 ? 'budget' : a.price <= 150 ? 'mid' : 'premium');
const caseDe = (a) => `${a.type}|${a.color}|${gamme(a)}`;
// Rang fixe tiré de l'identifiant : d'un passage à l'autre, ce sont les mêmes articles qui restent.
const rang = (a) => createHash('md5').update(a.id).digest('hex');
const parRang = (a, b) => (a.rang < b.rang ? -1 : a.rang > b.rang ? 1 : 0);

/** Reçoit les articles d'UNE boutique un par un et n'en garde que quelques-uns par type, couleur et gamme. */
export function creerTamis(max) {
  const cases = new Map();
  return {
    ajouter(article) {
      const cle = caseDe(article);
      if (!cases.has(cle)) cases.set(cle, []);
      const liste = cases.get(cle);
      const x = { a: article, rang: rang(article), nom: simplifier(article.name) };
      // Un même vêtement revient souvent une fois par taille : on n'en garde qu'un.
      const i = liste.findIndex((y) => y.nom === x.nom);
      if (i >= 0) {
        if (x.rang < liste[i].rang) liste[i] = x;
      } else liste.push(x);
      liste.sort(parRang);
      if (liste.length > max) liste.pop();
    },
    resultat: () => [...cases.values()].flat().map((x) => x.a),
  };
}

/** Réunit les boutiques, à tour de rôle dans chaque case, pour qu'aucune ne prenne toute la place. */
export function reunir(parBoutique, max) {
  const cases = new Map();
  parBoutique.forEach((articles, boutique) => {
    articles.forEach((a) => {
      const cle = caseDe(a);
      if (!cases.has(cle)) cases.set(cle, new Map());
      const c = cases.get(cle);
      if (!c.has(boutique)) c.set(boutique, []);
      c.get(boutique).push(a);
    });
  });
  const garde = new Map();
  for (const c of cases.values()) {
    const piles = [...c.values()];
    let pris = 0;
    for (let tour = 0; pris < max && piles.some((p) => p.length > tour); tour++) {
      for (const p of piles) if (p[tour] && pris < max) { garde.set(p[tour].id, p[tour]); pris++; }
    }
  }
  return [...garde.values()].sort((a, b) => (a.id < b.id ? -1 : 1));
}
