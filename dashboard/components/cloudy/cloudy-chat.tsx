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
  Loader2,
  MessageCircle,
  Send,
  Square,
  Trash2,
  Volume2,
  X,
} from "lucide-react";
import { usePathname } from "next/navigation";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { useCloudy } from "./cloudy-provider";
import { cloudyViewport } from "@/lib/cloudy";
import {
  CLOUDY_KNOWLEDGE,
  cloudyDestinations,
  cloudyPageContext,
  helpForPage,
} from "@/lib/cloudy-help";
import type { CloudyAction } from "./cloudy-face";

import { normalizeCloudyIntent, type CloudyIntent } from "@/lib/cloudy-intent";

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
function publicTopic(text:string){
 const q=text.toLowerCase();
 if(/(cloudtix|support.?server|offiziell)/.test(q)&&/(developer|entwickler|team|staff|wer arbeitet)/.test(q)||/wer (ist|sind).*(entwickler|im team)|who (is|are).*(developer|on the team)/.test(q))return "team";
 if(/(bot|cloudtix|discord).*(down|status|störung|online|offline|ausfall|erreichbar|wartung)|(?:status|störung|ausfall).*(bot|cloudtix)/.test(q))return "incident";
 if(/chann?e?l?[- ]?logs?|change[- ]?logs?|patch.?notes|letzte.{0,12}änderung/.test(q))return "changes";
 if(/give.?away|gewinnspiel|zu gewinnen/.test(q)&&!/(erstell|starte|einricht|create|start |setup|configur)/.test(q))return "giveaway";
 if(/(cloudtix|support.?server|neue|letzte|latest).*(news|neuigkeiten|ankündigung|announcement|update)|was gibt.s neues|was gibt es neues/.test(q))return "news";
 return "";
}
export function CloudyChat({
  onClose,
  onThinking,
  onExpression,
  onRect,
  onNavigate,
  onIntent,
}: {
  onClose: () => void;
  onThinking: (thinking: boolean) => void;
  onExpression: (action: CloudyAction) => void;
  onRect: (rect: DOMRect) => void;
  onNavigate: (destination: string) => void;
  onIntent: (intent: CloudyIntent) => void;
}) {
  const { userId, compact } = useCloudy();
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
    const timer = setTimeout(
      () => field.current?.focus({ preventScroll: true }),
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
      const width = Math.min(compact ? 320 : 370, Math.max(1, view.width - 24));
      const reserve = view.height < 300 ? 12 : 82;
      element.style.width = `${width}px`;
      element.style.left = `${view.right - width - 12}px`;
      const height = Math.max(
        50,
        Math.min(
          compact ? Math.min(350, view.height * 0.55) : 470,
          view.height - reserve - 12,
        ),
      );
      element.style.top = `${Math.max(view.top + reserve, view.bottom - height - 12)}px`;
      element.style.height = `${height}px`;
      element.dataset.small = String(view.height < 400);
      element.dataset.tiny = String(height < 190);
      if (!frame)
        frame = requestAnimationFrame(() => {
          frame = 0;
          onRect(element.getBoundingClientRect());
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
  }, [onRect, compact]);
  useEffect(() => {
    feed.current?.scrollTo({
      top: feed.current.scrollHeight,
      behavior: "auto",
    });
  }, [messages, busy]);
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

  const send = async (retry?: Failed) => {
    const text = (retry?.message || input).trim();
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
    setInput("");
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
      onExpression(reply.expression || "idle");
      const intent = topic?null:normalizeCloudyIntent(reply.intent);
      if (intent && !intent.question) {
        field.current?.blur();
        stopVoice();
        onIntent(intent);
      } else if (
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
        code === "limit"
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
  return (
    <div
      ref={panel}
      className="cloudy-chat"
      data-cloudy-chat
      role="dialog"
      aria-labelledby="cloudy-chat-title"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          onClose();
        }
      }}
    >
      <header>
        <h2 id="cloudy-chat-title">
          <MessageCircle size={17} />
          {en ? "Talk to Cloudy" : "Mit Cloudy reden"}
          <span className="cloudy-chat-character">
            {en ? "Your virtual cloud" : "Deine virtuelle Wolke"}
          </span>
        </h2>
        <button
          onClick={onClose}
          aria-label={en ? "Close chat" : "Chat schließen"}
        >
          <X size={18} />
        </button>
      </header>
      <div className="cloudy-chat-tools">
        <button
          disabled={!userId || busy || loading}
          onClick={() => void erase()}
        >
          <Trash2 size={14} />
          {en ? "Clear conversation" : "Verlauf löschen"}
        </button>
        {canSpeak && (
          <button
            aria-pressed={voice}
            onClick={() => {
              setVoice(!voice);
              if (voice) stopVoice();
            }}
          >
            <Volume2 size={14} />
            {en ? "Read aloud" : "Vorlesen"}
            {voice ? " ✓" : ""}
          </button>
        )}
        {speaking && (
          <button
            onClick={stopVoice}
            aria-label={en ? "Stop reading" : "Vorlesen stoppen"}
          >
            <Square size={14} />
          </button>
        )}
      </div>
      <div
        ref={feed}
        className="cloudy-chat-feed"
        role="log"
        aria-live="polite"
        aria-relevant="additions text"
      >
        {!userId ? (
          <p>
            {en
              ? "Sign in with Discord to start your personal conversation. Page help is available without signing in."
              : "Melde dich mit Discord an, um dein persönliches Gespräch zu starten. Die Seitenhilfe kannst du auch ohne Anmeldung nutzen."}
            <Link href="/konto">{en ? "Open account" : "Konto öffnen"}</Link>
          </p>
        ) : loading ? (
          <p>
            <Loader2 size={15} className="cloudy-spinner" />
            {en ? "Loading your conversation…" : "Dein Gespräch wird geladen…"}
          </p>
        ) : !messages.length ? (
          <p>
            {en
              ? "Hi! I'm Cloudy. What would you like to know? I can guide you to pages and prepare changes for you to confirm."
              : "Hey! Ich bin Cloudy. Was möchtest du wissen? Ich begleite dich zu Seiten und bereite Änderungen vor, die du bestätigen kannst."}
          </p>
        ) : null}
        {messages.map((message) => (
          <article
            className={`cloudy-chat-message is-${message.role}`}
            key={message.id}
          >
            <b>{message.role === "assistant" ? "Cloudy" : en ? "You" : "Du"}</b>
            <p>{message.text}</p>
            {message.role === "assistant" && voice && canSpeak && (
              <button type="button" onClick={() => readAloud(message.text)}>
                <Volume2 size={13} />
                {en ? "Read this answer" : "Diese Antwort vorlesen"}
              </button>
            )}
            {message.role === "assistant" && message.mode === "guide" && (
              <small>
                {en
                  ? "Documentation help · AI chat is currently unavailable"
                  : "Hilfe aus der Dokumentation · KI-Chat derzeit nicht verfügbar"}
              </small>
            )}
            {message.sources?.length > 0 && (
              <small>
                {en ? "Sources: " : "Quellen: "}
                {message.sources
                  .map(
                    (id) =>
                      CLOUDY_KNOWLEDGE.find((item) => item.id === id)?.title[
                        index
                      ],
                  )
                  .filter(Boolean)
                  .join(", ")}
              </small>
            )}
            <div className="cloudy-chat-links">
              {message.links?.map((id) => {
                const destination = destinations.find((item) => item.id === id);
                if (!destination) return null;
                return (
                  <Link
                    key={id}
                    href={destination.href}
                    onClick={(event) => {
                      if (id !== "support") {
                        event.preventDefault();
                        field.current?.blur();
                        stopVoice();
                        onNavigate(id);
                      } else onClose();
                    }}
                    {...(id === "support"
                      ? { target: "_blank", rel: "noopener noreferrer" }
                      : {})}
                  >
                    {destination.title[index]} ↗
                  </Link>
                );
              })}
            </div>
          </article>
        ))}
        {busy && (
          <p className="cloudy-chat-thinking">
            <Loader2 size={14} className="cloudy-spinner" />
            {en ? "Cloudy is thinking…" : "Cloudy denkt nach…"}
          </p>
        )}
      </div>
      {error && (
        <div className="cloudy-chat-error" role="alert">
          <p>{error}</p>
          {failed ? (
            <button disabled={busy} onClick={() => void send(failed)}>
              {en ? "Retry" : "Erneut versuchen"}
            </button>
          ) : (
            <button
              disabled={busy}
              onClick={() => {
                const controller = new AbortController();
                pending.current = controller;
                void loadHistory(controller.signal);
              }}
            >
              {en ? "Reload conversation" : "Gespräch erneut laden"}
            </button>
          )}
        </div>
      )}
      {userId && !messages.length && !loading && (
        <div className="cloudy-chat-suggestions">
          {(en
            ? [
                "What can I configure here?",
                "I want a ticket system.",
                "Where is Anti-Nuke?",
              ]
            : [
                "Was kann ich hier einstellen?",
                "Ich möchte ein Ticket-System.",
                "Wo ist Anti-Nuke?",
              ]
          ).map((text) => (
            <button disabled={busy} key={text} onClick={() => setInput(text)}>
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
        <textarea
          ref={field}
          value={input}
          onChange={(event) => setInput(event.target.value)}
          placeholder={en ? "Message Cloudy…" : "Nachricht an Cloudy…"}
          aria-label={en ? "Message Cloudy" : "Nachricht an Cloudy"}
          maxLength={2000}
          rows={2}
          disabled={!userId || busy || loading}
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
        <button
          type="submit"
          disabled={!userId || !input.trim() || busy || loading}
          aria-label={en ? "Send message" : "Nachricht senden"}
        >
          <Send size={17} />
        </button>
      </form>
    </div>
  );
}
