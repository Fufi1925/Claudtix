"use client";
import { WEBSITE_REDUCED_MOTION_QUERY } from "@/lib/website-motion";
import "./cloudy-closet.css";
import { useEffect, useId, useRef, useState, type TouchEvent } from "react";
import { ArrowLeft, Ban, Bookmark, Check, ChevronLeft, ChevronRight, Dices, GalleryVerticalEnd, Pause, Play, RotateCcw, X } from "lucide-react";
import { toast } from "sonner";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { CLOUDY_DEFAULT_LOOK, randomCloudyLook, sameCloudyLook, type CloudyLook } from "@/lib/cloudy-accessories";
import { CLOSET_ITEMS, CLOSET_PAGE, closetImage, closetPage, type ClosetPart, type ClosetShelf } from "@/lib/cloudy-closet";
import { describeLook, type SavedOutfit } from "@/lib/cloudy-gallery";
import { useCloudy } from "./cloudy-provider";
import { CloudyClosetFigure } from "./cloudy-closet-figure";
import { CloudyOutfits } from "./cloudy-outfits";

/* eslint-disable @next/next/no-img-element -- transparent 3D renders sized by their display cases */
const PARTS = [
  { id: "head", label: ["Kopf", "Head"], thumb: "thumb-hat-crown", shelf: "hats" },
  { id: "body", label: ["Körper", "Body"], thumb: "thumb-outfit-hoodie", shelf: "outfits" },
  { id: "extras", label: ["Extras", "Extras"], thumb: "thumb-extra-glasses", shelf: "extras" },
] as const;
const SHELVES: Record<ClosetShelf, readonly [string, string]> = {
  hats: ["Hüte", "Hats"], outfits: ["Kleidung", "Clothes"], skins: ["Farben", "Colours"], extras: ["Extras", "Extras"],
};

function Portal({ thumb }: { thumb: string }) {
  const id = useId();
  const paint = (name: string) => "url(#" + id + name + ")";
  const outline = "M 16,179 V 103 C 16,76 34,55 61,54 C 75,-2 154,-8 177,49 C 205,50 224,71 224,102 V 179 Q 224,196 207,196 H 33 Q 16,196 16,179 Z";
  return (
    <span className="cw-arch" aria-hidden>
      <svg viewBox="0 0 240 210" fill="none">
        <defs>
          <linearGradient id={id + "rim"} x1="0" x2=".28" y1="0" y2="1">
            <stop stopColor="#fff" /><stop offset=".48" stopColor="var(--cw-edge)" />
            <stop offset=".84" stopColor="var(--cw-silver)" /><stop offset="1" stopColor="var(--cw-edge)" />
          </linearGradient>
          <radialGradient id={id + "light"} cx=".5" cy=".62" r=".6">
            <stop stopColor="#fff" /><stop offset=".76" stopColor="var(--cw-tint)" /><stop offset="1" stopColor="var(--cw-depth)" />
          </radialGradient>
          <linearGradient id={id + "glass"} x1="0" x2=".25" y1=".1" y2="1">
            <stop stopColor="var(--cw-pane)" />
            <stop offset=".56" stopColor="var(--cw-tint)" stopOpacity=".63" />
            <stop offset="1" stopColor="var(--cw-shade)" />
          </linearGradient>
          <clipPath id={id + "arch"}><path d={outline} /></clipPath>
        </defs>
        <path d={outline} transform="translate(0 4)" stroke="var(--cw-depth)" strokeWidth="17" />
        <path d={outline} fill={paint("light")} />
        <g clipPath={paint("arch")}>
          {[-1, 1].map(side => <g key={side} className={side < 0 ? "cw-west" : "cw-east"}>
            <rect x={side < 0 ? 0 : 120} width="120" height="210" fill={paint("glass")} />
            <path d={side < 0 ? "M0 126L120 38V86L0 174Z" : "M120 38L240 -50V-2L120 86Z"} fill="#fff" opacity=".14" />
            <path d="M120 0V200" stroke="#fff" strokeWidth="2" opacity=".45" />
            <rect x={118 + 10 * side} y="128" width="4" height="23" rx="2" fill={paint("rim")} />
          </g>)}
          <path d={outline} stroke="var(--cw-depth)" strokeOpacity=".36" strokeWidth="26" />
        </g>
        <path d={outline} stroke={paint("rim")} strokeWidth="16" />
        <path d={outline} stroke="#fff" strokeOpacity=".7" strokeWidth="1.5" />
      </svg>
      <img src={closetImage(thumb)} alt="" draggable={false} />
    </span>
  );
}

