// Lit un gros fichier CSV morceau par morceau, sans le charger en entier en mémoire.

/** Donne chaque ligne sous forme de tableau de textes. Gère les guillemets et les retours à la ligne internes. */
export async function* lignesCsv(morceaux, separateur) {
  let sep = separateur;
  let champ = '';
  let ligne = [];
  let cite = false; // à l'intérieur de guillemets
  let guillemet = false; // un guillemet vient d'être lu dans un champ cité : fin, ou guillemet doublé ?
  let debut = '';
  const decodeur = new TextDecoder('utf-8');

  function* lire(texte) {
    for (const c of texte) {
      if (guillemet) {
        guillemet = false;
        if (c === '"') { champ += '"'; continue; }
        cite = false;
      }
      if (cite) {
        if (c === '"') guillemet = true; else champ += c;
      } else if (c === '"' && champ === '') cite = true;
      else if (c === sep) { ligne.push(champ); champ = ''; }
      else if (c === '\n') { ligne.push(champ); yield ligne; ligne = []; champ = ''; }
      else if (c !== '\r') champ += c;
    }
  }

  for await (const morceau of morceaux) {
    let texte = typeof morceau === 'string' ? morceau : decodeur.decode(morceau, { stream: true });
    if (!sep) {
      // Le séparateur (virgule, point-virgule, barre, tabulation) se devine sur la ligne des titres.
      debut += texte;
      const fin = debut.indexOf('\n');
      if (fin < 0) continue;
      const titres = debut.slice(0, fin);
      sep = [',', ';', '|', '\t'].sort((a, b) => titres.split(b).length - titres.split(a).length)[0];
      texte = debut;
    }
    yield* lire(texte);
  }
  if (!sep) { sep = ','; yield* lire(debut); }
  yield* lire(decodeur.decode());
  if (champ !== '' || ligne.length) { ligne.push(champ); yield ligne; }
}

/** Même chose, mais chaque ligne devient un objet { titre: valeur }. */
export async function* objetsCsv(morceaux, separateur) {
  let titres = null;
  for await (const l of lignesCsv(morceaux, separateur)) {
    if (!titres) { titres = l.map((t) => t.replace(/^\uFEFF/, '').trim()); continue; }
    if (l.length !== titres.length) continue; // ligne abîmée
    yield Object.fromEntries(titres.map((t, i) => [t, l[i]]));
  }
}
