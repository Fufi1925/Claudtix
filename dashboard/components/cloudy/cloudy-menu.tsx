"use client";
import { CloudyMotionSettings } from "./cloudy-motion-settings";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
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
  const [shortViewport, setShortViewport] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const focusTab = useRef(false);
  useEffect(() => {
    const update = () => {
      setShortViewport((window.visualViewport?.height ?? innerHeight) <= 480);
    };
    update();
    window.addEventListener("resize", update);
    window.visualViewport?.addEventListener("resize", update);
    return () => {
      window.removeEventListener("resize", update);
      window.visualViewport?.removeEventListener("resize", update);
    };
  }, []);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    root.current
      ?.querySelector<HTMLButtonElement>("[data-cloudy-primary]")
      ?.focus({ preventScroll: true });
    return () => {
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);
  useEffect(() => {
    if (content.current) content.current.scrollTop = 0;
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
      data-cloudy-ui="compact"
      data-page={page}
      data-short-viewport={shortViewport || undefined}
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
          <h2 id="cloudy-menu-title">
            {page === "wardrobe"
              ? en
                ? "Wardrobe"
                : "Kleiderschrank"
              : page === "settings"
                ? en
                  ? "Settings"
                  : "Einstellungen"
                : "Cloudy"}
          </h2>
          <span className="cloudy-menu-subtitle">
            {page === "wardrobe"
              ? en
                ? "Choose your cloud's look"
                : "Dein persönlicher Wolkenstil"
              : page === "settings"
                ? en
                  ? "Make yourself at home"
                  : "Ganz wie du magst"
                : en
                  ? "Your virtual companion"
                  : "Dein virtueller Begleiter"}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={en ? "Close Cloudy menu" : "Cloudy-Menü schließen"}
        >
          <X size={18} />
        </button>
      </header>
      <div ref={content} className="cloudy-menu-content">
        {page === "home" ? (
          <>
            <p className="cloudy-menu-message" aria-live="polite">
              {storm
                ? en
                  ? "A little storm! It will pass soon. Everything still works."
                  : "Ein kleines Gewitter! Es zieht gleich weiter. Alles bleibt bedienbar."
                : text}
            </p>
            <div className="cloudy-action-grid">
              <button type="button" data-cloudy-primary onClick={onChat}>
                <MessageCircle />
                <span>
                  <strong>{en ? "Chat" : "Reden"}</strong>
                  <small>{en ? "Ask me anything" : "Frag mich etwas"}</small>
                </span>
              </button>
              <button type="button" onClick={() => open("wardrobe")}>
                <Shirt />
                <span>
                  <strong>{en ? "Wardrobe" : "Kleidung"}</strong>
                  <small>{en ? "Hats and more" : "Hüte und mehr"}</small>
                </span>
              </button>
              <button type="button" onClick={onHelp}>
                <HelpCircle />
                <span>
                  <strong>{en ? "Page help" : "Seitenhilfe"}</strong>
                  <small>{en ? "Show me around" : "Zeig mir den Weg"}</small>
                </span>
              </button>
              <button type="button" onClick={() => open("settings")}>
                <Settings2 />
                <span>
                  <strong>{en ? "Settings" : "Einstellungen"}</strong>
                  <small>
                    {en ? "Tour and visibility" : "Tour und Sichtbarkeit"}
                  </small>
                </span>
              </button>
            </div>
          </>
        ) : page === "wardrobe" ? (
          <CloudyWardrobe />
        ) : (
          <div className="cloudy-menu-settings">
            <p>
              {en
                ? "Your look and tour stay saved, even when I'm switched off."
                : "Dein Aussehen und deine Tour bleiben auch beim Ausschalten gespeichert."}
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
                      ? "Start introduction"
                      : "Einführung starten"}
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
                    {en ? "Restart introduction" : "Einführung neu starten"}
                  </button>
                )}
              </>
            )}
            <Link href="/konto" onClick={onClose}>
              <Settings2 size={16} />
              {en ? "Account settings" : "Kontoeinstellungen"}
            </Link>
            <button type="button" disabled={cloudy.saving} onClick={onHide}>
              <Power size={16} />
              {en ? "Switch Cloudy off" : "Cloudy ausschalten"}
            </button>
            <CloudyMotionSettings />
            <small>
              {en
                ? "Switch on again in Account → Cloudy."
                : "Wieder einschalten unter Konto → Cloudy."}
            </small>
          </div>
        )}
      </div>
      {page === "home" && (
        <footer className="cloudy-menu-footer">
          <button
            className="cloudy-flip-button"
            type="button"
            onClick={onFlip}
            title={
              cloudy.compact
                ? en
                  ? "You can also double-tap Cloudy."
                  : "Du kannst Cloudy auch doppelt antippen."
                : en
                  ? "You can also double-click Cloudy or press K outside text fields."
                  : "Du kannst Cloudy auch doppelt anklicken oder außerhalb von Textfeldern K drücken."
            }
          >
            <RotateCcw size={16} />
            {en ? "Backflip" : "Rückwärtssalto"}
            {!cloudy.compact && <kbd>K</kbd>}
          </button>
        </footer>
      )}
    </div>
  );
}
