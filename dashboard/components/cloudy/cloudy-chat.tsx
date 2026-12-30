"use client";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Check,
  CircleAlert,
  Copy,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { usePathname } from "next/navigation";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { useCloudy } from "./cloudy-provider";
import { cloudyViewport } from "@/lib/cloudy";
import { WEBSITE_REDUCED_MOTION_QUERY } from "@/lib/website-motion";
import {
  CLOUDY_KNOWLEDGE,
  cloudyDestinations,
  cloudyPageContext,
  helpForPage,
} from "@/lib/cloudy-help";
import { CloudyFace, type CloudyAction } from "./cloudy-face";
import { useSheetDrag } from "./use-sheet-drag";
import { cloudyRichText } from "./cloudy-rich-text";

import { normalizeCloudyIntent, type CloudyIntent } from "@/lib/cloudy-intent";
import { scanCloudyControls } from "@/lib/cloudy-controls";
import { previousCloudyVisit } from "@/lib/cloudy-session";
import type { CloudyOutcome } from "./cloudy-task";

/** Version of the action format this website understands. */
const AGENT_VERSION = 2;

type Message = {
  id: number | string;
  role: "user" | "assistant";
  text: string;
  links: string[];
  sources: string[];
  mode?: string;
  navigation?: string;
  intent?: CloudyIntent;
};
type Reply = Omit<Message, "id" | "role"> & { expression?: CloudyAction };
type Failed = { message: string; request_id: string };
/** "Öffne Giveaways" is a request for the dashboard, not a question about news. */
const REQUEST=/^(?:(?:hey|hi|bitte|please|cloudy|mal|kannst du|can you|ich (?:will|möchte)|i want to)[\s,]+)*(?:öffne|offne|open|geh|go|bring|take|führ|navigier|spring|wechs|switch|zeig|show|aktivier|deaktivier|activate|deactivate|enable|disable|schalt|mach|turn|stell|setz|set |klick|click|such|search|zurück|back)|\s(?:an|aus|on|off|aktivieren|deaktivieren|öffnen)[.!\s]*$/i;
const RECENT=/\b(?:neu\w*|letzt\w*|aktuell\w*|latest|recent|news|ankündigung\w*|announcements?)\b/i;
function publicTopic(text:string){
 const q=text.toLowerCase();
 if(REQUEST.test(text)&&!RECENT.test(text))return "";
 // Keep dashboard help in the personal chat, including page context and history.
 if (/\b(dashboard|cloudy|claudie|connector|mcp)\b|eigene nachrichten|custom messages|server[ -]?stats/.test(q)) return "";
 if(/(cloudtix|support.?server|offiziell)/.test(q)&&/(developer|entwickler|team|staff|wer arbeitet)/.test(q)||/wer (ist|sind).*(entwickler|im team)|who (is|are).*(developer|on the team)/.test(q))return "team";
 if(/(bot|cloudtix|discord).*(down|status|störung|online|offline|ausfall|erreichbar|wartung)|(?:status|störung|ausfall).*(bot|cloudtix)/.test(q))return "incident";
 if(/chann?e?l?[- ]?logs?|change[- ]?logs?|patch.?notes|letzte.{0,12}änderung/.test(q))return "changes";
 if(/give.?away|gewinnspiel|zu gewinnen/.test(q)&&!/(erstell|starte|einricht|create|start |setup|configur)/.test(q))return "giveaway";
 if(/(cloudtix|support.?server|neue|letzte|latest).*(news|neuigkeiten|ankündigung|announcement|update)|was gibt.s neues|was gibt es neues/.test(q))return "news";
 return "";
}
export function CloudyChat({
  outcome,
  onClose,
  onThinking,
  onExpression,
  onRect,
  onNavigate,
  onIntent,
}: {
  /** How the last request ended, as confirmed by the page. */
  outcome: CloudyOutcome | null;
  onClose: () => void;
  onThinking: (thinking: boolean) => void;
  onExpression: (action: CloudyAction) => void;
  onRect: (rect: DOMRect) => void;
  onNavigate: (destination: string) => void;
  onIntent: (intent: CloudyIntent) => void;
}) {
  const { userId, compact, accessories, automation } = useCloudy();
  const pathname = usePathname();
  const { language } = useLanguage();
  const en = language === "en",
    index = en ? 1 : 0;
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(Boolean(userId));
  const [error, setError] = useState<string | null>(null);
  const [failed, setFailed] = useState<Failed | null>(null);
  const [voice, setVoice] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [canSpeak, setCanSpeak] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [copied, setCopied] = useState<Message["id"] | null>(null);
  const [away, setAway] = useState(false);
  const [note, setNote] = useState(outcome);
  /** Only the newest answer is written out; history appears at once. */
  const [writing, setWriting] = useState<Message["id"] | null>(null);
  const stopped = useRef(false);
  const panel = useRef<HTMLDivElement>(null),
    feed = useRef<HTMLDivElement>(null),
    field = useRef<HTMLTextAreaElement>(null);
  const pending = useRef<AbortController | null>(null);
  const generation = useRef(0);
  const mounted = useRef(true);
  const busyRef = useRef(false);
  const voiceRef = useRef(false);
  const speechGeneration = useRef(0);
  const english = useRef(en);
  english.current = en;
  voiceRef.current = voice;
  const endpoint = `/api/bot/bot/account/${userId}/companion/chat`;
  const destinations = cloudyDestinations(pathname);
  const stopVoice = useCallback(() => {
    speechGeneration.current++;
    if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
    setSpeaking(false);
  }, []);
  const readAloud = useCallback(
    (text: string) => {
      if (!voiceRef.current || typeof speechSynthesis === "undefined") return;
      const spoken = ++speechGeneration.current;
      speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = en ? "en-GB" : "de-DE";
      utterance.voice =
        speechSynthesis
          .getVoices()
          .find((item) =>
            item.lang.toLowerCase().startsWith(en ? "en" : "de"),
          ) || null;
      utterance.onend = utterance.onerror = () => {
        if (mounted.current && speechGeneration.current === spoken)
          setSpeaking(false);
      };
      setSpeaking(true);
      try {
        speechSynthesis.speak(utterance);
      } catch {
        setSpeaking(false);
      }
    },
    [en],
  );
  useEffect(() => {
    mounted.current = true;
    setCanSpeak(
      "speechSynthesis" in window && "SpeechSynthesisUtterance" in window,
    );
    const previous = document.activeElement as HTMLElement | null;
    // On phones the keyboard would cover the suggestions before they are read.
    const timer = setTimeout(
      () =>
        (matchMedia("(pointer: coarse)").matches ? panel : field).current?.focus({
          preventScroll: true,
        }),
      100,
    );
    return () => {
      mounted.current = false;
      pending.current?.abort();
      clearTimeout(timer);
      if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
      if (
        previous?.isConnected &&
        !document.body.hasAttribute("data-cloudy-guiding")
      )
        previous.focus({ preventScroll: true });
    };
  }, []);
  const loadHistory = useCallback(
    async (signal: AbortSignal) => {
      if (!userId) return;
      setLoading(true);
      setError(null);
      const controller = new AbortController();
      const cancel = () => controller.abort();
      signal.addEventListener("abort", cancel, { once: true });
      const timer = setTimeout(cancel, 15000);
      try {
        const response = await fetch(endpoint, {
          signal: controller.signal,
          credentials: "same-origin",
          cache: "no-store",
        });
        if (!response.ok) throw new Error();
        const body = await response.json();
        if (!signal.aborted && mounted.current)
          setMessages(Array.isArray(body.messages) ? body.messages : []);
      } catch {
        if (!signal.aborted && mounted.current)
          setError(
            english.current
              ? "Your conversation could not be loaded. Try again."
              : "Dein Gespräch konnte nicht geladen werden. Versuche es erneut.",
          );
      } finally {
        clearTimeout(timer);
        signal.removeEventListener("abort", cancel);
        if (!signal.aborted && mounted.current) setLoading(false);
      }
    },
    [userId, endpoint],
  );
  useEffect(() => {
    const controller = new AbortController();
    void loadHistory(controller.signal);
    return () => controller.abort();
  }, [loadHistory]);
  useLayoutEffect(() => {
    if (!panel.current) return;
    const element = panel.current;
    let frame = 0;
    const place = () => {
      const view = cloudyViewport();
      const small = view.height < 460;
      // Leave a seat for Cloudy above the panel whenever the height allows it.
      const reserve = small ? 8 : compact ? 96 : 116;
      const width = compact
        ? Math.min(560, view.width - 16)
        : Math.min(400, Math.max(1, view.width - 24));
      const available = Math.max(50, view.height - reserve - 8);
      const height =
        compact && !expanded && !small
          ? Math.min(available, Math.max(380, view.height * 0.62))
          : Math.min(available, compact ? available : 640);
      const left = compact
        ? view.left + (view.width - width) / 2
        : view.right - width - 16;
      const top = view.bottom - height - (compact ? 8 : 16);
      element.style.width = `${width}px`;
      element.style.height = `${height}px`;
      element.style.left = `${left}px`;
      element.style.top = `${top}px`;
      element.dataset.small = String(small);
      if (!frame)
        frame = requestAnimationFrame(() => {
          frame = 0;
          // The layout box, not the animated one, decides where Cloudy sits.
          onRect(new DOMRect(left, top, width, height));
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
  }, [onRect, compact, expanded]);
  // Stop, retry and delete buttons disappear once used. Keep the keyboard here.
  useEffect(() => {
    if (document.activeElement && document.activeElement !== document.body) return;
    (matchMedia("(pointer: coarse)").matches ? panel : field).current?.focus({
      preventScroll: true,
    });
  }, [busy, confirming, error, messages.length]);
  const toEnd = useCallback((smooth = false) => {
    feed.current?.scrollTo({
      top: feed.current.scrollHeight,
      behavior: smooth ? "smooth" : "auto",
    });
  }, []);
  useEffect(() => toEnd(), [messages, busy, loading, note, toEnd]);
  useEffect(() => {
    const element = field.current;
    if (!element) return;
    element.style.height = "auto";
    element.style.height = `${Math.min(132, element.scrollHeight + 2)}px`;
  }, [input]);
  useEffect(() => {
    if (copied === null) return;
    const timer = setTimeout(() => setCopied(null), 1800);
    return () => clearTimeout(timer);
  }, [copied]);
  useEffect(() => {
    stopVoice();
  }, [pathname, en, stopVoice]);
  useEffect(() => {
    const hidden = () => {
      if (document.hidden) stopVoice();
    };
    document.addEventListener("visibilitychange", hidden);
    return () => document.removeEventListener("visibilitychange", hidden);
  }, [stopVoice]);

  const send = async (retry?: Failed, prompt?: string) => {
    const text = (retry?.message || prompt || input).trim();
    if (!userId || !text || busyRef.current || loading || text.length > 2000)
      return;
    const request_id = retry?.request_id || crypto.randomUUID();
    const token = ++generation.current;
    const controller = new AbortController();
    pending.current?.abort();
    pending.current = controller;
    const timer = setTimeout(() => controller.abort(), 55000);
    busyRef.current = true;
    setBusy(true);
    setError(null);
    setFailed(null);
    if (!prompt) setInput("");
    setNote(null);
    setWriting(null);
    setConfirming(false);
    stopped.current = false;
    onThinking(true);
    stopVoice();
    if (!retry)
      setMessages((current) =>
        [
          ...current,
          {
            id: request_id,
            role: "user" as const,
            text,
            links: [],
            sources: [],
          },
        ].slice(-60),
      );
    try {
      const topic=publicTopic(text);
      const response = topic?await fetch("/api/cloudy/support?topic="+topic+"&lang="+(en?"en":"de"),{signal:controller.signal,cache:"no-store"}):await fetch(endpoint, {
        method: "POST",
        signal: controller.signal,
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          request_id,
          language: en ? "en" : "de",
          page: pathname,
          area: helpForPage(cloudyPageContext(pathname)).id,
          destinations: cloudyDestinations(pathname).map((item) => item.id),
          agent: AGENT_VERSION,
          mode: automation.mode,
          // Labels and roles, never entered values. Nothing at all in chat-only mode.
          context: automation.mode === "chat" ? {} : {
            controls: scanCloudyControls(),
            can_go_back: Boolean(previousCloudyVisit()),
          },
        }),
      });
      if (!response.ok)
        throw new Error(
          response.status === 429
            ? "limit"
            : response.status === 401 || response.status === 403
              ? "access"
              : "unavailable",
        );
      const reply: Reply = await response.json();
      if (!mounted.current || generation.current !== token) return;
      setMessages((current) =>
        [
          ...current,
          { ...reply, id: `${request_id}-answer`, role: "assistant" as const },
        ].slice(-60),
      );
      setWriting(`${request_id}-answer`);
      onExpression(reply.expression || "idle");
      const acts = automation.mode !== "chat";
      const intent = topic || !acts ? null : normalizeCloudyIntent(reply.intent);
      if (intent && !intent.question) {
        field.current?.blur();
        stopVoice();
        onIntent(intent);
      } else if (
        acts &&
        reply.navigation &&
        cloudyDestinations(pathname).some(
          (item) => item.id === reply.navigation && item.id !== "support",
        )
      ) {
        field.current?.blur();
        stopVoice();
        onNavigate(reply.navigation);
      } else readAloud(reply.text);
    } catch (reason) {
      if (!mounted.current || generation.current !== token) return;
      const code = reason instanceof Error ? reason.message : "unavailable";
      setError(
        stopped.current
          ? en
            ? "Stopped. You can ask again whenever you like."
            : "Gestoppt. Du kannst die Frage jederzeit erneut stellen."
          : code === "limit"
          ? en
            ? "Cloudy needs a short break. Try again later."
            : "Cloudy braucht eine kurze Pause. Versuche es später erneut."
          : code === "access"
            ? en
              ? "Please sign in again or check your access to this area."
              : "Melde dich bitte erneut an oder prüfe deinen Zugriff auf diesen Bereich."
            : en
              ? "Cloudy could not answer. You can retry your message."
              : "Cloudy konnte nicht antworten. Du kannst deine Nachricht erneut versuchen.",
      );
      setFailed({ message: text, request_id });
    } finally {
      clearTimeout(timer);
      if (mounted.current && generation.current === token) {
        busyRef.current = false;
        setBusy(false);
        onThinking(false);
      }
    }
  };
  const erase = async () => {
    if (!userId || busyRef.current) return;
    generation.current++;
    pending.current?.abort();
    stopVoice();
    setBusy(true);
    busyRef.current = true;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      pending.current = controller;
      const response = await fetch(endpoint, {
        method: "DELETE",
        credentials: "same-origin",
        signal: controller.signal,
      });
      if (!response.ok) throw new Error();
      if (mounted.current) {
        setMessages([]);
        setConfirming(false);
        setFailed(null);
        setError(null);
      }
    } catch {
      if (mounted.current)
        setError(
          en
            ? "The conversation could not be deleted. Try again."
            : "Das Gespräch konnte nicht gelöscht werden. Versuche es erneut.",
        );
    } finally {
      clearTimeout(timer);
      if (mounted.current) {
        setBusy(false);
        busyRef.current = false;
      }
    }
  };
  const copy = async (message: Message) => {
    try {
      await navigator.clipboard.writeText(message.text);
      if (mounted.current) setCopied(message.id);
    } catch {
      setError(
        en
          ? "The answer could not be copied. Select the text instead."
          : "Die Antwort konnte nicht kopiert werden. Markiere stattdessen den Text.",
      );
    }
  };
  const drag = useSheetDrag({
    panel,
    onDown: () => (expanded ? setExpanded(false) : onClose()),
    onUp: () => setExpanded(true),
    onTap: () => setExpanded((value) => !value),
  });
  const area = helpForPage(cloudyPageContext(pathname));
  const suggestions = [
    area.id !== "other"
      ? en
        ? `What can I do in ${area.title[1]}?`
        : `Was kann ich bei ${area.title[0]} machen?`
      : en
        ? "What can CloudTIX do?"
        : "Was kann CloudTIX?",
    en ? "I want a ticket system." : "Ich möchte ein Ticket-System.",
    en ? "Take me to Anti-Nuke." : "Bring mich zu Anti-Nuke.",
    en ? "Is the bot online?" : "Ist der Bot online?",
  ];
  const locked = !userId || loading;
  return (
    <div
      ref={panel}
      className="cloudy-chat"
      data-cloudy-chat
      data-expanded={expanded}
      role="dialog"
      tabIndex={-1}
      aria-labelledby="cloudy-chat-title"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          if (confirming) setConfirming(false);
          else onClose();
        }
      }}
    >
      {compact && (
        <button
          type="button"
          className="cloudy-grabber"
          aria-expanded={expanded}
          aria-label={
            expanded
              ? en ? "Make chat smaller" : "Chat verkleinern"
              : en ? "Make chat larger" : "Chat vergrößern"
          }
          {...drag}
        />
      )}
      <header className="cloudy-chat-header">
        <span className="cloudy-chat-avatar" data-thinking={busy} aria-hidden="true">
          <CloudyFace still happy={!busy} action={busy ? "curious" : "idle"} accessories={accessories} />
        </span>
        <div>
          <h2 id="cloudy-chat-title">{en ? "Talk to Cloudy" : "Mit Cloudy reden"}</h2>
          <span>
            {busy
              ? en ? "Thinking…" : "Denkt nach…"
              : en ? "AI · can make mistakes" : "KI · kann Fehler machen"}
          </span>
        </div>
        {canSpeak && (
          <button
            type="button"
            className="cloudy-icon-button"
            aria-pressed={voice}
            aria-label={en ? "Read answers aloud" : "Antworten vorlesen"}
            title={en ? "Read answers aloud" : "Antworten vorlesen"}
            onClick={() => {
              setVoice(!voice);
              if (voice) stopVoice();
            }}
          >
            {voice ? <Volume2 size={18} /> : <VolumeX size={18} />}
          </button>
        )}
        {messages.length > 0 && (
          <button
            type="button"
            className="cloudy-icon-button"
            disabled={!userId || busy || loading}
            aria-label={en ? "Delete conversation" : "Verlauf löschen"}
            title={en ? "Delete conversation" : "Verlauf löschen"}
            onClick={() => setConfirming(true)}
          >
            <Trash2 size={17} />
          </button>
        )}
        <button
          type="button"
          className="cloudy-icon-button"
          onClick={onClose}
          aria-label={en ? "Close chat" : "Chat schließen"}
        >
          <X size={19} />
        </button>
      </header>
      {confirming && (
        <div className="cloudy-chat-confirm" role="alertdialog" aria-labelledby="cloudy-chat-confirm">
          <p id="cloudy-chat-confirm">
            {en
              ? "Delete the whole conversation? This cannot be undone."
              : "Den ganzen Verlauf löschen? Das lässt sich nicht rückgängig machen."}
          </p>
          <div>
            <button type="button" autoFocus className="cloudy-button" onClick={() => setConfirming(false)}>
              {en ? "Cancel" : "Abbrechen"}
            </button>
            <button type="button" className="cloudy-button is-danger" disabled={busy} onClick={() => void erase()}>
              {en ? "Delete" : "Löschen"}
            </button>
          </div>
        </div>
      )}
      <div className="cloudy-chat-body">
        <div
          ref={feed}
          className="cloudy-chat-feed"
          role="log"
          tabIndex={0}
          aria-label={en ? "Conversation" : "Gesprächsverlauf"}
          aria-live="polite"
          aria-relevant="additions text"
          onScroll={(event) => {
            const element = event.currentTarget;
            setAway(element.scrollHeight - element.scrollTop - element.clientHeight > 90);
          }}
        >
          {loading && userId ? (
            <div className="cloudy-chat-skeleton" role="status">
              <span className="sr-only">
                {en ? "Loading your conversation…" : "Dein Gespräch wird geladen…"}
              </span>
              <i /><i /><i />
            </div>
          ) : !messages.length ? (
            <div className="cloudy-chat-welcome">
              <span aria-hidden="true">
                <CloudyFace still happy action="waving" accessories={accessories} />
              </span>
              <h3>{en ? "Hi, I'm Cloudy!" : "Hey, ich bin Cloudy!"}</h3>
              <p>
                {!userId
                  ? en
                    ? "Sign in with Discord to start your personal conversation. Page help also works without signing in."
                    : "Melde dich mit Discord an, um dein persönliches Gespräch zu starten. Die Seitenhilfe geht auch ohne Anmeldung."
                  : en
                    ? automation.mode === "chat"
                      ? "I answer your questions. In chat-only mode I don’t open or change anything."
                      : automation.mode === "ask"
                        ? "I answer questions, take you to the right page and handle settings. I ask before every step."
                        : "I answer questions, take you to the right page and handle settings. For sensitive changes I ask first."
                    : automation.mode === "chat"
                      ? "Ich beantworte deine Fragen. Im Modus „Nur Chat“ öffne und ändere ich nichts."
                      : automation.mode === "ask"
                        ? "Ich beantworte Fragen, bringe dich zur richtigen Seite und erledige Einstellungen. Vor jedem Schritt frage ich dich."
                        : "Ich beantworte Fragen, bringe dich zur richtigen Seite und erledige Einstellungen. Bei heiklen Änderungen frage ich vorher."}
              </p>
              {!userId && (
                <Link className="cloudy-button is-primary" href="/konto" onClick={onClose}>
                  {en ? "Sign in" : "Anmelden"}
                </Link>
              )}
            </div>
          ) : null}
          {messages.map((message, position) => {
            const mine = message.role === "user";
            const links = (message.links || [])
              .map((id) => destinations.find((item) => item.id === id))
              .filter((item) => item !== undefined);
            const sources = (message.sources || [])
              .map((id) => CLOUDY_KNOWLEDGE.find((item) => item.id === id)?.title[index])
              .filter(Boolean);
            return (
              <article
                className={`cloudy-chat-message is-${message.role}`}
                data-grouped={messages[position - 1]?.role === message.role}
                key={message.id}
              >
                <span className="sr-only">{mine ? (en ? "You:" : "Du:") : "Cloudy:"}</span>
                <div className="cloudy-chat-bubble">
                  {mine ? (
                    <p>{message.text}</p>
                  ) : (
                    <CloudyReply
                      text={message.text}
                      animate={writing === message.id}
                      onProgress={() => {
                        if (!away) toEnd();
                      }}
                      onDone={() => setWriting(null)}
                    />
                  )}
                </div>
                {links.length > 0 && (
                  <div className="cloudy-chat-links">
                    {links.map((destination) => (
                      <Link
                        key={destination.id}
                        href={destination.href}
                        onClick={(event) => {
                          if (destination.id !== "support") {
                            event.preventDefault();
                            field.current?.blur();
                            stopVoice();
                            onNavigate(destination.id);
                          } else onClose();
                        }}
                        {...(destination.id === "support"
                          ? { target: "_blank", rel: "noopener noreferrer" }
                          : {})}
                      >
                        {destination.title[index]}
                        <ArrowUpRight size={15} aria-hidden="true" />
                      </Link>
                    ))}
                  </div>
                )}
                {!mine && (
                  <div className="cloudy-chat-meta">
                    <button
                      type="button"
                      onClick={() => void copy(message)}
                      aria-label={en ? "Copy answer" : "Antwort kopieren"}
                    >
                      {copied === message.id ? <Check size={15} /> : <Copy size={15} />}
                      <span aria-live="polite">
                        {copied === message.id ? (en ? "Copied" : "Kopiert") : ""}
                      </span>
                    </button>
                    {voice && canSpeak && (
                      <button
                        type="button"
                        onClick={() => readAloud(message.text)}
                        aria-label={en ? "Read this answer" : "Diese Antwort vorlesen"}
                      >
                        <Volume2 size={15} />
                      </button>
                    )}
                    {message.mode === "guide" && (
                      <small>
                        {en
                          ? "From the guides · AI is currently unavailable"
                          : "Aus den Anleitungen · KI derzeit nicht verfügbar"}
                      </small>
                    )}
                    {sources.length > 0 && (
                      <small>
                        {en ? "Sources: " : "Quellen: "}
                        {sources.join(", ")}
                      </small>
                    )}
                  </div>
                )}
              </article>
            );
          })}
          {note && !loading && (
            <p className="cloudy-chat-outcome" data-tone={note.tone} role="status">
              {note.tone === "success" ? <Check size={15} aria-hidden="true" /> : <CircleAlert size={15} aria-hidden="true" />}
              {note.text}
            </p>
          )}
          {busy && (
            <div className="cloudy-chat-typing" role="status">
              <span className="sr-only">{en ? "Cloudy is thinking…" : "Cloudy denkt nach…"}</span>
              <i /><i /><i />
            </div>
          )}
        </div>
        {away && (
          <button
            type="button"
            className="cloudy-icon-button cloudy-chat-latest"
            onClick={() => toEnd(true)}
            aria-label={en ? "Jump to the latest message" : "Zur neuesten Nachricht"}
          >
            <ArrowDown size={18} />
          </button>
        )}
      </div>
      {error && (
        <div className="cloudy-chat-error" role="alert">
          <p>{error}</p>
          <button
            type="button"
            className="cloudy-button"
            disabled={busy}
            onClick={() => {
              if (failed) return void send(failed);
              const controller = new AbortController();
              pending.current = controller;
              void loadHistory(controller.signal);
            }}
          >
            {failed
              ? en ? "Try again" : "Erneut versuchen"
              : en ? "Reload" : "Neu laden"}
          </button>
        </div>
      )}
      {userId && !messages.length && !loading && !busy && (
        <div
          className="cloudy-chat-suggestions"
          role="group"
          aria-label={en ? "Suggestions" : "Vorschläge"}
        >
          {suggestions.map((text) => (
            <button type="button" key={text} onClick={() => void send(undefined, text)}>
              {text}
            </button>
          ))}
        </div>
      )}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
      >
        <div className="cloudy-chat-field">
          <textarea
            ref={field}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder={en ? "Ask Cloudy…" : "Frag Cloudy…"}
            aria-label={en ? "Message Cloudy" : "Nachricht an Cloudy"}
            maxLength={2000}
            rows={1}
            enterKeyHint="send"
            disabled={locked}
            onKeyDown={(event) => {
              if (
                event.key === "Enter" &&
                !event.shiftKey &&
                !event.nativeEvent.isComposing
              ) {
                event.preventDefault();
                void send();
              }
            }}
          />
          {busy || speaking ? (
            <button
              type="button"
              className="cloudy-chat-send"
              onClick={() => {
                if (speaking) stopVoice();
                if (!busy) return;
                stopped.current = true;
                pending.current?.abort();
              }}
              aria-label={
                busy
                  ? en ? "Stop answering" : "Antwort stoppen"
                  : en ? "Stop reading" : "Vorlesen stoppen"
              }
            >
              <Square size={13} fill="currentColor" />
            </button>
          ) : (
            <button
              type="submit"
              className="cloudy-chat-send"
              disabled={locked || !input.trim()}
              aria-label={en ? "Send message" : "Nachricht senden"}
            >
              <ArrowUp size={19} strokeWidth={2.4} />
            </button>
          )}
        </div>
        {input.length > 1700 && (
          <small role="status">{input.length} / 2000</small>
        )}
      </form>
    </div>
  );
}

