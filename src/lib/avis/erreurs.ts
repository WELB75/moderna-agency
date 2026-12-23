// Message lisible par l'équipe pour un logement dont les avis n'ont pas pu être lus ; le détail
// technique part dans les logs. Beds24 répond « Invalid data » (code 3000) quand il refuse le
// logement demandé : la liaison avec la plateforme est alors à vérifier dans Beds24.
export function messageErreurAvis(plateforme: "Airbnb" | "Booking.com", nom: string, e: unknown): string {
  const refuse = e instanceof Error && /"code":\s*3000\b/.test(e.message);
  return `${nom} (${plateforme}) : ${refuse ? "refusé par Beds24, liaison à vérifier" : "lecture impossible, à réessayer"}`;
}
