"use client";
import { useWebsiteLocale } from "@/lib/i18n/locale";

import { DashboardPrimaryAction } from "@/components/dashboard/dashboard-page-header";

import { ModerationSection, ModerationField, moderationInput } from "@/components/dashboard/moderation-design";
import { WebsiteSelect } from "@/components/ui/website-select";

/**
 * Seven features that worked over chat commands but had no dashboard.
 *
 * They live in one file because they share the same shape — load, edit a
 * draft, save, reload — and splitting that into seven near-identical
 * files would just mean fixing every bug seven times.
 *
 * The pattern each panel follows: `value()` reads the draft first and
 * falls back to what the server sent, so a half-finished edit is never
 * lost by a background reload.
 */

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle, Cake, Calculator, Check, Clock, Gem, Hash, Info, Loader2,
  Lock, Plus, RefreshCw, Save, Send, Trash2, Trophy, Users,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { ChannelPicker, RolePicker } from "@/components/dashboard/pickers";
import { UserPicker } from "@/components/dashboard/user-picker";
import { InlineToggle } from "@/components/dashboard/form-elements";
import {
  Loading, StickySaveBar, usePanel, useSaveGuard,
} from "@/components/dashboard/save-bar";
import { EmojiText, EmojiOnly } from "@/components/dashboard/emoji-field";
import { DiscordEmojiText } from "@/components/dashboard/discord-emoji";

const INPUT =
  "w-full cloudtix-workspace-field bg-[#0f0f0f] border border-slate-800 rounded-xl px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-primary/50 transition-colors";

function Field({ label, hint, children }: any) {
  return (
    <div className="space-y-2">
      <span className="text-xs font-black uppercase tracking-widest text-slate-500">
        {label}
      </span>
      {children}
      {hint && <p className="text-[11px] text-slate-600 leading-relaxed">{hint}</p>}
    </div>
  );
}

function Card({ icon: Icon, title, subtitle, children, onReload }: any) {
  return (
    <div className="cloudtix-workspace-card bg-[#151515] border border-slate-800 rounded-3xl p-4 sm:p-6 space-y-5">
      <div className="flex items-start justify-between gap-4">
        <div className="flex gap-3 min-w-0">
          <div className="h-10 w-10 rounded-2xl bg-primary/15 grid place-items-center shrink-0">
            <Icon className="h-5 w-5 text-primary" />
          </div>
          <div className="min-w-0">
            <p className="font-black text-white">{title}</p>
            {subtitle && (
              <p className="text-[12px] text-slate-400 mt-1 leading-relaxed">
                {subtitle}
              </p>
            )}
          </div>
        </div>
        {onReload && (
          <button
            aria-label="Aktualisieren"
            onClick={onReload}
            className="p-2.5 rounded-xl bg-white/[0.03] border border-white/5 hover:bg-white/[0.06] shrink-0"
          >
            <RefreshCw className="h-4 w-4 text-primary" />
          </button>
        )}
      </div>
      {children}
    </div>
  );
}