function useStudioMotion() {
  const [allowed, setAllowed] = useState(false);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    const reduced = window.matchMedia(WEBSITE_REDUCED_MOTION_QUERY);
    const sync = () => setAllowed(!reduced.matches && !document.hidden);
    sync();
    reduced.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      reduced.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);
  return { allowed, animate: allowed && !paused, toggle: () => setPaused(!paused) };
}

export function CloudyCloset() {
  const cloudy = useCloudy();
  // Clear unsaved changes and all gallery state on an account switch.
  return <Studio key={cloudy.userId} cloudy={cloudy} />;
}

function Studio({ cloudy }: { cloudy: ReturnType<typeof useCloudy> }) {
  const { accessories, userId, ready, saving, saveAccessories } = cloudy;
  const l = useLanguage().language === "en" ? 1 : 0;
  const t = (de: string, en: string) => l ? en : de;
  const { allowed, animate, toggle } = useStudioMotion();
  const [part, setPart] = useState<ClosetPart | null>(null);
  const [shelf, setShelf] = useState<ClosetShelf>("hats");
  const [page, setPage] = useState(0);
  const [centre, setCentre] = useState(1);
  const [draft, setDraft] = useState<CloudyLook | null>(null);
  const [editing, setEditing] = useState<SavedOutfit | null>(null);
  const [modal, setModal] = useState<"list" | "save" | null>(null);
  const [cheer, setCheer] = useState(0);
  const root = useRef<HTMLElement>(null);
  const entry = useRef<{ id: ClosetPart; look: CloudyLook | null } | null>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const look = draft ?? accessories;
  const changed = !sameCloudyLook(look, accessories);
  const locked = !ready || saving;
  const items = CLOSET_ITEMS[shelf];
  const pages = Math.ceil(items.length / CLOSET_PAGE);
  const shown = items.slice(page * CLOSET_PAGE, (page + 1) * CLOSET_PAGE);
  const preview = (next: CloudyLook) => {
    setDraft(next);
    setCheer(value => value + 1);
  };
  const turnTo = (next: ClosetShelf) => {
    setShelf(next);
    setPage(closetPage(next, look));
  };
  const enter = (index: number) => {
    const next = PARTS[index];
    if (!part) {
      entry.current = { id: next.id, look: draft };
      const scene = root.current!.querySelector<HTMLElement>(".cw-scene")!;
      const portal = scene.querySelector<HTMLElement>('[data-part="' + next.id + '"]')!.getBoundingClientRect();
      const bounds = scene.getBoundingClientRect();
      // Camera and nearer bank of clouds share the exact vanishing point, even mid-swipe.
      scene.style.setProperty("--cw-x", (portal.left + portal.width / 2 - bounds.left) / bounds.width * 100 + "%");
      scene.style.setProperty("--cw-y", (portal.top + portal.height / 2 - bounds.top) / bounds.height * 100 + "%");
      scene.dataset.entry = next.id;
      // Keep the preview in view when the phone layout expands below it.
      if (bounds.width <= 720) requestAnimationFrame(() => {
        const stage = root.current;
        if (!stage || !entry.current) return;
        const rect = stage.getBoundingClientRect();
        if (rect.top < 0 || rect.bottom > window.innerHeight) {
          stage.scrollIntoView({ block: "start", behavior: animate ? "smooth" : "instant" });
        }
      });
    }
    // Keep the doors fixed during the dolly. The inside selector has its own index.
    setPart(next.id);
    turnTo(next.shelf);
  };
  const leave = (next: CloudyLook | null) => {
    const origin = entry.current;
    setPart(null);
    setDraft(next);
    entry.current = null;
    requestAnimationFrame(() => {
      const stage = root.current;
      if (!stage) return;
      const target = stage.querySelector<HTMLElement>(origin ? '[data-part="' + origin.id + '"]' : ".cw-library");
      if (target?.matches(":enabled")) target.focus({ preventScroll: true });
      else stage.focus({ preventScroll: true });
    });
  };
  const back = () => leave(entry.current?.look ?? null);
  const wear = async () => {
    if (!changed || locked) return;
    leave(null);
    setCheer(value => value + 1);
    try {
      await saveAccessories(look);
      if (root.current) toast.success(t("Cloudy trägt jetzt deinen neuen Look.", "Cloudy is wearing your new look."));
    } catch {
      if (root.current) toast.error(t("Dein Look ist hier gespeichert. Cloudy synchronisiert ihn, sobald die Verbindung wieder funktioniert.", "Your look is saved here. Cloudy will sync it when the connection returns."));
    }
  };

  useEffect(() => {
    if (part) root.current?.querySelector<HTMLElement>(".cw-parts [aria-pressed=true]")?.focus({ preventScroll: true });
  }, [part]);

  const swipe = (event: TouchEvent) => {
    const from = touch.current;
    touch.current = null;
    if (!from || locked || modal || !event.changedTouches.length) return;
    const dx = event.changedTouches[0].clientX - from.x;
    const dy = event.changedTouches[0].clientY - from.y;
    if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    const current = part ? PARTS.findIndex(area => area.id === part) : centre;
    const next = (current + (dx > 0 ? -1 : 1) + PARTS.length) % PARTS.length;
    if (part) enter(next);
    else setCentre(next);
  };
  const randomLabel = t("Zufälliger Look", "Random look");
  const resetLabel = t("Zurücksetzen", "Reset");
  const motionLabel = animate ? t("Bewegung pausieren", "Pause motion") : t("Bewegung fortsetzen", "Resume motion");
  const cancelLabel = editing ? t("Bearbeitung abbrechen", "Cancel editing") : t("Vorschau verwerfen", "Discard preview");
  return (
    <section ref={root} tabIndex={-1} className="cw-stage" data-open={!!part} data-animate={animate} data-theme-fixed data-no-translate
      aria-label={t("Cloudys Kleiderschrank", "Cloudy’s wardrobe")} aria-busy={locked}
      onKeyDown={event => {
        if (event.key !== "Escape" || modal) return;
        event.stopPropagation();
        if (part) back();
        else { setDraft(null); setEditing(null); }
      }}>
      <div className="cw-scene" onTouchStart={event => {
        const first = event.touches[0];
        touch.current = event.touches.length === 1 ? { x: first.clientX, y: first.clientY } : null;
      }} onTouchCancel={() => { touch.current = null; }} onTouchEnd={swipe}>
        <div className="cw-sky" aria-hidden>
          <div className="cw-horizon" />
          <div className="cw-mist" />
          <div className="cw-floor" />
        </div>
        <div className="cw-bar">
          {part ? (
            <button type="button" className="cw-button" onClick={back} title={t("Zurück zum Look vor der Anprobe", "Return to the look before trying on")}>
              <ArrowLeft size={18} aria-hidden />{t("Zurück", "Back")}
            </button>
          ) : (
            <button type="button" className="cw-button cw-library" disabled={locked || !userId} aria-haspopup="dialog" onClick={() => setModal("list")}>
              <GalleryVerticalEnd size={18} aria-hidden />{t("Meine Outfits", "My outfits")}
            </button>
          )}
          <div className="cw-tools">
            <button type="button" className="cw-icon" aria-label={randomLabel} title={randomLabel}
              disabled={locked} onClick={() => preview(randomCloudyLook(look))}><Dices size={20} aria-hidden /></button>
            <button type="button" className="cw-icon" aria-label={resetLabel} title={resetLabel}
              disabled={locked || sameCloudyLook(look, CLOUDY_DEFAULT_LOOK)} onClick={() => preview(CLOUDY_DEFAULT_LOOK)}><RotateCcw size={19} aria-hidden /></button>
            {allowed && <button type="button" className="cw-icon" aria-label={motionLabel} title={motionLabel}
              onClick={toggle}>{animate ? <Pause size={18} aria-hidden /> : <Play size={18} aria-hidden />}</button>}
          </div>
        </div>
        <div className="cw-portals" inert={!!part} role="group" aria-label={t("Schränke", "Wardrobes")}>
          {PARTS.map(({ id, label, thumb }, index) => (
            <button key={id} type="button" className="cw-door" data-part={id} data-position={(index - centre + 4) % 3 - 1}
              disabled={locked} onClick={() => enter(index)}>
              <Portal thumb={thumb} />
              <span className="cw-tag">{label[l]}<ChevronRight size={16} aria-hidden /></span>
            </button>
          ))}
        </div>
        <div className="cw-figure" aria-hidden>
          <div className="cw-plinth"><span /></div>
          {ready && <CloudyClosetFigure look={look} cheer={cheer} animate={animate && !modal} />}
        </div>
        <div className="cw-inside" inert={!part}>
          <div className="cw-parts" role="group" aria-label={t("Bereich", "Area")}>
            {PARTS.map(({ id, label }, index) => (
              <button type="button" key={id} aria-pressed={part === id} onClick={() => enter(index)}>{label[l]}</button>
            ))}
          </div>
          <div className="cw-head">
            {part === "body" ? (
              <div className="cw-sections" role="group" aria-label={t("Körper", "Body")}>
                {(["outfits", "skins"] as const).map(id => (
                  <button type="button" key={id} aria-pressed={shelf === id} onClick={() => turnTo(id)}>{SHELVES[id][l]}</button>
                ))}
              </div>
            ) : <h2>{SHELVES[shelf][l]}</h2>}
            {pages > 1 && <div className="cw-pager">
              <button type="button" className="cw-icon" disabled={page === 0} onClick={() => setPage(page - 1)} aria-label={t("Vorheriges Regal", "Previous shelf")}><ChevronLeft size={19} aria-hidden /></button>
              <span role="status">{page + 1} / {pages}</span>
              <button type="button" className="cw-icon" disabled={page === pages - 1} onClick={() => setPage(page + 1)} aria-label={t("Nächstes Regal", "Next shelf")}><ChevronRight size={19} aria-hidden /></button>
            </div>}
          </div>
          <div className="cw-rack" key={shelf + page} role="group" aria-label={SHELVES[shelf][l]}>
            {shown.map(item => {
              const worn = item.worn(look);
              return (
                <button key={item.key} type="button" className="cw-item" aria-pressed={worn}
                  disabled={locked} onClick={() => preview(item.wear(look))}>
                  <span className="cw-product">
                    {item.image ? <img src={closetImage(item.image)} alt="" draggable={false} /> : <Ban size={28} aria-hidden />}
                  </span>
                  <span>{item.label[l]}</span>
                  {worn && <span className="cw-check"><Check size={14} strokeWidth={3} aria-hidden /></span>}
                </button>
              );
            })}
          </div>
        </div>
      </div>
      <div className="cw-tray">
        <div className="cw-status" role="status" aria-atomic="true">
          <strong>{!ready ? t("Cloudy lädt …", "Loading Cloudy…")
            : saving ? t("Wird angezogen …", "Changing…")
            : editing ? t("Bearbeiten · ", "Editing · ") + editing.name
            : changed ? t("Vorschau", "Preview") : t("Aktueller Look", "Current look")}</strong>
          {ready && <span>{describeLook(look, l)}</span>}
        </div>
        <div className="cw-actions">
          {!part && (changed || editing) && <button type="button" className="cw-icon" aria-label={cancelLabel} title={cancelLabel}
            onClick={() => { setEditing(null); leave(null); }}><X size={19} aria-hidden /></button>}
          <button type="button" className={editing || !changed ? "cw-button cw-primary" : "cw-button"}
            disabled={locked || !userId} aria-haspopup="dialog" onClick={() => setModal("save")}>
            <Bookmark size={17} aria-hidden />{editing ? t("Änderungen sichern", "Save changes") : t("Outfit speichern", "Save outfit")}
          </button>
          {!editing && changed && <button type="button" className="cw-button cw-primary" disabled={locked} onClick={() => void wear()}>
            <Check size={18} aria-hidden />{t("Anziehen", "Wear it")}
          </button>}
        </div>
      </div>
      {userId && modal && <CloudyOutfits userId={userId} initial={modal} look={look} editing={modal === "save" ? editing : null}
        onClose={() => setModal(null)} onEditConflict={() => setEditing(null)}
        onSaved={() => { setModal(null); setEditing(null); leave(changed ? look : null); }}
        onPreview={(next, edit) => {
          setModal(null); setEditing(edit ?? null); preview(next);
          requestAnimationFrame(() => root.current?.querySelector<HTMLElement>(".cw-door[data-position='0']")?.focus({ preventScroll: true }));
        }} />}
    </section>
  );
}
