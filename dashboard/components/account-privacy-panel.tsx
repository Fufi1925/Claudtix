"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { api } from "@/lib/api";
import { COOKIES, HINWEIS_COOKIE } from "@/lib/cookie-consent";
import { Disclosure, Group, LinkRow, LoadError, Loading, Row, useAccountCopy, useAccountData } from "@/components/account-ui";

export function AccountPrivacyPanel({ userId }: { userId: string }) {
  const { t, api: text, moment, number } = useAccountCopy();
  const { data, loading, failed, retry } = useAccountData(async () => {
    const [stored, history] = await Promise.all([api.getMyPrivacyInventory(userId), api.getMyErasureRequests(userId)]);
    return { inventory: (stored?.inventory || []) as any[], requests: (history?.requests || []) as any[] };
  }, userId);
  const [downloading, setDownloading] = useState(false);
  const [message, setMessage] = useState<{ text: string; bad?: boolean } | null>(null);

  const download = async () => {
    setDownloading(true); setMessage(null);
    try {
      const copy = await api.exportMyData(userId);
      const url = URL.createObjectURL(new Blob([JSON.stringify(copy, null, 2)], { type: "application/json" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `CloudTIX-daten-${userId}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setMessage({ text: t("Die Datei liegt in deinen Downloads.", "The file is in your downloads.") });
    } catch (error: any) {
      setMessage({ bad: true, text: text(error?.message) || t("Der Download hat nicht geklappt. Versuch es noch einmal.", "The download didn’t work. Try again.") });
    } finally { setDownloading(false); }
  };

  const states: Record<string, string> = {
    undo: t("Rücknahme möglich", "Can be undone"), pending: t("Wird geprüft", "In review"), rejected: t("Abgelehnt", "Declined"),
    completed: t("Abgeschlossen", "Completed"), cancelled: t("Zurückgenommen", "Withdrawn"),
  };
  const [noticeReset, setNoticeReset] = useState(false);

  return <>
    <Group title={t("Deine Datenkopie", "Your data copy")} note={message ? <span role="status" className={message.bad ? "ct-error" : undefined}>{message.text}</span> : t("Eine JSON-Datei mit allem, was zu deinem Konto gespeichert ist.", "A JSON file with everything stored for your account.")}>
      <button type="button" className="ct-row ct-row-action" disabled={downloading} onClick={download}>{downloading ? t("Wird vorbereitet…", "Preparing…") : t("Daten herunterladen", "Download data")}<Download size={18} aria-hidden /></button>
    </Group>

    {loading ? <Loading rows={2} /> : failed || !data
      ? <LoadError onRetry={retry}>{t("Deine Datenübersicht konnte nicht geladen werden.", "Your data overview couldn’t be loaded.")}</LoadError>
      : <Group title={t("Was gespeichert ist", "What’s stored")} note={t("Für Moderations- und Sicherheitsdaten können gesetzliche Aufbewahrungsfristen gelten.", "Legal retention periods may apply to moderation and security data.")}>
        <Disclosure label={t("Gespeicherte Daten", "Stored data")} detail={t(`${number(data.inventory.length)} Bereiche`, `${number(data.inventory.length)} categories`)}
          value={number(data.inventory.reduce((sum, item) => sum + Number(item.count || 0), 0))}>
          {data.inventory.map(item => <Row key={item.key} label={text(item.label)} detail={text(item.purpose)} value={item.count == null ? t("beim Server", "with server") : number(item.count)} />)}
        </Disclosure>
        <Disclosure label="Cookies" detail={t("Nur technisch notwendige, kein Tracking", "Essential only, no tracking")} value={number(COOKIES.length)}>
          {COOKIES.map(item => <Row key={item.name} label={<code>{item.name}</code>} detail={t(`${item.zweck} · ${item.dauer}`, `${item.zweckEn} · ${item.dauerEn}`)} />)}
          <button type="button" className="ct-row ct-row-action" disabled={noticeReset} onClick={() => {
            document.cookie = `${HINWEIS_COOKIE}=; Max-Age=0; path=/; SameSite=Lax`;
            setNoticeReset(true);
          }}><span role="status">{noticeReset ? t("Der Hinweis erscheint beim nächsten Laden wieder", "The notice returns on your next page load") : t("Cookie-Hinweis erneut anzeigen", "Show the cookie notice again")}</span></button>
        </Disclosure>
      </Group>}

    {data && data.requests.length > 0 && <Group title={t("Deine Löschanträge", "Your deletion requests")}>
      {data.requests.map(item => <Row key={item.id} label={moment(item.requested_at)} value={states[item.status] || states.pending}
        detail={[`${t("Kennung", "Reference")} ${String(item.id).slice(0, 10)}`, item.reason && `${t("Grund", "Reason")}: ${item.reason}`].filter(Boolean).join(", ")} />)}
    </Group>}

    <Group>
      <LinkRow href="/privacy" label={t("Datenschutzerklärung", "Privacy policy")} />
      <LinkRow href="/cookies" label={t("Cookie-Richtlinie", "Cookie policy")} />
      <LinkRow href="/konto#gefahrenbereich" label={t("Konto löschen", "Delete account")} />
    </Group>
  </>;
}
