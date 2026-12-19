// Conditions d'annulation et piscine chauffée « tout le séjour » (Kamel, 2026-12-19), six langues.
import type { Langue } from "@/lib/sejour/langue";

export const TXT_ANNULATION: Record<
  Langue,
  { regle: string; verrou: string; piscineSejour: (du: string, au: string) => string; piscineRegle: string; piscineNote: (du: string, au: string) => string }
> = {
  fr: {
    regle: "Annulation et modification possibles jusqu'à 3 jours avant le jour réservé. Passé ce délai, la commande est ferme : les courses sont faites et la prestation lancée.",
    verrou: "Non annulable ni modifiable : moins de 3 jours avant la date.",
    piscineSejour: (du, au) => `Activée pour tout le séjour, du ${du} au ${au}. Pas de choix de jours : la pompe à chaleur demande 72 h pour être relancée, ce serait une perte d'énergie.`,
    piscineRegle: "Chauffage lancé 72 h avant votre arrivée. Annulation possible jusqu'à 3 jours avant l'arrivée.",
    piscineNote: (du, au) => `Pompe à chaleur : tout le séjour, du ${du} au ${au}`,
  },
  en: {
    regle: "You can cancel or change up to 3 days before the booked day. After that the order is final: groceries are bought and the service is under way.",
    verrou: "Cannot be cancelled or changed: less than 3 days before the date.",
    piscineSejour: (du, au) => `Switched on for the whole stay, ${du} to ${au}. No choice of days: the heat pump needs 72 h to restart, which would waste energy.`,
    piscineRegle: "Heating starts 72 h before you arrive. Cancellation possible up to 3 days before arrival.",
    piscineNote: (du, au) => `Heat pump: whole stay, ${du} to ${au}`,
  },
  es: {
    regle: "Puede cancelar o modificar hasta 3 días antes del día reservado. Pasado ese plazo el pedido es firme: ya se han hecho las compras.",
    verrou: "No se puede cancelar ni modificar: faltan menos de 3 días.",
    piscineSejour: (du, au) => `Activada durante toda la estancia, del ${du} al ${au}. Sin elegir días: la bomba de calor tarda 72 h en reiniciarse.`,
    piscineRegle: "Calefacción 72 h antes de su llegada. Cancelación posible hasta 3 días antes de la llegada.",
    piscineNote: (du, au) => `Bomba de calor: toda la estancia, del ${du} al ${au}`,
  },
  de: {
    regle: "Stornierung oder Änderung bis 3 Tage vor dem gebuchten Tag möglich. Danach ist die Bestellung verbindlich: Die Einkäufe sind erledigt.",
    verrou: "Nicht mehr stornierbar oder änderbar: weniger als 3 Tage vorher.",
    piscineSejour: (du, au) => `Für den gesamten Aufenthalt aktiviert, ${du} bis ${au}. Keine Tageswahl: Die Wärmepumpe braucht 72 Std. zum Neustart.`,
    piscineRegle: "Beheizung 72 Std. vor Ihrer Ankunft. Stornierung bis 3 Tage vor Ankunft möglich.",
    piscineNote: (du, au) => `Wärmepumpe: gesamter Aufenthalt, ${du} bis ${au}`,
  },
  it: {
    regle: "Annullamento o modifica possibili fino a 3 giorni prima del giorno prenotato. Dopo, l'ordine è definitivo: la spesa è già fatta.",
    verrou: "Non annullabile né modificabile: mancano meno di 3 giorni.",
    piscineSejour: (du, au) => `Attivata per tutto il soggiorno, dal ${du} al ${au}. Niente scelta dei giorni: la pompa di calore impiega 72 h a ripartire.`,
    piscineRegle: "Riscaldamento avviato 72 h prima del vostro arrivo. Annullamento possibile fino a 3 giorni prima dell'arrivo.",
    piscineNote: (du, au) => `Pompa di calore: tutto il soggiorno, dal ${du} al ${au}`,
  },
  pt: {
    regle: "Pode cancelar ou alterar até 3 dias antes do dia reservado. Depois disso a encomenda é firme: as compras já foram feitas.",
    verrou: "Não pode ser cancelado nem alterado: faltam menos de 3 dias.",
    piscineSejour: (du, au) => `Ativada durante toda a estadia, de ${du} a ${au}. Sem escolha de dias: a bomba de calor demora 72 h a reiniciar.`,
    piscineRegle: "Aquecimento 72 h antes da chegada. Cancelamento possível até 3 dias antes da chegada.",
    piscineNote: (du, au) => `Bomba de calor: toda a estadia, de ${du} a ${au}`,
  },
};
