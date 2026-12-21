"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { format, parseISO } from "date-fns";
import { fr } from "date-fns/locale";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { ajouterAcces, changerRoleAcces, changerStatutAcces, type LigneAcces } from "@/lib/actions/acces";
import { libelleRole, ROLES, type RoleAcces } from "@/lib/acces-roles";

export type LogementChoix = { id: string; nom: string; numero: string; type: "villa" | "appartement" };
type RoleChoix = Exclude<RoleAcces, "membre">;

function quand(iso: string | null): string | null {
  return iso ? format(parseISO(iso), "d MMM yyyy 'à' HH:mm", { locale: fr }) : null;
}

export function AccesEquipeGestion({ lignes, moiEmail, logements }: { lignes: LigneAcces[]; moiEmail: string | null; logements: LogementChoix[] }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [email, setEmail] = useState("");
  const [nom, setNom] = useState("");
  const [roleNouveau, setRoleNouveau] = useState<RoleChoix>("manager");
  const [villasNouveau, setVillasNouveau] = useState<string[]>([]);

  function lancer(action: () => Promise<void>, succes: string) {
    startTransition(async () => {
      try {
        await action();
        toast.success(succes);
        router.refresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Action impossible pour le moment.");
      }
    });
  }

  const enAttente = lignes.filter((l) => l.statut === "en_attente");
  const autorises = lignes.filter((l) => l.statut === "autorise");
  const refuses = lignes.filter((l) => l.statut === "refuse");

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">En attente ({enAttente.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {enAttente.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucun compte en attente.</p>
          ) : (
            enAttente.map((l) => (
              <Ligne key={l.id} ligne={l}>
                <Button size="sm" disabled={isPending} onClick={() => lancer(() => changerStatutAcces(l.id, "autorise"), `${l.nom ?? l.email} peut ouvrir le back-office.`)}>
                  Autoriser
                </Button>
                <Button size="sm" variant="outline" disabled={isPending} onClick={() => lancer(() => changerStatutAcces(l.id, "refuse"), "Compte refusé.")}>
                  Refuser
                </Button>
              </Ligne>
            ))
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Autorisés ({autorises.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {autorises.map((l) => (
            <Ligne key={l.id} ligne={l} moi={l.email === moiEmail} logements={logements}>
              {l.permanent || l.email === moiEmail ? null : (
                <>
                  <ChoixRole
                    role={l.role === "membre" ? "manager" : l.role}
                    villaIds={l.villaIds}
                    logements={logements}
                    disabled={isPending}
                    onChange={(role, villaIds) => lancer(() => changerRoleAcces(l.id, role, villaIds), `Compte passé ${libelleRole(role).toLowerCase()}.`)}
                  />
                  <Button size="sm" variant="outline" disabled={isPending} onClick={() => lancer(() => changerStatutAcces(l.id, "refuse"), "Accès retiré.")}>
                    Retirer l&apos;accès
                  </Button>
                </>
              )}
            </Ligne>
          ))}
        </CardContent>
      </Card>

      {refuses.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Accès retirés ({refuses.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {refuses.map((l) => (
              <Ligne key={l.id} ligne={l}>
                <Button size="sm" variant="outline" disabled={isPending} onClick={() => lancer(() => changerStatutAcces(l.id, "autorise"), "Accès rétabli.")}>
                  Réautoriser
                </Button>
              </Ligne>
            ))}
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Autoriser un compte à l&apos;avance</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            className="space-y-2"
            onSubmit={(e) => {
              e.preventDefault();
              const valeur = email;
              lancer(async () => {
                await ajouterAcces({ email: valeur, nom, role: roleNouveau, villaIds: villasNouveau });
                setEmail("");
                setNom("");
                setVillasNouveau([]);
              }, `${valeur} pourra se connecter dès maintenant (${libelleRole(roleNouveau).toLowerCase()}).`);
            }}
          >
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input type="email" required placeholder="adresse e-mail du compte" value={email} onChange={(e) => setEmail(e.target.value)} />
              <Input placeholder="nom (facultatif)" value={nom} onChange={(e) => setNom(e.target.value)} />
              <select
                value={roleNouveau}
                onChange={(e) => setRoleNouveau(e.target.value as RoleChoix)}
                className="h-10 rounded-md border border-input bg-background px-3 text-sm sm:h-9"
                aria-label="Rôle"
              >
                {ROLES.map((r) => (
                  <option key={r.code} value={r.code}>
                    {r.label}
                  </option>
                ))}
              </select>
              <Button type="submit" className="max-sm:h-10" disabled={isPending || !email.trim() || (roleNouveau === "proprietaire" && villasNouveau.length === 0)}>
                Autoriser
              </Button>
            </div>
            {roleNouveau === "proprietaire" ? <ChoixLogements logements={logements} choisis={villasNouveau} onChange={setVillasNouveau} /> : null}
            <p className="text-xs text-muted-foreground">{ROLES.find((r) => r.code === roleNouveau)?.description}</p>
          </form>
          <p className="pt-2 text-xs text-muted-foreground">La personne se connecte ensuite avec cette même adresse (Google ou e-mail).</p>
        </CardContent>
      </Card>
    </div>
  );
}

// Sélecteur de rôle (2026-12-05) : admin / manager / prestataire / propriétaire ; pour un
// propriétaire, la liste de ses logements s'ouvre et le changement n'est envoyé qu'une fois au
// moins un logement coché.
function ChoixRole({
  role,
  villaIds,
  logements,
  disabled,
  onChange,
}: {
  role: RoleChoix;
  villaIds: string[];
  logements: LogementChoix[];
  disabled: boolean;
  onChange: (role: RoleChoix, villaIds: string[]) => void;
}) {
  const [enCours, setEnCours] = useState<RoleChoix | null>(null);
  const [choisis, setChoisis] = useState<string[]>(villaIds);
  const roleAffiche = enCours ?? role;
  return (
    <div className={`flex min-w-0 flex-col gap-2 sm:w-44 ${roleAffiche === "proprietaire" ? "max-sm:basis-full!" : ""}`}>
      <select
        value={roleAffiche}
        disabled={disabled}
        onChange={(e) => {
          const r = e.target.value as RoleChoix;
          if (r === "proprietaire") setEnCours(r);
          else {
            setEnCours(null);
            onChange(r, []);
          }
        }}
        className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
        aria-label="Rôle"
      >
        {ROLES.map((r) => (
          <option key={r.code} value={r.code}>
            {r.label}
          </option>
        ))}
      </select>
      {roleAffiche === "proprietaire" ? (
        <>
          <ChoixLogements logements={logements} choisis={choisis} onChange={setChoisis} />
          {enCours === "proprietaire" || choisis.join() !== villaIds.join() ? (
            <Button
              size="sm"
              disabled={disabled || choisis.length === 0}
              onClick={() => {
                onChange("proprietaire", choisis);
                setEnCours(null);
              }}
            >
              Enregistrer les logements
            </Button>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

function ChoixLogements({ logements, choisis, onChange }: { logements: LogementChoix[]; choisis: string[]; onChange: (ids: string[]) => void }) {
  if (logements.length === 0) return <p className="text-xs text-muted-foreground">Aucun logement enregistré.</p>;
  return (
    <div className="grid max-h-48 grid-cols-1 gap-1 overflow-y-auto rounded-md border p-2 sm:grid-cols-2">
      {logements.map((l) => {
        const coche = choisis.includes(l.id);
        return (
          <label key={l.id} className="flex cursor-pointer items-center gap-2 text-sm">
            <input type="checkbox" checked={coche} onChange={() => onChange(coche ? choisis.filter((v) => v !== l.id) : [...choisis, l.id])} className="h-4 w-4 accent-primary" />
            <span className="truncate">
              {l.nom}
              <span className="text-muted-foreground"> · {l.type === "villa" ? "villa" : "appart."} {l.numero}</span>
            </span>
          </label>
        );
      })}
    </div>
  );
}

function Ligne({ ligne, moi, logements, children }: { ligne: LigneAcces; moi?: boolean; logements?: LogementChoix[]; children?: React.ReactNode }) {
  const tentative = quand(ligne.derniereTentative);
  const decision = quand(ligne.decideLe);
  const nomsLogements = ligne.role === "proprietaire" && logements ? ligne.villaIds.map((id) => logements.find((l) => l.id === id)?.nom).filter(Boolean) : [];
  return (
    // Téléphone (Fouad, 2026-12-21 : « la section accès est pas adaptée à la version smartphone ») :
    // le compte sur toute la largeur, puis les actions dessous, sur toute la largeur aussi. Côte à
    // côte seulement à partir d'un écran assez large.
    <div className="flex flex-col gap-3 rounded-xl border p-3 sm:flex-row sm:items-center">
      <div className="min-w-0 sm:flex-1">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium">
          <span className="min-w-0 break-words [overflow-wrap:anywhere]">{ligne.nom ?? ligne.email}</span>
          {ligne.statut === "autorise" ? <Badge variant={ligne.role === "admin" ? "secondary" : "outline"}>{libelleRole(ligne.role)}</Badge> : null}
          {ligne.permanent ? <Badge variant="outline">Permanent</Badge> : null}
          {moi ? <Badge variant="outline">Vous</Badge> : null}
        </p>
        {nomsLogements.length > 0 ? <p className="text-xs text-muted-foreground">{nomsLogements.join(", ")}</p> : null}
        {ligne.nom ? <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{ligne.email}</p> : null}
        <p className="mt-0.5 text-xs text-muted-foreground empty:hidden">
          {ligne.statut === "en_attente"
            ? tentative
              ? `Dernière tentative de connexion : ${tentative}`
              : "Pas encore connecté depuis la mise en place des accès"
            : decision && ligne.decidePar
              ? `${ligne.statut === "autorise" ? "Autorisé" : "Retiré"} par ${ligne.decidePar}, le ${decision}`
              : null}
        </p>
      </div>
      {children ? <div className="flex w-full flex-wrap items-start gap-2 sm:w-auto sm:flex-nowrap sm:shrink-0 [&>*]:flex-1 sm:[&>*]:flex-none max-sm:[&_button]:h-10 max-sm:[&_select]:h-10">{children}</div> : null}
    </div>
  );
}
