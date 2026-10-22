"use client";

import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Globe2, Loader2, Save, Terminal } from "lucide-react";
import { api } from "@/lib/api";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { StickySaveBar, useSaveGuard } from "./save-bar";
import { GuildLanguageWelcome } from "./guild-language-welcome";

export interface GuildSetup {
  guild_id: string; language: "en" | "de"; prefix: string; seen: boolean;
}
const SetupContext = createContext<{ setup: GuildSetup; saved: (value: GuildSetup) => void } | null>(null);

export function GuildSetupBoundary({ initial, userId, guildName, children }: { initial: GuildSetup; userId: string; guildName?: string; children: React.ReactNode }) {
  const [setup, setSetup] = useState(initial);
  const { language, setLanguage } = useLanguage();
  const pathname = usePathname();
  const router = useRouter();
  const target = `/dashboard/guild/${initial.guild_id}/setup`;
  const identity = `${userId}:${initial.guild_id}`;
  const active = useRef<string | null>(identity);
  useEffect(() => {
    active.current = identity;
    return () => { active.current = null; };
  }, [identity]);
  useEffect(() => { setSetup(initial); }, [initial]);
  useEffect(() => { if (language !== setup.language) setLanguage(setup.language); }, [language, setup.language, setLanguage]);
  useEffect(() => {
    if (!setup.seen && pathname !== target) router.replace(target);
  }, [setup.seen, setup.guild_id, pathname, target, router, userId]);
  if (!setup.seen && pathname !== target) return <p role="status" data-no-translate>{setup.language === "de" ? "Setup wird geöffnet …" : "Opening setup …"}</p>;
  const applyLanguage = async (selected: "en" | "de") => {
    const next = await api.updateGuildSetup(setup.guild_id, { language: selected, prefix: setup.prefix });
    if (active.current !== identity) return;
    setSetup(next); setLanguage(next.language); router.refresh();
  };
  const skipLanguage = async () => {
    await api.markGuildSetupSeen(setup.guild_id);
    if (active.current !== identity) return;
    setSetup(current => ({ ...current, seen: true })); router.refresh();
  };
  return <SetupContext.Provider value={{ setup, saved: setSetup }}>
    {children}
    {!setup.seen && pathname === target && <GuildLanguageWelcome key={identity} language={setup.language} guildName={guildName} onApply={applyLanguage} onSkip={skipLanguage} />}
  </SetupContext.Provider>;
}

export function GuildSetupPanel() {
  const state = useContext(SetupContext);
  const router = useRouter();
  const { language, setLanguage } = useLanguage();
  const [selected, setSelected] = useState<"en" | "de">(state?.setup.language || "en");
  const [prefix, setPrefix] = useState(state?.setup.prefix || ">");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const savedLanguage = state?.setup.language;
  const savedPrefix = state?.setup.prefix;
  useEffect(() => { if (savedLanguage && savedPrefix !== undefined) { setSelected(savedLanguage); setPrefix(savedPrefix); } }, [savedLanguage, savedPrefix]);
  const dirty = Boolean(state && (selected !== state.setup.language || prefix !== state.setup.prefix));
  const guard = useSaveGuard(dirty ? 1 : 0, "server-setup");
  if (!state) return null;
  const de = language === "de";
  const save = async () => {
    setBusy(true); setError(""); setDone(false);
    try {
      const next = await api.updateGuildSetup(state.setup.guild_id, { language: selected, prefix });
      state.saved(next); setLanguage(next.language); setDone(true); router.refresh();
    } catch (err: any) { setError(err?.message || (de ? "Speichern fehlgeschlagen." : "Could not save setup.")); }
    finally { setBusy(false); }
  };
  return <div className="mx-auto max-w-3xl space-y-6" data-no-translate>
    <section className="rounded-2xl border border-white/10 bg-[#141414] p-6 sm:p-8 space-y-6">
      <div><h2 className="text-xl font-semibold">{de ? "Dein Server-Setup" : "Your server setup"}</h2><p className="mt-2 text-sm leading-6 text-slate-400">{de ? "Wähle die Sprache des Bots und dein Befehlspräfix. Du kannst beides hier jederzeit ändern." : "Choose your bot language and command prefix. You can change both here at any time."}</p></div>
      <fieldset disabled={busy} className="space-y-3"><legend className="mb-3 flex items-center gap-2 font-medium"><Globe2 size={18} />{de ? "Bot- und Dashboard-Sprache" : "Bot and dashboard language"}</legend>
        <div className="grid grid-cols-2 gap-3">{([["en", "English"], ["de", "Deutsch"]] as const).map(([code, label]) => <label key={code} className={`flex cursor-pointer items-center gap-3 rounded-xl border p-4 ${selected === code ? "border-blue-400 bg-blue-500/10" : "border-white/10"}`}><input type="radio" name="server-language" value={code} checked={selected === code} onChange={() => setSelected(code)} /><span>{code === "en" ? (de ? "Englisch" : "English") : (de ? "Deutsch" : "German")}</span></label>)}</div>
        <p className="text-sm leading-6 text-slate-400">{de ? "Diese Sprache gilt für das Server-Dashboard, Standardnachrichten und bot-eigene Discord-Ausgaben. Eigene Nachrichtentexte und Namen bleiben erhalten." : "This language applies to the server dashboard, default messages and bot-authored Discord responses. Custom message text and names are preserved."}</p>
      </fieldset>
      <label className="block space-y-3"><span className="flex items-center gap-2 font-medium"><Terminal size={18} />{de ? "Befehlspräfix" : "Command prefix"}</span><input aria-label={de ? "Befehlspräfix" : "Command prefix"} value={prefix} onChange={e => setPrefix(e.target.value)} maxLength={10} disabled={busy} spellCheck={false} className="w-full rounded-xl border border-white/15 bg-black/30 p-3 font-mono text-white" /><span className="block text-xs text-slate-400">{de ? "1–10 Zeichen ohne Leerzeichen. Beispiel:" : "1–10 characters without spaces. Example:"} <code>{prefix || ">"}help</code></span></label>
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}{done && <p role="status" className="text-sm text-emerald-300">{de ? "Setup gespeichert." : "Setup saved."}</p>}
      <div className="flex flex-wrap gap-3"><button type="button" disabled={busy || !prefix.trim() || /\s/.test(prefix)} onClick={save} className="inline-flex items-center gap-2 rounded-xl bg-blue-500 px-5 py-3 font-semibold text-white disabled:opacity-50">{busy ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}{de ? "Setup speichern" : "Save setup"}</button><button type="button" disabled={dirty || busy} onClick={() => router.push(`/dashboard/guild/${state.setup.guild_id}`)} className="rounded-xl border border-white/15 px-5 py-3 text-sm">{de ? "Zur Übersicht" : "Go to overview"}</button></div>
    </section>
    <StickySaveBar id="server-setup" count={dirty ? 1 : 0} busy={busy} onSave={save} onDiscard={() => { setSelected(state.setup.language); setPrefix(state.setup.prefix); }} shake={guard.shake} />
  </div>;
}