/** Writes a new answer out. Screen readers get the finished text once. */
function CloudyReply({
  text,
  animate,
  onProgress,
  onDone,
}: {
  text: string;
  animate: boolean;
  onProgress: () => void;
  onDone: () => void;
}) {
  const [shown, setShown] = useState(animate ? 0 : text.length);
  const callbacks = useRef({ onProgress, onDone });
  callbacks.current = { onProgress, onDone };
  useEffect(() => {
    if (!animate || matchMedia(WEBSITE_REDUCED_MOTION_QUERY).matches) {
      setShown(text.length);
      return;
    }
    let frame = 0;
    const started = performance.now();
    // Long answers write faster, so nobody waits longer than two seconds.
    const duration = Math.min(2000, text.length * 9);
    const tick = (time: number) => {
      const next = Math.min(text.length, Math.ceil(((time - started) / duration) * text.length));
      setShown(Math.max(0, next));
      callbacks.current.onProgress();
      if (next < text.length) frame = requestAnimationFrame(tick);
      else callbacks.current.onDone();
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [animate, text]);
  if (shown >= text.length) return <>{cloudyRichText(text)}</>;
  return (
    <>
      <span className="sr-only">{text}</span>
      <div aria-hidden="true" data-writing>
        {cloudyRichText(text.slice(0, shown))}
      </div>
    </>
  );
}
