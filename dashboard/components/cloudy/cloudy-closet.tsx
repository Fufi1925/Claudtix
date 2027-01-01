"use client";
import { WEBSITE_REDUCED_MOTION_QUERY } from "@/lib/website-motion";
import "./cloudy-closet.css";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState, type TouchEvent } from "react";
import { ArrowLeft, Ban, Bookmark, Check, ChevronLeft, ChevronRight, Dices, GalleryVerticalEnd, Info, Pause, Play, RotateCcw, X } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { CLOUDY_DEFAULT_LOOK, randomCloudyLook, sameCloudyLook, type CloudyLook } from "@/lib/cloudy-accessories";
import { CLOSET_ITEMS, CLOSET_PAGE, closetImage, closetPage, type ClosetPart, type ClosetShelf } from "@/lib/cloudy-closet";
import { describeLook, type OutfitGallery, type SavedOutfit } from "@/lib/cloudy-gallery";
import type { CloudyMotion } from "@/lib/cloudy-session";
import { useCloudy } from "./cloudy-provider";
import { CloudyClosetFigure } from "./cloudy-closet-figure";
import { ClosetDialog } from "./cloudy-closet-dialog";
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
  return (
    <span className="cw-portal" aria-hidden>
      <span className="cw-passage" />
      <span className="cw-bank cw-west" />
      <span className="cw-bank cw-east" />
      <img src={closetImage(thumb)} alt="" draggable={false} />
    </span>
  );
}

const PHOTOS = [
  {
    theme: { de: "Hellmodus", en: "Light mode" }, title: "Small puffy cumulus clouds", author: "Thennicke",
    source: "https://commons.wikimedia.org/wiki/File:Small_puffy_cumulus_clouds.jpg", license: "https://creativecommons.org/licenses/by-sa/4.0/", publicDomain: false,
  },
  {
    theme: { de: "Dunkelmodus", en: "Dark mode" }, title: "Cumulus12 - NOAA", author: "NOAA",
    source: "https://commons.wikimedia.org/wiki/File:Cumulus12_-_NOAA.jpg", license: "https://commons.wikimedia.org/wiki/Template:PD-USGov-NOAA", publicDomain: true,
  },
] as const;

function PhotoCredits({ language, onClose }: { language: 0 | 1; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <ClosetDialog dialog={dialog} title={language ? "Photo credits" : "Bildnachweise"} onClose={onClose}>
      <div className="cw-credits">
        {PHOTOS.map(photo => (
          <section key={photo.title}>
            <h3>{language ? photo.theme.en : photo.theme.de}</h3>
            <a href={photo.source} lang="en" data-no-translate target="_blank" rel="noopener noreferrer">{photo.title}</a>
            <p data-no-translate>{!photo.publicDomain && "© "}{photo.author}</p>
            <a href={photo.license} target="_blank" rel="noopener noreferrer">
              {photo.publicDomain ? (language ? "Public domain" : "Gemeinfrei") : "CC BY-SA 4.0"}
            </a>
          </section>
        ))}
        <p>{language
          ? "Both photos are resized, converted to WebP and cropped to fit your screen. The sky and portals use colour filters and soft masks."
          : "Beide Fotos sind verkleinert und als WebP gespeichert. Der Bildausschnitt passt sich dem Bildschirm an. Farbfilter und weiche Masken passen Himmel und Portale an."}</p>
      </div>
    </ClosetDialog>
  );
}

