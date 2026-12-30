"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  ArrowRight,
  Check,
  Cloud,
  Loader2,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { cloudyViewport } from "@/lib/cloudy";
import { CLOUDY_KNOWLEDGE, cloudyVisibleGuilds, helpForPage } from "@/lib/cloudy-help";
import { CloudyDenied } from "@/lib/cloudy-authorize";
import { runCloudyPageSteps, describeCloudyStep } from "@/lib/cloudy-page-actions";
import { prepareCloudySteps, type CloudyPreparedStep } from "@/lib/cloudy-controls";
import { previousCloudyVisit } from "@/lib/cloudy-session";
import type { CloudyGuideResult, CloudyPose, useCloudyGuide } from "./use-cloudy-guide";
import {
  fuzzyCloudyMatches,
  normalizeCloudyIntent,
  type CloudyGuild,
  type CloudyIntent,
} from "@/lib/cloudy-intent";
import {
  CloudyActionClarification,
  executeCloudyActions,
  prepareCloudyActions,
  type CloudyActionProposal,
  type CloudyActionResult,
} from "@/lib/cloudy-actions";
import { useCloudy } from "./cloudy-provider";

type Stage =
  | "loading"
  | "servers"
  | "ready"
  | "navigating"
  | "preparing"
  | "proposal"
  | "question"
  | "executing"
  | "result"
  | "error";
type Choice = CloudyActionClarification["choices"][number];
export type CloudyOutcome = Readonly<{
  tone: "success" | "denied" | "failed" | "stopped" | "waiting";
  text: string;
  /** Keep the page free instead of returning to the conversation. */
  resume?: boolean;
}>;
type Props = {
  intent: CloudyIntent;
  guide: ReturnType<typeof useCloudyGuide>;
  onClose: () => void;
  onPose: (pose: CloudyPose, duration?: number) => void;
  onRect: (rect: DOMRect) => void;
  onOutcome: (outcome: CloudyOutcome) => void;
};
/** Stages in which the person has to read or decide something. */
const ASKING: ReadonlySet<Stage> = new Set(["servers", "question", "ready", "proposal", "result", "error"]);
const POSES: Partial<Record<Stage, CloudyPose>> = { loading: "search", preparing: "think", servers: "wait", question: "wait", ready: "wait", proposal: "wait", executing: "think" };

const safeGuild = (value: unknown): value is CloudyGuild => {
  if (!value || typeof value !== "object") return false;
  const guild = value as Partial<CloudyGuild>;
  return (
    typeof guild.id === "string" &&
    /^\d{17,20}$/.test(guild.id) &&
    typeof guild.name === "string" &&
    guild.name.length <= 200 &&
    typeof guild.can_open === "boolean"
  );
};

