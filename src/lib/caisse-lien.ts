// Retrouve le séjour d'un mouvement de caisse dont le voyageur est nommé dans la description
// (« Hafsa ménage de fin de séjour Nigel Wulff ») mais qui n'a pas été relié — Kamel, 2026-12-28.
// Fonction PURE : on ne relie que si UN SEUL séjour du logement correspond, à moins de 60 jours.
const normaliser = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export function sejourNommeDans(description: string | null, sejours: { id: string; guestName: string; checkIn: Date }[], le: Date): string | null {
  const texte = ` ${normaliser(description ?? "")} `;
  const trouves = sejours.filter((s) => {
    const nom = normaliser(s.guestName);
    return nom.length >= 5 && texte.includes(` ${nom} `) && Math.abs(s.checkIn.getTime() - le.getTime()) <= 60 * 86400000;
  });
  return trouves.length === 1 ? trouves[0].id : null;
}