function Warn({ children }: any) {
  return (
    <div className="rounded-xl bg-amber-500/[0.06] border border-amber-500/20 p-3.5 flex gap-2.5">
      <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
      <p className="text-[12px] text-amber-200/80 leading-relaxed">{children}</p>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════ *
 * Sticky messages
 * ══════════════════════════════════════════════════════════════════ */

export { StickyPanel } from "./sticky-panel";

/* ══════════════════════════════════════════════════════════════════ *
 * Counting
 * ══════════════════════════════════════════════════════════════════ */

export function CountingPanel({ guildId }: { guildId: string }) {
  const en = useWebsiteLocale() === "en-GB";
  const load = useCallback(() => api.getCounting(guildId), [guildId]);
  const p = usePanel(load);
  const guard = useSaveGuard(p.dirty, "counting-save-bar");
  const [setTo, setSetTo] = useState("");

  if (p.loading) return <Loading />;

  const mode = p.value("mode") || "reset";
  // null means "follow the shared setting" — the selector shows that as
  // its own option rather than silently picking one.
  const wrongMode = p.value("wrong_number_mode") ?? null;
  const doubleMode = p.value("double_post_mode") ?? null;
  const warnings: string[] = p.data?.warnings || [];

  return (
    <section className="space-y-5">
      {warnings.length > 0 && (
        <Warn>
          <span className="font-bold">Das Spiel läuft nicht rund:</span>
          <br />
          {warnings.map((w, i) => (
            <span key={i}>
              • {w}
              <br />
            </span>
          ))}
        </Warn>
      )}

      <Card
        icon={Calculator}
        title="Counting"
        subtitle="Alle zählen gemeinsam hoch — eine Zahl nach der anderen."
        onReload={p.reload}
      >
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div className="cloudtix-workspace-field bg-[#0f0f0f] border border-slate-800 rounded-2xl px-4 py-3">
            <p className="text-2xl font-black text-white tabular-nums">
              {p.data?.current ?? 0}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">Aktueller Stand</p>
          </div>
          <div className="cloudtix-workspace-field bg-[#0f0f0f] border border-slate-800 rounded-2xl px-4 py-3">
            <p className="text-2xl font-black text-primary tabular-nums">
              {p.data?.next_number ?? 1}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">Als Nächstes</p>
          </div>
          <div className="cloudtix-workspace-field bg-[#0f0f0f] border border-slate-800 rounded-2xl px-4 py-3">
            <p className="text-2xl font-black text-amber-400 flex items-center gap-1.5 tabular-nums">
              <Trophy className="h-4 w-4 shrink-0" />
              {p.data?.high_score ?? 0}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">Rekord</p>
          </div>
        </div>

        {p.data?.last_user_name && (
          <div className="flex items-center gap-2.5 rounded-xl cloudtix-workspace-field bg-[#0f0f0f] border border-slate-800 px-4 py-2.5">
            {p.data?.last_user_avatar && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={p.data.last_user_avatar}
                alt=""
                className="h-6 w-6 rounded-full"
              />
            )}
            <p className="text-[12px] text-slate-400">
              Zuletzt gezählt von{" "}
              <span className="text-white font-bold">{p.data.last_user_name}</span>
            </p>
          </div>
        )}

        <InlineToggle
          checked={p.value("enabled")}
          onCheckedChange={(v: boolean) => p.set("enabled", v)}
          label="Zählen aktiv"
        />

        <Field
          label="Kanal"
          hint="Nur in diesem Kanal wird gezählt. Der Bot braucht dort Schreibrechte, „Nachrichten verwalten“ und „Reaktionen hinzufügen“."
        >
          <ChannelPicker
            guildId={guildId}
            value={p.value("channel") || ""}
            onChange={(id) => p.set("channel", id)}
            placeholder="Kanal wählen"
            channelTypes={["0", "5"]}
          />
        </Field>

      </Card>

      <Card
        icon={Users}
        title="Regeln"
        subtitle="Wie streng das Spiel sein soll."
      >
        <InlineToggle
          checked={p.value("require_alternate")}
          onCheckedChange={(v: boolean) => p.set("require_alternate", v)}
          label="Immer abwechseln"
          hint="Wer gerade gezählt hat, muss warten bis jemand anders dran war. Verhindert, dass eine Person allein durchzählt."
        />

        <Field
          label="Bei einem Fehler"
          hint="Gilt für alle Regelbrüche, solange unten nichts Eigenes eingestellt ist."
        >
          <div className="grid grid-cols-2 gap-2">
            {[
              { id: "reset", label: "Zurück auf 0", desc: "Streng" },
              { id: "continue", label: "Weiterzählen", desc: "Entspannt" },
            ].map((o) => (
              <button
                key={o.id}
                onClick={() => p.set("mode", o.id)}
                className={cn(
                  "text-left rounded-2xl border p-4 transition-all",
                  mode === o.id
                    ? "bg-primary/10 border-primary/40"
                    : "cloudtix-workspace-field bg-[#0f0f0f] border-slate-800 hover:border-slate-700"
                )}
              >
                <p className="text-sm font-bold text-white">{o.label}</p>
                <p className="text-[11px] text-slate-500 mt-0.5">{o.desc}</p>
              </button>
            ))}
          </div>
        </Field>

        <details className="group rounded-2xl cloudtix-workspace-field bg-[#0f0f0f] border border-slate-800 overflow-hidden">
          <summary className="cursor-pointer list-none px-4 py-3 flex items-center justify-between">
            <span className="text-xs font-black uppercase tracking-widest text-slate-400">
              Pro Fehlerart einstellen
            </span>
            <Plus className="h-4 w-4 text-slate-500 group-open:rotate-45 transition-transform" />
          </summary>
          <div className="px-4 pb-4 space-y-4">
            {[
              {
                key: "wrong_number_mode",
                value: wrongMode,
                label: "Falsche Zahl",
                hint: "Jemand schreibt eine Zahl, die nicht an der Reihe ist.",
              },
              {
                key: "double_post_mode",
                value: doubleMode,
                label: "Zweimal hintereinander",
                hint: "Nur wichtig, wenn „Immer abwechseln“ an ist.",
              },
            ].map((row) => (
              <Field key={row.key} label={row.label} hint={row.hint}>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: null, label: "Wie oben" },
                    { id: "reset", label: "Auf 0" },
                    { id: "continue", label: "Weiter" },
                  ].map((o) => (
                    <button
                      key={String(o.id)}
                      onClick={() => p.set(row.key, o.id)}
                      className={cn(
                        "rounded-xl border px-3 py-2.5 text-xs font-bold transition-all",
                        row.value === o.id
                          ? "bg-primary/10 border-primary/40 text-white"
                          : "cloudtix-workspace-field bg-[#0f0f0f] border-slate-800 text-slate-400 hover:border-slate-700"
                      )}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
              </Field>
            ))}
          </div>
        </details>
      </Card>

      <Card
        icon={Hash}
        title="Kanal aufräumen"
        subtitle="Was mit Nachrichten passiert, die keine gültige Zahl sind."
      >
        <InlineToggle
          checked={p.value("allow_chat")}
          onCheckedChange={(v: boolean) => p.set("allow_chat", v)}
          label="Normalen Text stehen lassen"
          hint="An: „gg“ oder „nice“ bleiben stehen und brechen die Kette nicht. Aus: alles außer Zahlen wird gelöscht. Bot-Befehle bleiben in beiden Fällen unangetastet."
        />

        <InlineToggle
          checked={p.value("delete_wrong")}
          onCheckedChange={(v: boolean) => p.set("delete_wrong", v)}
          label="Falsche Zahlen löschen"
          hint="Aus: die falsche Zahl bleibt stehen, der Bot schreibt nur einen Hinweis."
        />

        <InlineToggle
          checked={p.value("react_success")}
          onCheckedChange={(v: boolean) => p.set("react_success", v)}
          label="Haken bei richtiger Zahl"
        />

        {p.value("react_success") && (
          <Field
            label="Eigenes Emoji"
            hint="Leer lassen für den Standard-Haken. Eigene Emojis nur von Servern, auf denen der Bot ist — sonst nimmt er wieder den Haken."
          >
            <EmojiOnly value={p.value("success_emoji") ?? ""} onChange={text => p.set("success_emoji", text)} />
            {/* Ersetzen statt anhaengen: als Reaktion ist genau ein
                Emoji erlaubt. */}

          </Field>
        )}

        <Field
          label="Meilenstein alle"
          hint="Der Bot meldet sich bei jedem Vielfachen. 0 schaltet die Meldungen ab."
        >
          <input
            aria-label="Meilenstein alle"
            type="number"
            min={0}
            max={10000}
            className={INPUT}
            value={p.value("milestone_every") ?? 100}
            onChange={(e) => p.set("milestone_every", Number(e.target.value))}
          />
        </Field>

      </Card>

      <Card
        icon={Trophy}
        title="Zähler verwalten"
        subtitle="Stand von Hand setzen oder das Spiel neu starten."
      >
        <Field
          label="Stand setzen"
          hint="Nützlich, wenn ihr woanders weitergezählt habt. Die nächste erwartete Zahl ist dann eins höher."
        >
          <div className="flex gap-2">
            <input
              aria-label={en ? "Current count" : "Zählerstand"}
              type="number"
              min={0}
              className={INPUT}
              value={setTo}
              onChange={(e) => setSetTo(e.target.value)}
              placeholder={String(p.data?.current ?? 0)}
            />
            <button
              onClick={async () => {
                const value = Number(setTo);
                if (!setTo.trim() || Number.isNaN(value) || value < 0) {
                  toast.error("Bitte eine Zahl ab 0 eingeben.");
                  return;
                }
                await p.act(() =>
                  api.updateCounting(guildId, { current: value })
                );
                setSetTo("");
              }}
              disabled={p.busy}
              className="px-5 rounded-xl bg-primary text-xs font-black uppercase tracking-widest shrink-0 hover:brightness-110 disabled:opacity-40 transition-all"
            >
              Setzen
            </button>
          </div>
        </Field>

        <div className="grid sm:grid-cols-2 gap-2">
          <button
            onClick={() =>
              p.act(
                () => api.resetCounting(guildId),
                { de: "Zähler auf 0 setzen? Der Rekord bleibt erhalten.", en: "Reset the counter to 0? Your high score will be kept." },
                { confirmLabel: { de: "Zurücksetzen", en: "Reset" }, destructive: true }
              )
            }
            disabled={p.busy}
            className="w-full py-3 rounded-xl bg-white/[0.03] border border-white/10 text-xs font-black uppercase tracking-widest text-slate-400 hover:text-white disabled:opacity-40 transition-all"
          >
            Zähler zurücksetzen
          </button>
          <button
            onClick={() =>
              p.act(
                () => api.resetCounting(guildId, false),
                { de: "Zähler und Rekord löschen? Das lässt sich nicht rückgängig machen.", en: "Clear both the counter and high score? You can’t undo this." },
                { confirmLabel: { de: "Beides löschen", en: "Clear both" }, destructive: true }
              )
            }
            disabled={p.busy}
            className="w-full py-3 rounded-xl bg-red-500/[0.06] border border-red-500/20 text-xs font-black uppercase tracking-widest text-red-300 hover:bg-red-500/10 disabled:opacity-40 transition-all"
          >
            Auch Rekord löschen
          </button>
        </div>

        <button
          onClick={() =>
            p.act(
              () => api.announceCounting(guildId),
              { de: "Alle Nachrichten im Zählkanal löschen? CloudTIX postet die Regeln und setzt den Zähler auf 0. Der Rekord bleibt erhalten.", en: "Delete all messages in the counting channel? CloudTIX will post the rules and reset the counter to 0. Your high score will be kept." },
              { confirmLabel: { de: "Kanal leeren", en: "Clear channel" }, destructive: true }
            )
          }
          disabled={p.busy || !p.data?.channel}
          className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-white/[0.03] border border-white/10 text-xs font-black uppercase tracking-widest text-slate-400 hover:text-white disabled:opacity-40 transition-all"
        >
          <Send className="h-3.5 w-3.5" />
          Kanal leeren &amp; Regeln posten
        </button>
        <p className="text-[11px] text-slate-500 -mt-1">
          Löscht <span className="text-slate-300">alle</span> Nachrichten im
          Zähl-Kanal, postet die Regeln und setzt den Zähler auf 0. Die
          Regel-Nachricht hält sich danach selbst aktuell &mdash; &bdquo;Als
          Nächstes&ldquo; und der Rekord werden live mitgeschrieben. Dasselbe
          passiert automatisch, sobald der Zähler durch einen Fehler auf 0
          zurückfällt. Sehr alte Nachrichten dauern länger, weil Discord sie
          nur einzeln löschen lässt.
        </p>
      </Card>

      <StickySaveBar
        id="counting-save-bar"
        count={p.dirty}
        busy={p.busy}
        shake={guard.shake}
        onDiscard={p.discard}
        onSave={() => p.act(() => api.updateCounting(guildId, p.draft))}
      />
    </section>
  );
}
