// Convertit un numéro (local marocain "06...", international "+33...", "00...")
// en lien wa.me utilisable directement pour ouvrir une discussion WhatsApp. Un message
// optionnel est pré-rempli dans le champ de saisie (encore modifiable avant l'envoi).
// Depuis le passage de WhatsApp aux noms d'utilisateur, certains voyageurs n'ont plus de numéro
// visible, seulement un @pseudo : on le saisit à la main dans le champ téléphone de la réservation
// (Kamel, 2026-12-01) et le lien devient wa.me/<pseudo>.
export function estPseudoWhatsApp(raw: string | null | undefined): boolean {
  return Boolean(raw && /^@\s*[a-z0-9._]{3,}$/i.test(raw.trim()));
}

export function toWhatsAppUrl(rawPhone: string, message?: string): string {
  if (estPseudoWhatsApp(rawPhone)) {
    const base = `https://wa.me/${rawPhone.replace(/[@\s]/g, "").toLowerCase()}`;
    return message ? `${base}?text=${encodeURIComponent(message)}` : base;
  }
  let normalized = rawPhone.replace(/[^\d+]/g, "");

  if (normalized.startsWith("00")) {
    normalized = `+${normalized.slice(2)}`;
  } else if (normalized.startsWith("0")) {
    normalized = `+212${normalized.slice(1)}`;
  } else if (!normalized.startsWith("+")) {
    // Un numéro local marocain/français sans le 0 initial tient sur 9 chiffres (ex. "661757246").
    // Au-delà, le numéro contient déjà un indicatif pays saisi sans le "+" (ex. "33681818100") —
    // le préfixer avec +212 ajouterait un second indicatif au lieu de corriger le premier.
    normalized = normalized.length > 9 ? `+${normalized}` : `+212${normalized}`;
  }

  const base = `https://wa.me/${normalized.replace(/\D/g, "")}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}

// Compare deux numéros en ignorant l'indicatif pays / le 0 initial (formats mélangés :
// "0681818100" vs "+33681818100" vs "0033681818100" doivent être reconnus comme identiques).
// Utilisé pour détecter qu'un "client" est en fait le propriétaire réservant sa propre villa.
export function phonesMatch(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  const tailA = a.replace(/\D/g, "").slice(-9);
  const tailB = b.replace(/\D/g, "").slice(-9);
  return tailA.length === 9 && tailA === tailB;
}

// Numéro international obligatoire (« +33 6 12 34 56 78 » ou « 0033... ») : un numéro local sans
// indicatif ne permet pas de savoir de quel pays il vient.
export function normaliserWhatsApp(brut: string): string | null {
  let n = brut.replace(/[\s.\-()]/g, "");
  if (n.startsWith("00")) n = `+${n.slice(2)}`;
  return /^\+[1-9]\d{7,14}$/.test(n) ? n : null;
}

