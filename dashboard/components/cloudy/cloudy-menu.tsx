"use client";
import { CloudyAutomationSettings } from "./cloudy-automation-settings";
import { CloudyMotionSettings } from "./cloudy-motion-settings";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ChevronRight,
  CircleHelp,
  MessageCircle,
  Power,
  RotateCcw,
  Settings2,
  Shirt,
  Sparkles,
  UserRound,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { CLOUDY_TRICKS, type CloudyTrick } from "@/lib/cloudy-tricks";
import { useCloudy } from "./cloudy-provider";
import { CloudyFace } from "./cloudy-face";
import { CloudyTrickIcon } from "./cloudy-trick-icon";
import { CloudyWardrobe } from "./cloudy-wardrobe";
import { useSheetDrag } from "./use-sheet-drag";

type Page = "home" | "wardrobe" | "tricks" | "settings";
const TITLES: Record<Page, { title: [string, string]; hint: [string, string] }> = {
  home: {
    title: ["Cloudy", "Cloudy"],
    hint: ["Dein virtueller Begleiter", "Your virtual companion"],
  },
  wardrobe: {
    title: ["Kleiderschrank", "Wardrobe"],
    hint: ["Farbe, Hut und Kleidung", "Colour, hat and outfit"],
  },
  tricks: {
    title: ["Tricks", "Tricks"],
    hint: ["Such dir einen aus", "Pick one to watch"],
  },
  settings: {
    title: ["Einstellungen", "Settings"],
    hint: ["Rechte, Tempo und Sichtbarkeit", "Permissions, speed and visibility"],
  },
};

