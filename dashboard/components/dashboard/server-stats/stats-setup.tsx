"use client";

import { useEffect, useRef, useState } from "react";
import { Check, FolderOpen, FolderPlus, Loader2, Minus } from "lucide-react";
import { ChannelPicker } from "@/components/dashboard/pickers";
import { WebsiteSelect } from "@/components/ui/website-select";
import type { Copy } from "@/lib/community-events";
import { channelName, statMeaning, type ServerStatsState } from "@/lib/server-stats";
import { ChannelList } from "./stats-parts";

export type SetupAnswer = { kinds: string[]; /** An ID, "new" or empty for none. */ category: string };
type Place = "new" | "existing" | "none";

/** First visit: which numbers, and where. Both already have a good answer. */
export function StatsSetup({ guildId, state, busy, step, t, onStep, onDone, onSkip }: {
  guildId: string; state: ServerStatsState; busy: boolean; step: number; t: Copy; onStep: (step: number) => void; onDone: (answer: SetupAnswer) => void; onSkip: () => void;
}) {
  const offered = state.stats.filter((stat) => !stat.id && !stat.source.startsWith("global") && (state.premium || !stat.premium));
  const [kinds, setKinds] = useState<string[]>(["humans", "boosts"]);
  const [place, setPlace] = useState<Place>(state.current ? "new" : "none");
  const [category, setCategory] = useState("");
  const heading = useRef<HTMLHeadingElement>(null), moved = useRef(false);
  useEffect(() => { if (moved.current) heading.current?.focus(); }, [step]);
  const go = (next: number) => { moved.current = true; onStep(next); };
  const usable = state.categories.filter((entry) => entry.usable && entry.free >= kinds.length);
  const title = place === "new" ? (state.language === "de" ? "📊 Statistiken" : "📊 Statistics") : place === "existing" ? state.categories.find((entry) => entry.id === category)?.name ?? t("Deine Kategorie", "Your category") : null;
  const places: [Place, typeof FolderPlus, string, string][] = [
    ...(state.current ? [["new", FolderPlus, t("Neue Kategorie ganz oben", "New category at the top"), t("CloudTIX legt „Statistiken“ für dich an.", "CloudTIX creates “Statistics” for you.")] as [Place, typeof FolderPlus, string, string]] : []),
    ["existing", FolderOpen, t("Vorhandene Kategorie", "Existing category"), t("Die Kanäle kommen zu den anderen.", "The channels join the others.")],
    ["none", Minus, t("Ohne Kategorie", "No category"), t("Du kannst sie später frei verschieben.", "You can move them freely later.")],
  ];
  return <section className="ct-overview-card ct-stats-setup" aria-labelledby="ct-stats-setup-title">
    <div>
      <p className="ct-stats-step"><span aria-hidden="true"><i data-on /><i data-on={step > 0 || undefined} /></span>{t(`Schritt ${step + 1} von 2`, `Step ${step + 1} of 2`)}</p>
      <div className="ct-stats-pane" key={step} data-back={step === 0 && moved.current || undefined}>
        <h2 id="ct-stats-setup-title" ref={heading} tabIndex={-1}>{step === 0 ? t("Welche Zahlen möchtest du zeigen?", "Which numbers do you want to show?") : t("Wo sollen die Kanäle stehen?", "Where should the channels be?")}</h2>
        {step === 0 ? <fieldset className="ct-hp-choices" disabled={busy}><legend className="sr-only">{t("Zahlen", "Numbers")}</legend>
          {offered.map((stat) => <label key={stat.key} data-checked={kinds.includes(stat.key) || undefined}><input type="checkbox" checked={kinds.includes(stat.key)} onChange={() => setKinds((old) => old.includes(stat.key) ? old.filter((key) => key !== stat.key) : [...old, stat.key])} />
            <span className="ct-stats-tick" aria-hidden="true"><Check size={15} /></span><span><b>{stat.emoji} {stat.name}</b><small>{statMeaning(stat, String, t)}</small></span></label>)}</fieldset>
          : <><fieldset className="ct-hp-choices" disabled={busy}><legend className="sr-only">{t("Ort", "Place")}</legend>
            {places.map(([key, Icon, name, text]) => <label key={key} data-checked={place === key || undefined}><input type="radio" name="ct-stats-place" checked={place === key} onChange={() => setPlace(key)} /><Icon size={20} aria-hidden="true" /><span><b>{name}</b><small>{text}</small></span></label>)}</fieldset>
          {place === "existing" && <div className="ct-stats-where">{state.current ? <WebsiteSelect aria-label={t("Kategorie", "Category")} value={category} disabled={busy} onChange={(event) => setCategory(event.target.value)}>
            <option value="">{t("Kategorie wählen", "Choose a category")}</option>{usable.map((entry) => <option key={entry.id} value={entry.id} translate="no">{entry.name}</option>)}</WebsiteSelect>
            : <ChannelPicker guildId={guildId} value={category} onChange={(next) => setCategory(next || "")} placeholder={t("Kategorie wählen", "Choose a category")} channelTypes={["4"]} searchable disabled={busy} />}</div>}</>}
      </div>
      <div className="ct-vanity-actions">
        {step === 0 ? <button type="button" className="ct-hero-button" disabled={!kinds.length} onClick={() => go(1)}>{t("Weiter", "Continue")}</button>
          : <><button type="button" className="ct-hero-button" disabled={busy || (place === "existing" && !category)} onClick={() => onDone({ kinds, category: place === "new" ? "new" : place === "existing" ? category : "" })}>{busy && <Loader2 size={18} className="animate-spin" aria-hidden="true" />}{busy ? t("Kanäle werden angelegt …", "Creating channels…") : t("Statistiken anlegen", "Create statistics")}</button>
            <button type="button" className="ct-hero-button is-quiet" disabled={busy} onClick={() => go(0)}>{t("Zurück", "Back")}</button></>}
        <button type="button" className="ct-stats-skip" disabled={busy} onClick={onSkip}>{t("Selbst einrichten", "Set up myself")}</button>
      </div>
    </div>
    <ChannelList title={title} rows={offered.filter((stat) => kinds.includes(stat.key)).map((stat) => ({ key: stat.key, label: channelName(stat.emoji, stat.name, stat.value, state) }))} empty={t("Wähle eine Zahl.", "Choose a number.")} t={t} />
  </section>;
}
