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
import { CLOUDY_KNOWLEDGE, cloudyVisibleGuilds } from "@/lib/cloudy-help";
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
  | "navigating"
  | "preparing"
  | "proposal"
  | "question"
  | "executing"
  | "result"
  | "error";
type Choice = CloudyActionClarification["choices"][number];
type Props = {
  intent: CloudyIntent;
  onClose: () => void;
  onNavigate: (id: string, guild?: CloudyGuild) => Promise<boolean>;
  onRect: (rect: DOMRect) => void;
  onComplete: () => void;
};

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

/** Fresh intents are presented here; old conversation messages never start work. */
export function CloudyTask({
  intent,
  onClose,
  onNavigate,
  onRect,
  onComplete,
}: Props) {
  const { userId, compact } = useCloudy();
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
  const callbacks = useRef({ onNavigate, onRect, onComplete, onClose });
  callbacks.current = { onNavigate, onRect, onComplete, onClose };
  english.current = en;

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
        setProposal(prepared);
        setNow(Date.now());
        setChoices([]);
        setStage("proposal");
      } catch (error) {
        if (!active()) return;
        setProposal(null);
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
    async (next: CloudyIntent, guild?: CloudyGuild) => {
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
      setStage("navigating");
      setMessage(
        english.current
          ? "Follow me — I’m opening the right controls."
          : "Komm mit — ich öffne die passenden Bedienelemente.",
      );
      try {
        const arrived = await callbacks.current.onNavigate(destination, guild);
        if (!active()) return;
        if (!arrived) {
          setMessage(
            english.current
              ? "The navigation was interrupted or the control is unavailable. No settings were changed."
              : "Die Navigation wurde unterbrochen oder das Bedienelement ist nicht verfügbar. Es wurde keine Einstellung geändert.",
          );
          setStage("error");
          return;
        }
        if (next.kind === "navigate" || next.kind === "search") {
          callbacks.current.onComplete();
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
  }, [compact, guiding]);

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

  const confirm = async () => {
    if (
      !proposal ||
      stage !== "proposal" ||
      submitted.current ||
      now >= proposal.expiresAt
    )
      return;
    submitted.current = true;
    const { controller, active } = operation();
    const token = generation.current;
    setStage("executing");
    setMessage(
      en
        ? "I’m applying your confirmed request. Each action is sent once."
        : "Ich führe deine bestätigte Anfrage aus. Jede Aktion wird einmal gesendet.",
    );
    try {
      const executed = await executeCloudyActions(
        proposal,
        controller.signal,
        en ? "en" : "de",
      );
      // An explicit stop still needs a visible outcome, particularly after an uncertain write.
      if (!mounted.current || generation.current !== token) return;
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

  const filtered = query.trim()
    ? fuzzyCloudyMatches(query, guilds, 25).map((match) => match.item)
    : guilds;
  const expired = Boolean(proposal && now >= proposal.expiresAt);
  const busy = ["loading", "navigating", "preparing", "executing"].includes(
    stage,
  );
  return (
    <div
      ref={panel}
      className="cloudy-task"
      data-cloudy-task
      data-cloudy-chat
      data-guiding={guiding}
      role="dialog"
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
        {stage === "executing" ? (
          <button type="button" onClick={() => pending.current?.abort()}>
            {en ? "Stop remaining actions" : "Weitere Aktionen stoppen"}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              if (stage === "result" && result?.status === "complete")
                callbacks.current.onComplete();
              else close();
            }}
          >
            {stage === "result" && result?.status === "complete"
              ? currentIntent.current.kind === "configure"
                ? en
                  ? "Done · reload settings"
                  : "Fertig · Werte neu laden"
                : en
                  ? "Done"
                  : "Fertig"
              : en
                ? "Back to chat"
                : "Zurück zum Chat"}
          </button>
        )}
      </footer>
    </div>
  );
}
