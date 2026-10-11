"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ChevronRight,
  HelpCircle,
  MessageCircle,
  Power,
  RotateCcw,
  Settings2,
  Shirt,
  Sparkles,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { useCloudy } from "./cloudy-provider";
import { CloudyWardrobe } from "./cloudy-wardrobe";

export function CloudyMenu({
  text,
  storm,
  onClose,
  onChat,
  onHelp,
  onFlip,
  onHide,
}: {
  text: string;
  storm: boolean;
  onClose: () => void;
  onChat: () => void;
  onHelp: () => void;
  onFlip: () => void;
  onHide: () => void;
}) {
  const { language } = useLanguage();
  const en = language === "en";
  const cloudy = useCloudy();
  const [page, setPage] = useState<"home" | "wardrobe" | "settings">("home");
  const root = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const focusTab = useRef(false);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    root.current
      ?.querySelector<HTMLButtonElement>("button")
      ?.focus({ preventScroll: true });
    return () => {
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);
  useEffect(() => {
    if (!focusTab.current) return;
    const target =
      page === "home"
        ? root.current?.querySelector<HTMLButtonElement>(
            ".cloudy-action-grid button",
          )
        : back.current;
    target?.focus({ preventScroll: true });
  }, [page]);
  const open = (next: typeof page) => {
    focusTab.current = true;
    setPage(next);
  };
  return (
    <div
      ref={root}
      className="cloudy-companion-menu"
      role="dialog"
      aria-labelledby="cloudy-menu-title"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          onClose();
        }
      }}
    >
      <header className="cloudy-menu-header">
        {page !== "home" ? (
          <button
            ref={back}
            type="button"
            onClick={() => open("home")}
            aria-label={en ? "Back to Cloudy" : "Zurück zu Cloudy"}
          >
            <ArrowLeft size={18} />
          </button>
        ) : (
          <span className="cloudy-menu-mark" aria-hidden="true">
            <Sparkles size={20} />
          </span>
        )}
        <div>
          <span className="cloudy-eyebrow">
            CLOUDY · {en ? "VIRTUAL COMPANION" : "VIRTUELLER BEGLEITER"}
          </span>
          <h2 id="cloudy-menu-title">
            {page === "wardrobe"
              ? en
                ? "A look just for you"
                : "Dein eigener Wolkenstil"
              : page === "settings"
                ? en
                  ? "Make yourself at home"
                  : "Ganz wie du magst"
                : en
                  ? "Hey, nice to see you!"
                  : "Hey, schön dich zu sehen!"}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={en ? "Close Cloudy menu" : "Cloudy-Menü schließen"}
        >
          <X size={18} />
        </button>
      </header>
      {page === "home" ? (
        <>
          <p className="cloudy-menu-message" aria-live="polite">
            {storm
              ? en
                ? "Phew, that was a lot of poking! My little storm will pass in a moment. You can still use everything."
                : "Puh, das waren viele Stupser! Mein kleines Gewitter zieht gleich weiter. Du kannst alles weiter benutzen."
              : text}
          </p>
          <div className="cloudy-action-grid">
            <button type="button" onClick={onChat}>
              <MessageCircle />
              <span>
                <strong>{en ? "Let's chat" : "Lass uns reden"}</strong>
                <small>
                  {en
                    ? "Questions, ideas or cloud jokes"
                    : "Fragen, Ideen oder Wolkenwitze"}
                </small>
              </span>
              <ChevronRight size={15} />
            </button>
            <button type="button" onClick={() => open("wardrobe")}>
              <Shirt />
              <span>
                <strong>{en ? "Accessories" : "Accessoires"}</strong>
                <small>
                  {en
                    ? "Your own little cloud style"
                    : "Dein ganz eigener Wolkenstil"}
                </small>
              </span>
              <ChevronRight size={15} />
            </button>
            <button type="button" onClick={onHelp}>
              <HelpCircle />
              <span>
                <strong>
                  {en ? "Help with this page" : "Hilfe zu dieser Seite"}
                </strong>
                <small>
                  {en ? "Find your next step" : "Finde deinen nächsten Schritt"}
                </small>
              </span>
              <ChevronRight size={15} />
            </button>
            <button type="button" onClick={() => open("settings")}>
              <Settings2 />
              <span>
                <strong>{en ? "Settings" : "Einstellungen"}</strong>
                <small>
                  {en
                    ? "Introduction and visibility"
                    : "Einführung und Sichtbarkeit"}
                </small>
              </span>
              <ChevronRight size={15} />
            </button>
          </div>
          <footer>
            <button
              className="cloudy-flip-button"
              type="button"
              onClick={onFlip}
            >
              <RotateCcw size={16} />
              {en ? "Do a backflip" : "Mach einen Rückwärtssalto"}
              {!cloudy.compact && <kbd>K</kbd>}
            </button>
            <small>
              {cloudy.compact
                ? en
                  ? "Double-tap me for a flip, too."
                  : "Doppeltippen auf mich startet auch einen Salto."
                : en
                  ? "Double-click me for a flip, too."
                  : "Doppelklick auf mich startet auch einen Salto."}
            </small>
          </footer>
        </>
      ) : page === "wardrobe" ? (
        <CloudyWardrobe />
      ) : (
        <div className="cloudy-menu-settings">
          <p>
            {en
              ? "Your look and introduction stay saved, even when I take a break."
              : "Dein Aussehen und deine Einführung bleiben gespeichert, auch wenn ich eine Pause mache."}
          </p>
          {cloudy.userId && (
            <>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  void cloudy
                    .replayTour(!cloudy.introStep)
                    .catch(() =>
                      toast.error(
                        en
                          ? "The introduction could not be started."
                          : "Die Einführung konnte nicht gestartet werden.",
                      ),
                    );
                }}
              >
                <RotateCcw size={16} />
                {cloudy.introStep
                  ? en
                    ? "Resume introduction"
                    : "Einführung fortsetzen"
                  : en
                    ? "Show the introduction"
                    : "Einführung zeigen"}
              </button>
              {cloudy.introStep && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    void cloudy
                      .replayTour(true)
                      .catch(() =>
                        toast.error(
                          en
                            ? "The introduction could not be started."
                            : "Die Einführung konnte nicht gestartet werden.",
                        ),
                      );
                  }}
                >
                  {en
                    ? "Start the introduction over"
                    : "Einführung von vorne starten"}
                </button>
              )}
            </>
          )}
          <Link href="/konto" onClick={onClose}>
            <Settings2 size={16} />
            {en ? "Open account settings" : "Kontoeinstellungen öffnen"}
          </Link>
          <button type="button" disabled={cloudy.saving} onClick={onHide}>
            <Power size={16} />
            {en ? "Give Cloudy a break" : "Cloudy deaktivieren"}
          </button>
          <small>
            {en
              ? "Turn me back on in Account → Settings → Cloudy."
              : "Wieder einschalten: Konto → Einstellungen → Cloudy."}
          </small>
        </div>
      )}
    </div>
  );
}
