"use client";

import Link from "next/link";
import { api } from "@/lib/api";
import { Group, LinkRow, LoadError, Loading, Row, useAccountCopy, useAccountData } from "@/components/account-ui";

export function AccountApplicationsPanel({ userId }: { userId: string }) {
  const { t, api: text, day } = useAccountCopy();
  const { data, loading, failed, retry } = useAccountData(() => api.getMyApplication(userId), userId);
  if (loading) return <Loading rows={4} />;
  if (failed) return <LoadError onRetry={retry}>{t("Deine Bewerbung konnte nicht geladen werden.", "Your application couldn’t be loaded.")}</LoadError>;
  const application = data?.application;
  if (!application) return <Group><div className="ct-plan">
    <p className="ct-plan-state">{t("Komm ins Team", "Join the team")}</p>
    <p>{t("Such dir eine offene Rolle aus. Dein Entwurf bleibt in diesem Browser gespeichert, bis du ihn abschickst.", "Pick an open role. Your draft stays in this browser until you submit it.")}</p>
    <Link href="/team/apply" className="ct-button" data-kind="primary">{t("Offene Rollen ansehen", "See open roles")}</Link>
  </div></Group>;
  const states: Record<string, [string, string]> = {
    accepted: [t("Angenommen", "Accepted"), t("Deine Bewerbung wurde angenommen.", "Your application was accepted.")],
    denied: [t("Abgelehnt", "Declined"), t("Deine Bewerbung wurde abgelehnt.", "Your application was declined.")],
    withdrawn: [t("Zurückgezogen", "Withdrawn"), t("Diese Bewerbung wurde zurückgezogen.", "This application was withdrawn.")],
    open: [t("In Prüfung", "In review"), t("Das Team prüft deine Bewerbung. Die Entscheidung erscheint hier.", "The team is reviewing your application. The decision will appear here.")],
  };
  const [state, explanation] = states[application.status] || states.open;
  return <>
    <Group title={t("Letzte Bewerbung", "Latest application")}>
      <div className="ct-plan"><p className="ct-plan-state">{state}</p><p>{explanation}</p></div>
      <Row label={t("Rolle", "Role")} value={text(application.role_label || application.role_key)} />
      <Row label={t("Kennung", "Reference")} value={application.ticket || `#${application.user_id}`} />
      <Row label={t("Eingereicht am", "Submitted")} value={day(application.created_at)} />
      {application.decided_at > 0 && <Row label={t("Entschieden am", "Decided")} value={day(application.decided_at)} />}
    </Group>
    {application.reason && <Group title={t("Rückmeldung des Teams", "Feedback from the team")}><p className="ct-text ct-prewrap">{application.reason}</p></Group>}
    <Group><LinkRow href="/team/apply" label={t("Bewerbungen öffnen", "Open applications")} detail={t("Antworten ansehen oder neu bewerben", "Review your answers or apply again")} /></Group>
  </>;
}