export function CloudyMenu({
  text,
  storm,
  onClose,
  onChat,
  onHelp,
  onTrick,
  onHide,
}: {
  text: string;
  storm: boolean;
  onClose: () => void;
  onChat: () => void;
  onHelp: () => void;
  onTrick: (trick: CloudyTrick) => void;
  onHide: () => void;
}) {
  const { language } = useLanguage();
  const en = language === "en";
  const index = en ? 1 : 0;
  const cloudy = useCloudy();
  const [page, setPage] = useState<Page>("home");
  const root = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLElement | null>(null);
  const back = useRef<HTMLButtonElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const focusTab = useRef(false);
  const drag = useSheetDrag({ panel: sheet, onDown: onClose, onTap: onClose });
  useEffect(() => {
    sheet.current = root.current?.closest<HTMLElement>(".cloudy-speech") || null;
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
        ? root.current?.querySelector<HTMLButtonElement>("[data-cloudy-primary]")
        : back.current;
    target?.focus({ preventScroll: true });
  }, [page]);
  const open = (next: Page) => {
    focusTab.current = true;
    setPage(next);
  };
  const tour = (restart: boolean) => {
    onClose();
    void cloudy
      .replayTour(restart)
      .catch(() =>
        toast.error(
          en
            ? "The introduction could not be started."
            : "Die Einführung konnte nicht gestartet werden.",
        ),
      );
  };
  return (
    <div
      ref={root}
      className="cloudy-companion-menu"
      data-page={page}
      role="dialog"
      aria-labelledby="cloudy-menu-title"
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.stopPropagation();
        if (page === "home") onClose();
        else open("home");
      }}
    >
      <button
        type="button"
        className="cloudy-grabber"
        aria-label={en ? "Close menu" : "Menü schließen"}
        tabIndex={-1}
        {...drag}
      />
      <header className="cloudy-menu-header">
        {page === "home" ? (
          <span className="cloudy-menu-portrait" aria-hidden="true">
            <CloudyFace still happy={!storm} storm={storm} accessories={cloudy.accessories} />
          </span>
        ) : (
          <button
            ref={back}
            type="button"
            className="cloudy-icon-button"
            onClick={() => open("home")}
            aria-label={en ? "Back to Cloudy" : "Zurück zu Cloudy"}
          >
            <ArrowLeft size={19} />
          </button>
        )}
        <div>
          <h2 id="cloudy-menu-title">{TITLES[page].title[index]}</h2>
          <span className="cloudy-menu-subtitle">{TITLES[page].hint[index]}</span>
        </div>
        <button
          type="button"
          className="cloudy-icon-button"
          onClick={onClose}
          aria-label={en ? "Close Cloudy menu" : "Cloudy-Menü schließen"}
        >
          <X size={19} />
        </button>
      </header>
      <div ref={content} className="cloudy-menu-content" key={page}>
        {page === "home" && (
          <>
            <p className="cloudy-menu-message" aria-live="polite">
              {storm
                ? en
                  ? "A little storm! It will pass soon. Everything still works."
                  : "Ein kleines Gewitter! Es zieht gleich weiter. Alles bleibt bedienbar."
                : text}
            </p>
            <button
              type="button"
              className="cloudy-button is-primary cloudy-menu-chat"
              data-cloudy-primary
              onClick={onChat}
            >
              <MessageCircle size={18} />
              {en ? "Ask Cloudy" : "Cloudy fragen"}
            </button>
            <div className="cloudy-action-grid">
              <button type="button" onClick={() => open("wardrobe")}>
                <Shirt size={20} />
                <strong>{en ? "Wardrobe" : "Kleidung"}</strong>
              </button>
              <button type="button" onClick={() => open("tricks")}>
                <Sparkles size={20} />
                <strong>{en ? "Tricks" : "Tricks"}</strong>
              </button>
              <button type="button" onClick={onHelp}>
                <CircleHelp size={20} />
                <strong>{en ? "Page help" : "Seitenhilfe"}</strong>
              </button>
              <button type="button" onClick={() => open("settings")}>
                <Settings2 size={20} />
                <strong>{en ? "Settings" : "Einstellungen"}</strong>
              </button>
            </div>
          </>
        )}
        {page === "wardrobe" && <CloudyWardrobe />}
        {page === "tricks" && (
          <>
            <div className="cloudy-trick-grid">
              {CLOUDY_TRICKS.map((trick) => (
                <button
                  type="button"
                  key={trick.id}
                  data-trick={trick.id}
                  disabled={storm}
                  onClick={() => onTrick(trick.id)}
                >
                  <CloudyTrickIcon trick={trick.id} />
                  <span>{trick.label[index]}</span>
                </button>
              ))}
            </div>
            <p className="cloudy-note">
              {cloudy.compact
                ? en
                  ? "Double-tap Cloudy for a backflip."
                  : "Tippe Cloudy doppelt an, dann macht er einen Rückwärtssalto."
                : en
                  ? "Double-click Cloudy or press K for a backflip."
                  : "Klicke Cloudy doppelt an oder drücke K für einen Rückwärtssalto."}
            </p>
          </>
        )}
        {page === "settings" && (
          <div className="cloudy-menu-settings">
            <div className="cloudy-list">
              {cloudy.userId && (
                <button type="button" onClick={() => tour(!cloudy.introStep)}>
                  <RotateCcw size={17} />
                  <span>
                    {cloudy.introStep
                      ? en
                        ? "Resume introduction"
                        : "Einführung fortsetzen"
                      : en
                        ? "Start introduction"
                        : "Einführung starten"}
                  </span>
                  <ChevronRight size={16} />
                </button>
              )}
              {cloudy.userId && cloudy.introStep && (
                <button type="button" onClick={() => tour(true)}>
                  <RotateCcw size={17} />
                  <span>{en ? "Restart introduction" : "Einführung neu starten"}</span>
                  <ChevronRight size={16} />
                </button>
              )}
              <Link href="/konto" onClick={onClose}>
                <UserRound size={17} />
                <span>{en ? "Account settings" : "Kontoeinstellungen"}</span>
                <ChevronRight size={16} />
              </Link>
            </div>
            <CloudyAutomationSettings />
            <CloudyMotionSettings />
            <div className="cloudy-list">
              <button type="button" disabled={cloudy.saving} onClick={onHide}>
                <Power size={17} />
                <span>{en ? "Switch Cloudy off" : "Cloudy ausschalten"}</span>
              </button>
            </div>
            <p className="cloudy-note">
              {en
                ? "Your look and tour stay saved. Switch Cloudy on again in Account → Cloudy."
                : "Aussehen und Tour bleiben gespeichert. Wieder einschalten unter Konto → Cloudy."}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