/** The page may still be loading its module state when Cloudy arrives. */
async function moduleSwitch(signal: AbortSignal): Promise<HTMLElement | null> {
  for (let tick = 0; tick < 25 && !signal.aborted; tick++) {
    const element = document.querySelector<HTMLInputElement>(".ct-module-status input:not(:disabled)");
    if (element) return element;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  return null;
}
function switchedText(proposal: CloudyActionProposal, en: boolean): string {
  const seen = new Map<string, boolean>();
  for (const step of proposal.steps)
    seen.set(step.label.split(" · ")[0], Object.values(step.body)[0] === true);
  return [...seen].map(([label, on]) => en
    ? `${label} is now ${on ? "on" : "off"}.`
    : `${label} ist jetzt ${on ? "eingeschaltet" : "ausgeschaltet"}.`).join(" ") + (en ? ` Confirmed for ${proposal.guild.name}.` : ` Bestätigt für ${proposal.guild.name}.`);
}

/** Fresh intents are presented here; old conversation messages never start work. */
export function CloudyTask({
  intent,
  guide,
  onClose,
  onPose,
  onRect,
  onOutcome,
}: Props) {
  const { userId, compact, automation } = useCloudy();
  const { language } = useLanguage();
  const en = language === "en";
  const [stage, setStage] = useState<Stage>("loading");
  const [message, setMessage] = useState("");
  const [guilds, setGuilds] = useState<CloudyGuild[]>([]);
  const [selected, setSelected] = useState<CloudyGuild | null>(null);
  const [query, setQuery] = useState(intent.guild_query || "");
  const [choices, setChoices] = useState<Choice[]>([]);
  const [proposal, setProposal] = useState<CloudyActionProposal | null>(null);
  const [result, setResult] = useState<CloudyActionResult | null>(null);
  const [now, setNow] = useState(Date.now());
  const [guiding, setGuiding] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const pending = useRef<AbortController | null>(null);
  const generation = useRef(0);
  const currentIntent = useRef(intent);
  const mounted = useRef(false);
  const submitted = useRef(false);
  const english = useRef(en);
  const callbacks = useRef({ guide, onPose, onRect, onOutcome, onClose });
  callbacks.current = { guide, onPose, onRect, onOutcome, onClose };
  english.current = en;
  const mode = useRef(automation.mode);
  mode.current = automation.mode;
  const [pageSteps, setPageSteps] = useState<CloudyPreparedStep[] | null>(null);
  const [denied, setDenied] = useState(false);
  /** What the button of the "ready" stage starts. */
  const proceed = useRef<(() => void) | null>(null);
  const run = useRef<(proposal: CloudyActionProposal, confirmed: boolean) => Promise<void>>(async () => {});
  const runPage = useRef<(steps: CloudyPreparedStep[]) => Promise<void>>(async () => {});
  useEffect(() => {
    callbacks.current.onPose(POSES[stage] || null);
  }, [stage]);
  /** Failed and stopped requests end with one clear sentence. */
  const finishNavigation = (result: CloudyGuideResult) => callbacks.current.onOutcome({
    tone: result.status === "arrived" || result.status === "here" ? "success" : result.status,
    text: result.message,
    ...(result.status === "stopped" ? { resume: false } : {}),
  });

  const operation = () => {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    const token = ++generation.current;
    return {
      controller,
      active: () =>
        mounted.current &&
        !controller.signal.aborted &&
        generation.current === token,
    };
  };
  const close = () => {
    pending.current?.abort();
    generation.current++;
    callbacks.current.onClose();
  };

  const prepare = useCallback(
    async (
      next: CloudyIntent,
      guild: CloudyGuild,
      controller: AbortController,
      active: () => boolean,
    ) => {
      if (!active()) return;
      setStage("preparing");
      setMessage(
        english.current
          ? "I’m checking the current settings and the exact target…"
          : "Ich prüfe die aktuellen Einstellungen und das genaue Ziel…",
      );
      try {
        const prepared = await prepareCloudyActions(
          next,
          guild,
          controller.signal,
          english.current ? "en" : "de",
        );
        if (!active()) return;
        submitted.current = false;
        setChoices([]);
        if (prepared.unchanged) {
          callbacks.current.onOutcome({
            tone: "success",
            text: english.current ? "That’s already set. I didn’t change anything." : "Das ist schon so eingestellt. Ich habe nichts geändert.",
          });
          return;
        }
        setProposal(prepared);
        setNow(Date.now());
        // Harmless and clearly requested: done directly, then verified.
        if (!prepared.confirm && mode.current === "auto") await run.current(prepared, false);
        else setStage("proposal");
      } catch (error) {
        if (!active()) return;
        setProposal(null);
        setDenied(error instanceof CloudyDenied && error.forbidden);
        if (error instanceof CloudyActionClarification) {
          setMessage(error.question);
          setChoices(error.choices);
          setStage("question");
        } else {
          setMessage(
            error instanceof Error
              ? error.message
              : english.current
                ? "I couldn’t prepare this request. Please check your access and try again."
                : "Ich konnte die Anfrage nicht vorbereiten. Prüfe deinen Zugriff und versuche es erneut.",
          );
          setStage("error");
        }
      }
    },
    [],
  );

  const visit = useCallback(
    async (next: CloudyIntent, guild?: CloudyGuild, agreed = false): Promise<void> => {
      const { controller, active } = operation();
      currentIntent.current = next;
      setProposal(null);
      setChoices([]);
      setResult(null);
      setSelected(guild || null);
      if (next.question) {
        setMessage(next.question);
        setStage("question");
        return;
      }
      if (guild && !guild.can_open) {
        setMessage(
          english.current
            ? "You can see this server in the admin panel, but you don’t have access to its workspace. Ask for an accepted support grant or permission to manage this server."
            : "Du kannst diesen Server im Admin-Panel sehen, hast aber keinen Zugriff auf seinen Arbeitsbereich. Dafür brauchst du eine angenommene Supportfreigabe oder die Berechtigung, diesen Server zu verwalten.",
        );
        setStage("error");
        return;
      }
      const firstModule = next.changes?.[0]?.module;
      const moduleDestination =
        firstModule === "prefix" ? "settings" : firstModule;
      const configuredPage =
        next.kind === "configure" &&
        moduleDestination &&
        CLOUDY_KNOWLEDGE.some(
          (area) =>
            area.id === moduleDestination && area.path.includes("{guildId}"),
        )
          ? moduleDestination
          : undefined;
      const destination =
        next.destination ||
        configuredPage ||
        (guild ? `guild:${guild.id}` : "guilds");
      if (mode.current === "ask" && !agreed) {
        const area = CLOUDY_KNOWLEDGE.find((item) => item.id === destination);
        const title = area?.title[english.current ? 1 : 0] || guild?.name || destination;
        setMessage(english.current ? `Shall I take you to “${title}”?` : `Soll ich dich zu „${title}“ bringen?`);
        proceed.current = () => void visit(next, guild, true);
        setStage("ready");
        return;
      }
      setStage("navigating");
      setMessage(
        english.current
          ? "Follow me — I’m opening the right controls."
          : "Komm mit — ich öffne die passenden Bedienelemente.",
      );
      try {
        const result = await callbacks.current.guide.navigate(destination, guild);
        if (!active()) return;
        const reached = result.status === "arrived" || result.status === "here";
        if (!reached || next.kind === "navigate" || next.kind === "search") {
          finishNavigation(result);
          return;
        }
        if (!guild)
          throw new Error(
            english.current
              ? "Choose a server first."
              : "Wähle zuerst einen Server.",
          );
        await prepare(next, guild, controller, active);
      } catch (error) {
        if (!active()) return;
        setMessage(
          error instanceof Error
            ? error.message
            : english.current
              ? "This request could not be opened."
              : "Diese Anfrage konnte nicht geöffnet werden.",
        );
        setStage("error");
      }
    },
    [prepare],
  );

  useEffect(() => {
    mounted.current = true;
    setStage("loading");
    setQuery(intent.guild_query || "");
    setSelected(null);
    setProposal(null);
    setResult(null);
    const controller = new AbortController();
    pending.current = controller;
    const token = ++generation.current;
    const active = () =>
      mounted.current &&
      !controller.signal.aborted &&
      generation.current === token;
    // Delay the first run so a React development remount cannot replay navigation.
    const start = setTimeout(() => {
      void (async () => {
        const parsed = normalizeCloudyIntent(intent);
        if (!parsed) {
          if (active()) {
            setMessage(
              english.current
                ? "Please describe what you want to do again."
                : "Beschreibe bitte noch einmal, was du machen möchtest.",
            );
            setStage("question");
          }
          return;
        }
        currentIntent.current = parsed;
        if (mode.current === "chat") {
          if (active()) callbacks.current.onClose();
          return;
        }
        if (parsed.kind === "back" && !parsed.question) {
          const path = previousCloudyVisit();
          const go = async () => {
            setStage("navigating");
            const result = path ? await callbacks.current.guide.revisit(path) : null;
            if (!active()) return;
            finishNavigation(result || {
              status: "failed",
              message: english.current ? "I don’t know an earlier page from this visit." : "Aus diesem Besuch kenne ich keine vorherige Seite.",
            });
          };
          if (path && mode.current === "ask") {
            const area = helpForPage(path);
            const title = area.id === "other" ? path : area.title[english.current ? 1 : 0];
            if (!active()) return;
            setMessage(english.current ? `Shall I go back to “${title}”?` : `Soll ich zurück zu „${title}“ gehen?`);
            proceed.current = () => void go();
            setStage("ready");
          } else if (active()) await go();
          return;
        }
        if (parsed.kind === "ui" && parsed.steps) {
          const prepared = prepareCloudySteps(parsed.steps);
          if (!active()) return;
          if (!prepared) {
            setMessage(english.current ? "This page has changed. Please ask me again." : "Diese Seite hat sich geändert. Frag mich bitte noch einmal.");
            setStage("error");
            return;
          }
          setPageSteps(prepared);
          const looking = prepared.every((step) => step.risk === "view");
          const direct = mode.current === "auto" && !prepared.some((step) => step.risk === "ask") && (looking || !parsed.review);
          if (direct) await runPage.current(prepared);
          else setStage("proposal");
          return;
        }
        if (parsed.question) {
          if (active()) {
            setMessage(parsed.question);
            setStage("question");
          }
          return;
        }
        const entry = CLOUDY_KNOWLEDGE.find(
          (area) => area.id === parsed.destination,
        );
        const needsGuild =
          parsed.kind === "configure" ||
          parsed.kind === "moderate" ||
          parsed.kind === "search" ||
          Boolean(parsed.guild_query) ||
          Boolean(entry?.path.includes("{guildId}"));
        if (!needsGuild) {
          if (active()) await visit(parsed);
          return;
        }
        if (!userId) {
          if (active()) {
            setMessage(
              english.current
                ? "Sign in with Discord to choose a server."
                : "Melde dich mit Discord an, um einen Server auszuwählen.",
            );
            setStage("error");
          }
          return;
        }
        setMessage(
          english.current
            ? "I’m loading the servers you can access…"
            : "Ich lade die Server, auf die du zugreifen kannst…",
        );
        const timeout = setTimeout(() => controller.abort(), 20_000);
        try {
          const response = await fetch("/api/cloudy/context", {
            signal: controller.signal,
            credentials: "same-origin",
            cache: "no-store",
          });
          const body = await response.json();
          if (
            !response.ok ||
            body.current_user_id !== userId ||
            body.available !== true
          )
            throw new Error(
              english.current
                ? "Your server access could not be checked. Please try again shortly."
                : "Dein Serverzugriff konnte nicht geprüft werden. Versuche es gleich erneut.",
            );
          if (!active()) return;
          const authorized = new Map<string, CloudyGuild>();
          for (const guild of Array.isArray(body.guilds) ? body.guilds : [])
            if (safeGuild(guild)) authorized.set(guild.id, guild);
          // Actual authorized workspace links supplement names; explicit context denials remain denials.
          for (const guild of cloudyVisibleGuilds())
            if (!authorized.has(guild.id) && /^\d{17,20}$/.test(guild.id))
              authorized.set(guild.id, { ...guild, can_open: true });
          const currentId = window.location.pathname.match(
            /^\/dashboard\/guild\/(\d{17,20})(?:\/|$)/,
          )?.[1];
          if (currentId && !authorized.has(currentId))
            authorized.set(currentId, {
              id: currentId,
              name: currentId,
              can_open: true,
            });
          const available = [...authorized.values()];
          setGuilds(available);
          const matches = parsed.guild_query
            ? fuzzyCloudyMatches(parsed.guild_query, available, 25)
            : [];
          const exact = matches.filter((match) => match.exact);
          const chosen = parsed.guild_query
            ? exact.length === 1
              ? exact[0].item
              : undefined
            : available.find((guild) => guild.id === currentId);
          if (chosen) {
            await visit(parsed, chosen);
            return;
          }
          setMessage(
            english.current
              ? "Which server do you mean? Similar names are shown too — choose the exact server."
              : "Welchen Server meinst du? Ähnliche Namen werden auch angezeigt — wähle den genauen Server.",
          );
          setStage("servers");
        } catch (error) {
          if (mounted.current && generation.current === token) {
            setMessage(
              error instanceof Error && error.name !== "AbortError"
                ? error.message
                : english.current
                  ? "Loading took too long. Please try the request again."
                  : "Das Laden hat zu lange gedauert. Versuche die Anfrage erneut.",
            );
            setStage("error");
          }
        } finally {
          clearTimeout(timeout);
        }
      })();
    }, 0);
    return () => {
      clearTimeout(start);
      controller.abort();
      pending.current?.abort();
      mounted.current = false;
    };
  }, [intent, userId, visit]);

  useEffect(() => {
    const sync = () =>
      setGuiding(document.body.hasAttribute("data-cloudy-guiding"));
    const observer = new MutationObserver(sync);
    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ["data-cloudy-guiding"],
    });
    sync();
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    const element = panel.current;
    if (!element) return;
    let frame = 0;
    const place = () => {
      const view = cloudyViewport();
      const width = Math.min(compact ? 320 : 390, Math.max(1, view.width - 24));
      const reserve = view.height < 300 ? 12 : 82;
      const height = Math.max(
        50,
        Math.min(
          compact
            ? Math.min(
                350,
                Math.max(view.height < 300 ? 160 : 0, view.height * 0.55),
              )
            : 480,
          view.height - reserve - 12,
        ),
      );
      element.style.width = `${width}px`;
      element.style.left = `${view.right - width - 12}px`;
      element.style.top = `${Math.max(view.top + reserve, view.bottom - height - 12)}px`;
      element.style.height = `${height}px`;
      element.dataset.small = String(view.height < 400);
      if (!frame)
        frame = requestAnimationFrame(() => {
          frame = 0;
          if (!document.body.hasAttribute("data-cloudy-guiding"))
            callbacks.current.onRect(element.getBoundingClientRect());
        });
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(element);
    window.addEventListener("resize", place);
    window.visualViewport?.addEventListener("resize", place);
    window.visualViewport?.addEventListener("scroll", place);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("resize", place);
      window.visualViewport?.removeEventListener("resize", place);
      window.visualViewport?.removeEventListener("scroll", place);
    };
  }, [compact, guiding, stage]);

  // A question belongs in front of the keyboard as well.
  useEffect(() => {
    if (!ASKING.has(stage) || document.activeElement?.closest("[data-cloudy-task]")) return;
    panel.current?.focus({ preventScroll: true });
  }, [stage]);

  useEffect(() => {
    if (!proposal || stage !== "proposal") return;
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [proposal, stage]);

  const choose = async (choice: Choice) => {
    if (!selected || stage !== "question") return;
    const previous = currentIntent.current;
    let next: CloudyIntent | null = null;
    if (choice.kind === "member" && previous.moderation)
      next = normalizeCloudyIntent({
        ...previous,
        question: undefined,
        moderation: { ...previous.moderation, member_query: choice.id },
      });
    else if (choice.module && choice.field && previous.changes) {
      const target = previous.changes.find(
        (change) =>
          change.module === choice.module && change.field === choice.field,
      );
      const original = (choice as Choice & { query?: string }).query;
      if (
        target &&
        (!Array.isArray(target.value) ||
          target.value.length === 1 ||
          (original && target.value.includes(original)))
      ) {
        next = normalizeCloudyIntent({
          ...previous,
          question: undefined,
          changes: previous.changes.map((change) =>
            change !== target
              ? change
              : {
                  ...change,
                  value: Array.isArray(change.value)
                    ? change.value.map((value) =>
                        !original || value === original ? choice.id : value,
                      )
                    : choice.id,
                },
          ),
        });
      }
    }
    if (!next) {
      setMessage(
        en
          ? "Please name all intended roles again, using their IDs so none are replaced accidentally."
          : "Nenne bitte alle gewünschten Rollen erneut mit ihren IDs, damit keine versehentlich ersetzt wird.",
      );
      setChoices([]);
      return;
    }
    currentIntent.current = next;
    const { controller, active } = operation();
    await prepare(next, selected, controller, active);
  };

  runPage.current = async (steps) => {
    if (submitted.current) return;
    submitted.current = true;
    operation();
    const token = generation.current;
    setStage("executing");
    setMessage(en ? "I’m using this page…" : "Ich bediene diese Seite…");
    const outcome = await runCloudyPageSteps(steps, guide.touch, en);
    if (mounted.current && generation.current === token) callbacks.current.onOutcome(outcome);
  };
  /** One path for direct and confirmed changes: fly there, write, verify. */
  run.current = async (accepted, confirmed) => {
    if (submitted.current || Date.now() >= accepted.expiresAt) return;
    submitted.current = true;
    const { controller, active } = operation();
    const token = generation.current;
    setStage("executing");
    const first = accepted.steps[0];
    if (first && Object.keys(first.body).some((key) => key === "enabled" || key === "status")) {
      const element = await moduleSwitch(controller.signal);
      const reached = element && !controller.signal.aborted ? await callbacks.current.guide.touch([{ element: () => element }]) : null;
      if (!mounted.current || generation.current !== token) return;
      if (reached === "stopped" || controller.signal.aborted) {
        callbacks.current.onOutcome({ tone: "stopped", text: en ? "Stopped. I didn’t change anything." : "Gestoppt. Ich habe nichts geändert." });
        return;
      }
    }
    setMessage(
      en
        ? "I’m saving this and checking the result…"
        : "Ich speichere das und prüfe das Ergebnis…",
    );
    try {
      const executed = await executeCloudyActions(
        accepted,
        controller.signal,
        en ? "en" : "de",
        confirmed,
      );
      // An explicit stop still needs a visible outcome, particularly after an uncertain write.
      if (!mounted.current || generation.current !== token) return;
      const switched = accepted.steps.every((step) => Object.keys(step.body).every((key) => key === "enabled" || key === "status"));
      // A switch updates itself. Other values stay on screen until reloaded,
      // which the person decides, because the form may hold unsaved input.
      if (executed.status === "complete" && switched) {
        callbacks.current.onOutcome({ tone: "success", text: switchedText(accepted, en) });
        return;
      }
      if (executed.status === "complete") callbacks.current.onPose("success", 900);
      setResult(executed);
      setMessage(executed.message);
      setStage("result");
    } catch (error) {
      if (
        !mounted.current ||
        generation.current !== token ||
        (!active() && !controller.signal.aborted)
      )
        return;
      setDenied(error instanceof CloudyDenied && error.forbidden);
      setMessage(
        error instanceof Error
          ? error.message
          : en
            ? "The result couldn’t be confirmed. Check the dashboard before trying again."
            : "Das Ergebnis konnte nicht bestätigt werden. Prüfe das Dashboard, bevor du es erneut versuchst.",
      );
      setStage("error");
    }
  };

  const confirm = async () => {
    if (stage !== "proposal") return;
    if (pageSteps) await runPage.current(pageSteps);
    else if (proposal && now < proposal.expiresAt) await run.current(proposal, true);
  };

  const filtered = query.trim()
    ? fuzzyCloudyMatches(query, guilds, 25).map((match) => match.item)
    : guilds;
  const expired = Boolean(proposal && now >= proposal.expiresAt);
  const busy = ["loading", "navigating", "preparing", "executing"].includes(
    stage,
  );
  // Working needs no window. A small line with a stop button is enough.
  if (!ASKING.has(stage))
    return guiding ? null : (
      <div className="cloudy-guide-status" data-cloudy-task-status role="status">
        <Loader2 size={16} className="cloudy-spinner" aria-hidden="true" />
        <span>{message || (en ? "One moment…" : "Einen Moment…")}</span>
        <button
          type="button"
          onClick={() => (stage === "executing" ? pending.current?.abort() : close())}
          aria-label={en ? "Stop Cloudy" : "Cloudy stoppen"}
        >
          <X size={16} />
        </button>
      </div>
    );
  return (
    <div
      ref={panel}
      className="cloudy-task"
      data-cloudy-task
      data-cloudy-chat
      data-guiding={guiding}
      role="dialog"
      tabIndex={-1}
      aria-labelledby="cloudy-task-title"
      aria-busy={busy}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          if (stage !== "executing") close();
        }
      }}
    >
      <header className="cloudy-task-header">
        <h2 id="cloudy-task-title">
          <Cloud size={17} />
          {en ? "Cloudy helps" : "Cloudy hilft"}
        </h2>
        <button
          type="button"
          disabled={stage === "executing"}
          onClick={close}
          aria-label={en ? "Close request" : "Anfrage schließen"}
        >
          <X size={18} />
        </button>
      </header>
      <div className="cloudy-task-feed">
        {selected && (
          <div className="cloudy-task-server">
            <b>{selected.name}</b>
            <small>
              {en ? "Server ID" : "Server-ID"}: {selected.id}
            </small>
          </div>
        )}
        {busy ? (
          <p className="cloudy-task-status" role="status">
            <Loader2 size={16} className="cloudy-spinner" />
            {message || (en ? "One moment…" : "Einen Moment…")}
          </p>
        ) : message && stage !== "proposal" ? (
          <p role={stage === "error" ? "alert" : "status"}>{message}</p>
        ) : null}
        {stage === "servers" && (
          <>
            <label className="cloudy-task-search">
              <Search size={16} />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={en ? "Server name or ID" : "Servername oder ID"}
                aria-label={en ? "Find a server" : "Server suchen"}
                maxLength={200}
              />
            </label>
            <div className="cloudy-task-choices">
              {filtered.map((guild) => (
                <button
                  type="button"
                  key={guild.id}
                  onClick={() => void visit(currentIntent.current, guild)}
                >
                  <span>
                    <b>{guild.name}</b>
                    <small>
                      {guild.id}
                      {!guild.can_open
                        ? en
                          ? " · Workspace access required"
                          : " · Arbeitsbereich nicht freigegeben"
                        : ""}
                    </small>
                  </span>
                  <ArrowRight size={16} />
                </button>
              ))}
            </div>
            {!filtered.length && (
              <p>
                {en
                  ? "No matching server. Try part of its name, or check your access."
                  : "Kein passender Server. Versuche einen Teil des Namens oder prüfe deinen Zugriff."}
              </p>
            )}
          </>
        )}
        {stage === "question" && choices.length > 0 && (
          <div className="cloudy-task-choices">
            {choices.map((choice) => (
              <button
                type="button"
                key={`${choice.kind}:${choice.id}:${choice.field || ""}`}
                onClick={() => void choose(choice)}
              >
                <span>
                  <b>{choice.name}</b>
                  <small>{choice.id}</small>
                </span>
                <ArrowRight size={16} />
              </button>
            ))}
          </div>
        )}
        {stage === "error" && (
          <p className="cloudy-task-explanation" data-tone={denied ? "denied" : "failed"}>
            <ShieldCheck size={16} aria-hidden="true" />
            {denied
              ? en ? "Missing permission. Nothing was changed." : "Fehlende Berechtigung. Es wurde nichts geändert."
              : en ? "This request was not completed." : "Diese Anfrage wurde nicht ausgeführt."}
          </p>
        )}
        {stage === "proposal" && pageSteps && (
          <>
            <p className="cloudy-task-explanation">
              <ShieldCheck size={16} aria-hidden="true" />
              {en ? "I’ll do this on the open page once you confirm:" : "Das mache ich auf der geöffneten Seite, sobald du bestätigst:"}
            </p>
            <div className="cloudy-task-preview">
              {pageSteps.map((step, index) => (
                <article key={index}>
                  <b>{step.label}</b>
                  <p>{describeCloudyStep(step, en)}</p>
                </article>
              ))}
            </div>
          </>
        )}
        {stage === "proposal" && proposal && (
          <>
            <p className="cloudy-task-explanation">
              <ShieldCheck size={16} />
              {en
                ? "Check the target and changes. I’ll apply them only when you confirm."
                : "Prüfe das Ziel und die Änderungen. Ich führe sie erst nach deiner Bestätigung aus."}
            </p>
            <div className="cloudy-task-preview">
              {proposal.items.map((item, index) => (
                <article key={index}>
                  <b>{item.label}</b>
                  <div>
                    <span>{en ? "Before" : "Vorher"}</span>
                    <p>{item.before}</p>
                  </div>
                  <div>
                    <span>{en ? "After" : "Nachher"}</span>
                    <p>{item.after}</p>
                  </div>
                </article>
              ))}
            </div>
            <p className="cloudy-task-expiry" role="status">
              {expired
                ? en
                  ? "This proposal expired. Check a fresh proposal before confirming."
                  : "Dieser Vorschlag ist abgelaufen. Prüfe vor dem Bestätigen einen neuen Vorschlag."
                : en
                  ? `Valid for ${Math.max(0, Math.ceil((proposal.expiresAt - now) / 1000))} more seconds.`
                  : `Noch ${Math.max(0, Math.ceil((proposal.expiresAt - now) / 1000))} Sekunden gültig.`}
            </p>
          </>
        )}
        {stage === "result" && result && (
          <div className="cloudy-task-results">
            {result.steps.map((step, index) => (
              <article key={index} data-state={step.status}>
                <b>
                  {step.status === "complete" && <Check size={15} />}
                  {step.label}
                </b>
                <p>{step.message}</p>
              </article>
            ))}
          </div>
        )}
      </div>
      <footer className="cloudy-task-footer">
        {stage === "ready" && (
          <button type="button" className="cloudy-task-primary" onClick={() => proceed.current?.()}>
            <ArrowRight size={16} aria-hidden="true" />
            {en ? "Yes, lead the way" : "Ja, bring mich hin"}
          </button>
        )}
        {stage === "proposal" && pageSteps && (
          <button type="button" className="cloudy-task-primary" onClick={() => void confirm()}>
            <Check size={16} aria-hidden="true" />
            {en ? "Confirm and apply" : "Bestätigen und ausführen"}
          </button>
        )}
        {stage === "proposal" &&
          proposal &&
          (expired ? (
            <button
              type="button"
              className="cloudy-task-primary"
              onClick={() => {
                if (!selected || submitted.current) return;
                const { controller, active } = operation();
                void prepare(
                  currentIntent.current,
                  selected,
                  controller,
                  active,
                );
              }}
            >
              {en ? "Check a fresh proposal" : "Neuen Vorschlag prüfen"}
            </button>
          ) : (
            <button
              type="button"
              className="cloudy-task-primary"
              disabled={submitted.current}
              onClick={() => void confirm()}
            >
              <Check size={16} />
              {en ? "Confirm and apply" : "Bestätigen und ausführen"}
            </button>
          ))}
        <button
          type="button"
          onClick={() => {
            // Only reload when the person has asked for it on this button.
            if (stage === "result" && result?.status === "complete" && currentIntent.current.kind === "configure") window.location.reload();
            else if (stage === "result" && result?.status === "complete") callbacks.current.onOutcome({ tone: "success", text: result.message });
            else close();
          }}
        >
          {stage === "result" && result?.status === "complete"
            ? currentIntent.current.kind === "configure"
              ? en ? "Done · reload settings" : "Fertig · Werte neu laden"
              : en ? "Done" : "Fertig"
            : stage === "proposal" || stage === "ready"
              ? en ? "Cancel" : "Abbrechen"
              : en ? "Back to chat" : "Zurück zum Chat"}
        </button>
      </footer>
    </div>
  );
}