function useStudioMotion(motion: CloudyMotion) {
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
  const enabled = allowed && motion !== "off";
  const animateFace = enabled && !paused;
  return { enabled, animateFace, animate: animateFace && motion === "full", toggle: () => setPaused(value => !value) };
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
  const { enabled, animate, animateFace, toggle } = useStudioMotion(cloudy.automation.motion);
  const [part, setPart] = useState<ClosetPart | null>(null);
  const [shelf, setShelf] = useState<ClosetShelf>("hats");
  const [page, setPage] = useState(0);
  const [centre, setCentre] = useState(1);
  const [draft, setDraft] = useState<CloudyLook | null>(null);
  const [editing, setEditing] = useState<SavedOutfit | null>(null);
  const [modal, setModal] = useState<"list" | "save" | "photos" | null>(null);
  const [saved, setSaved] = useState(0);
  const [cheer, setCheer] = useState(0);
  const root = useRef<HTMLElement>(null);
  const entry = useRef<{ id: ClosetPart; look: CloudyLook | null } | null>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const look = draft ?? accessories;
  const [gallery, setGallery] = useState<OutfitGallery | null>(null);
  useEffect(() => {
    if (!userId || !ready || modal) return;
    let live = true;
    const refresh = () => {
      api.getCloudyOutfits(userId).then(result => {
        if (live) setGallery(result);
      }).catch(() => { /* The save dialog retries before accepting a write. */ });
    };
    refresh();
    window.addEventListener("focus", refresh);
    return () => { live = false; window.removeEventListener("focus", refresh); };
  }, [userId, ready, modal]);
  const duplicate = gallery?.outfits.find(item => item.id !== editing?.id && sameCloudyLook(item.look, look));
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
      const stage = root.current!;
      const doors = stage.querySelector<HTMLElement>(".cw-portals")!;
      const portal = doors.querySelector<HTMLElement>('[data-part="' + next.id + '"] .cw-portal')!.getBoundingClientRect();
      const bounds = doors.getBoundingClientRect();
      // Aim at the aperture, independent of the label height or swipe position.
      stage.style.setProperty("--cw-x", (portal.left + portal.width / 2 - bounds.left) / bounds.width * 100 + "%");
      stage.style.setProperty("--cw-y", (portal.top + portal.height / 2 - bounds.top) / bounds.height * 100 + "%");
      doors.dataset.entry = next.id;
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
  const timing = { duration: animate ? .28 : 0, ease: [.22, .78, .24, 1] as const };
  const actionMotion = {
    layout: animate ? "position" as const : false,
    initial: { opacity: 0, x: 18 }, animate: { opacity: 1, x: 0 },
    exit: { opacity: 0, x: 18, pointerEvents: "none" as const }, transition: timing,
  };
  const motionLabel = animateFace ? t("Bewegung pausieren", "Pause motion") : t("Bewegung fortsetzen", "Resume motion");
  const creditLabel = t("Bildnachweise", "Photo credits");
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
      <div className="cw-sky" aria-hidden><div className="cw-horizon" /></div>
      <div className="cw-scene" onTouchStart={event => {
        const first = event.touches[0];
        touch.current = event.touches.length === 1 ? { x: first.clientX, y: first.clientY } : null;
      }} onTouchCancel={() => { touch.current = null; }} onTouchEnd={swipe}>
        <div className="cw-bar">
          {part ? (
            <button type="button" className="cw-button" onClick={back} title={t("Zurück zum Look vor der Anprobe", "Return to the look before trying on")}>
              <ArrowLeft size={18} aria-hidden /><span>{t("Zurück", "Back")}</span>
            </button>
          ) : (
            <button type="button" className="cw-button cw-library" disabled={locked || !userId} aria-haspopup="dialog"
              title={t("Meine Outfits", "My outfits")} onClick={() => setModal("list")}>
              <GalleryVerticalEnd size={18} aria-hidden /><span>{t("Meine Outfits", "My outfits")}</span>
            </button>
          )}
          <div className="cw-tools">
            <button type="button" className="cw-icon" aria-label={randomLabel} title={randomLabel}
              disabled={locked} onClick={() => preview(randomCloudyLook(look))}><Dices size={20} aria-hidden /></button>
            <button type="button" className="cw-icon" aria-label={resetLabel} title={resetLabel}
              disabled={locked || sameCloudyLook(look, CLOUDY_DEFAULT_LOOK)} onClick={() => preview(CLOUDY_DEFAULT_LOOK)}><RotateCcw size={19} aria-hidden /></button>
            {enabled && <button type="button" className="cw-icon" aria-label={motionLabel} title={motionLabel}
              onClick={toggle}>{animateFace ? <Pause size={18} aria-hidden /> : <Play size={18} aria-hidden />}</button>}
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
          <div className="cw-island" />
          {ready && <CloudyClosetFigure look={look} cheer={cheer} animate={animateFace && !modal} />}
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
      <motion.div className="cw-tray" layout={animate} transition={timing}>
        <motion.div className="cw-look" layout={animate ? "position" : false} transition={timing}>
          <button type="button" className="cw-icon cw-info" aria-haspopup="dialog" aria-label={creditLabel}
            title={creditLabel} onClick={() => setModal("photos")}><Info size={20} aria-hidden /></button>
          <div className="cw-status" role="status" aria-atomic="true">
            <motion.div className="cw-description" key={describeLook(look, l) + saved + String(!!editing)}
              initial={animate ? { opacity: 0, y: changed ? 10 : -10 } : false}
              animate={{ opacity: 1, y: 0 }} transition={timing}>
            <strong>{!ready ? t("Cloudy lädt …", "Loading Cloudy…")
              : saving ? t("Wird angezogen …", "Changing…")
              : duplicate ? <bdi>{duplicate.name}</bdi>
              : editing ? t("Bearbeiten · ", "Editing · ") + editing.name
              : changed ? t("Vorschau", "Preview") : t("Aktueller Look", "Current look")}</strong>
            {ready && <span>{describeLook(look, l)}</span>}
            </motion.div>
          </div>
        </motion.div>
        <div className="cw-actions">
          <AnimatePresence initial={false} mode="popLayout">
          {!part && (changed || editing) && <motion.button key="cancel" {...actionMotion} type="button" className="cw-icon" aria-label={cancelLabel} title={cancelLabel}
            onClick={() => { setEditing(null); leave(null); }}><X size={19} aria-hidden /></motion.button>}
          <motion.button key="save" layout={animate ? "position" : false} transition={timing} type="button" className={editing || !changed ? "cw-button cw-primary" : "cw-button"}
            disabled={locked || !userId || !!duplicate} aria-haspopup="dialog" onClick={() => setModal("save")}>
            <span className="cw-saved-icon"><Bookmark size={17} aria-hidden /></span>{editing ? t("Änderungen sichern", "Save changes") : t("Outfit speichern", "Save outfit")}
          </motion.button>
          {!editing && changed && <motion.button key="wear" {...actionMotion} type="button" className="cw-button cw-primary" disabled={locked} onClick={() => void wear()}>
            <Check size={18} aria-hidden />{t("Anziehen", "Wear it")}
          </motion.button>}
          </AnimatePresence>
        </div>
      </motion.div>
      {modal === "photos" && <PhotoCredits language={l} onClose={() => setModal(null)} />}
      {userId && modal && modal !== "photos" && <CloudyOutfits onGallery={setGallery} animate={animate} userId={userId} initial={modal} look={look} editing={modal === "save" ? editing : null}
        onClose={() => setModal(null)} onEditConflict={() => setEditing(null)}
        onSaved={() => {
          setSaved(count => count + 1);
          setModal(null);
          setEditing(null);
          leave(changed ? look : null);
          if (animate) requestAnimationFrame(() => {
            root.current?.querySelector('.cw-actions')?.animate(
              [{ opacity: .5, translate: "0 10px" }, { opacity: 1, translate: "0 0" }],
              { duration: 300, easing: "cubic-bezier(.22,.78,.24,1)" },
            );
          });
        }}
        onPreview={(next, edit) => {
          setModal(null); setEditing(edit ?? null); preview(next);
          requestAnimationFrame(() => root.current?.querySelector<HTMLElement>(".cw-door[data-position='0']")?.focus({ preventScroll: true }));
        }} />}
    </section>
  );
}
