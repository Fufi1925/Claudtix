"use client";

/**
 * Mit welchen Emojis der Bot reagiert, wenn jemand erwähnt wird.
 *
 * Die Regeln des Bots stehen im Code. Eine Änderung legt sich darüber;
 * Zurücksetzen entfernt nur diese Überschreibung, nie die Regel selbst.
 */

import React, { useCallback, useState } from "react";
import { Pencil, Plus, RotateCcw, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { EmojiPicker } from "@/components/dashboard/emoji-picker";
import { useDashboardConfirmation } from "./dashboard-confirmation";
import { DashboardPrimaryAction } from "./dashboard-page-header";
import { Avatar, Button, CopyId, Dialog, Empty, Field, IconButton, Input, Loaded, Row, Rows, Section, Stack, Status, Toggle, useAction, useResource } from "./admin-ui";

interface EmojiInfo { raw: string; name: string; id: string; animated: boolean; url: string | null }
interface Rule {
  user_id: string; emojis: EmojiInfo[];
  /** Der mitgelieferte Stand, nur bei eingebauten Regeln gefüllt. */
  default_emojis: EmojiInfo[];
  note: string; enabled: boolean; builtin: boolean;
  /** Weicht das, was gilt, vom Code-Stand ab? */
  customised: boolean;
  name?: string; avatar?: string | null;
}
const Picture = ({ info }: { info: EmojiInfo }) => info.url
  // eslint-disable-next-line @next/next/no-img-element
  ? <img src={info.url} alt={`:${info.name}:`} loading="lazy" /> : <span>?</span>;

export function PingReactionsPanel() {
  const confirm = useDashboardConfirmation();
  const load = useCallback(() => api.pingReactions() as Promise<any>, []);
  const resource = useResource(load);
  const { busy, run } = useAction();
  const [open, setOpen] = useState(false);
  const [userId, setUserId] = useState("");
  const [picked, setPicked] = useState<EmojiInfo[]>([]);
  const [note, setNote] = useState("");
  const [editing, setEditing] = useState("");
  // Beim Bearbeiten einer pausierten Regel bleibt sie pausiert.
  const [editingEnabled, setEditingEnabled] = useState(true);
  const maxReactions = resource.data?.limits?.max_reactions ?? 20;

  const reset = () => { setOpen(false); setUserId(""); setPicked([]); setNote(""); setEditing(""); setEditingEnabled(true); };
  const addEmoji = (raw: string) => {
    if (picked.some((entry) => entry.raw === raw)) { toast.info("Das Emoji ist schon dabei."); return; }
    if (picked.length >= maxReactions) { toast.error(`Discord erlaubt höchstens ${maxReactions} Reaktionen.`); return; }
    const match = /^<(a?):([A-Za-z0-9_]+):(\d+)>$/.exec(raw);
    if (!match) { toast.error("Hier gehen nur eigene Emojis des Bots."); return; }
    const animated = Boolean(match[1]);
    setPicked([...picked, { raw, name: match[2], id: match[3], animated, url: `https://cdn.discordapp.com/emojis/${match[3]}.${animated ? "gif" : "png"}?size=48` }]);
  };
  const save = async () => {
    if (await run("save", () => api.pingReactionSave({
      user_id: userId.trim(),
      emojis: picked.map((entry) => entry.raw),
      note,
      enabled: editing ? editingEnabled : true,
    }), "Gespeichert.")) { reset(); await resource.reload(); }
  };
  const remove = async (rule: Rule) => {
    if (await confirm({ title: "Regel löschen?", message: `Auf Erwähnungen von ${rule.name || rule.user_id} reagiert der Bot dann nicht mehr.`, confirmLabel: "Löschen", destructive: true })
      && await run(rule.user_id, () => api.pingReactionDelete(rule.user_id), "Regel gelöscht.")) await resource.reload();
  };
  /** Löscht nur die Überschreibung. Danach gilt wieder der Stand aus dem Code. */
  const reset_ = async (rule: Rule) => {
    if (await run(rule.user_id, () => api.pingReactionDelete(rule.user_id), "Zurückgesetzt.")) await resource.reload();
  };
  const toggle = async (rule: Rule) => {
    if (await run(`toggle-${rule.user_id}`, () => api.pingReactionToggle(rule.user_id, !rule.enabled), rule.enabled ? "Pausiert." : "Aktiv.")) await resource.reload();
  };
  const edit = (rule: Rule) => {
    setEditing(rule.user_id);
    setEditingEnabled(rule.enabled);
    setUserId(rule.user_id);
    // Eine pausierte Regel liefert keine Emojis; dann gelten die mitgelieferten.
    setPicked(rule.emojis.length ? rule.emojis : rule.default_emojis);
    setNote(rule.note);
    setOpen(true);
  };
  const emojis = (rule: Rule) => rule.emojis.length > 0 && <div className="adm-emojis" style={{ paddingLeft: 49 }}>{rule.emojis.map((info) => <span key={info.raw} data-tip={`:${info.name}:`}><Picture info={info} /></span>)}</div>;
  const validId = /^\d{15,22}$/.test(userId.trim());

  return (
    <Stack>
      <DashboardPrimaryAction><button type="button" disabled={!resource.data} onClick={() => { reset(); setOpen(true); }}><Plus size={16} />Neue Regel</button></DashboardPrimaryAction>
      <Loaded resource={resource} rows={5}>{(data) => <>
        {data.builtin?.length > 0 && <Section title="Mitgeliefert" flush hint="Gelten ohne Zutun. Eine Änderung lässt sich jederzeit zurücksetzen."><Rows label="Mitgeliefert">{(data.builtin as Rule[]).map((rule) => (
          <Row key={rule.user_id} muted={!rule.enabled} lead={<Avatar src={rule.avatar} name={rule.name} size={36} />} title={<span data-no-translate>{rule.name || rule.user_id}</span>} meta={<><CopyId value={rule.user_id} />{rule.note && <> · <span data-no-translate>{rule.note}</span></>}</>}
            trailing={<>{rule.customised && <Status tone="info">geändert</Status>}
              <IconButton icon={RotateCcw} label={rule.customised ? "Zurücksetzen" : "Entspricht dem Original"} busy={busy === rule.user_id} disabled={Boolean(busy) || !rule.customised} onClick={() => void reset_(rule)} />
              <IconButton icon={Pencil} label="Bearbeiten" disabled={Boolean(busy)} onClick={() => edit(rule)} />
              <Toggle label={`${rule.name || rule.user_id}: aktiv`} checked={rule.enabled} busy={busy === `toggle-${rule.user_id}`} disabled={Boolean(busy)} onChange={() => void toggle(rule)} /></>}>{emojis(rule)}</Row>
        ))}</Rows></Section>}
        {/* Die eigenen Einträge */}
        <Section title="Eigene Regeln" flush hint={`Gelten auf allen Servern. Discord nimmt höchstens ${maxReactions} Reaktionen pro Nachricht an.`}>{!data.rules?.length ? <Empty title="Noch keine eigene Regel" /> : <Rows label="Eigene Regeln">{(data.rules as Rule[]).map((rule) => (
          <Row key={rule.user_id} muted={!rule.enabled} lead={<Avatar src={rule.avatar} name={rule.name} size={36} />} title={<span data-no-translate>{rule.name || rule.user_id}</span>} meta={<><CopyId value={rule.user_id} />{rule.note && <> · <span data-no-translate>{rule.note}</span></>}</>}
            trailing={<><IconButton icon={Trash2} tone="danger" label="Löschen" busy={busy === rule.user_id} disabled={Boolean(busy)} onClick={() => void remove(rule)} /><IconButton icon={Pencil} label="Bearbeiten" disabled={Boolean(busy)} onClick={() => edit(rule)} />
              <Toggle label={`${rule.name || rule.user_id}: aktiv`} checked={rule.enabled} busy={busy === `toggle-${rule.user_id}`} disabled={Boolean(busy)} onChange={() => void toggle(rule)} /></>}>{emojis(rule)}</Row>
        ))}</Rows>}</Section>
      </>}</Loaded>
      {open && <Dialog title={editing ? "Regel bearbeiten" : "Neue Regel"} description="Wird diese Person erwähnt, reagiert der Bot mit den gewählten Emojis." busy={busy === "save"} onClose={reset} footer={<><Button disabled={busy === "save"} onClick={reset}>Abbrechen</Button><Button tone="primary" busy={busy === "save"} disabled={!validId || !picked.length} onClick={() => void save()}>Speichern</Button></>}>
        <div className="adm-form">
          <Field label="Discord-ID" error={userId && !validId && "Eine Nutzer-ID hat 15 bis 22 Ziffern."}><Input inputMode="numeric" maxLength={22} value={userId} disabled={Boolean(editing)} onChange={(event) => setUserId(event.target.value.replace(/\D/g, ""))} /></Field>
          <div className="adm-field"><span className="adm-small">Emojis <span className="adm-muted adm-num">{picked.length} / {maxReactions}</span></span>
            {picked.length > 0 && <div className="adm-emojis">{picked.map((info) => <button key={info.raw} type="button" aria-label={`${info.name} entfernen`} data-tip={`:${info.name}: entfernen`} onClick={() => setPicked(picked.filter((entry) => entry.raw !== info.raw))}><Picture info={info} /><X size={12} aria-hidden="true" /></button>)}</div>}
            <div><EmojiPicker onPick={addEmoji} label="Emoji wählen" /></div></div>
          <Field label="Notiz" optional hint="Nur für das Team sichtbar."><Input value={note} maxLength={200} onChange={(event) => setNote(event.target.value)} /></Field>
        </div>
      </Dialog>}
    </Stack>
  );
}
