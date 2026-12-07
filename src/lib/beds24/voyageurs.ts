// Nombre de voyageurs : Airbnb envoie souvent « 1 adulte » alors qu'ils sont plusieurs. Corrigé à la
// main dans l'app, il ne doit pas être écrasé par la synchro suivante (Kamel, 2026-12-07 : « ils sont
// 5 et non 1 »). `dernierBeds24` = ce que Beds24 avait envoyé à la synchro précédente
// (raw_data.beds24Voyageurs) : si l'app dit autre chose, c'est une correction humaine, on la garde.
// Sans cette mémoire (lignes d'avant), la valeur déjà dans l'app l'emporte.
export type Voyageurs = { adultes: number | null; enfants: number | null };

export function voyageursApresSynchro(app: Voyageurs, dernierBeds24: Voyageurs | null | undefined, recu: Voyageurs): Voyageurs {
  const reference = dernierBeds24 ?? recu;
  const vide = app.adultes === null && app.enfants === null;
  const corrige = !vide && ((app.adultes ?? 0) !== (reference.adultes ?? 0) || (app.enfants ?? 0) !== (reference.enfants ?? 0));
  return corrige ? app : recu;
}
