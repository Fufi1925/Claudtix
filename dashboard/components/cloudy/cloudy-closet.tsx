"use client";
import "./cloudy-closet.css";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { ArrowLeft, Ban, Check, ChevronLeft, ChevronRight, Crown, Dices, Glasses, RotateCcw, Shirt, X } from "lucide-react";
import { toast } from "sonner";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { CLOUDY_DEFAULT_LOOK, randomCloudyLook, sameCloudyLook, type CloudyLook } from "@/lib/cloudy-accessories";
import { CLOSET_ITEMS, CLOSET_PAGE, closetImage, closetPage, type ClosetPart, type ClosetShelf } from "@/lib/cloudy-closet";
import places from "@/lib/cloudy-wardrobe-places.json";
import { useCloudy } from "./cloudy-provider";
import { CloudyClosetFigure } from "./cloudy-closet-figure";

/* eslint-disable @next/next/no-img-element -- renders with fixed places in the scene */
type Place = { left: number; top: number; width: number; height: number; points: Record<string, number[]> };
const place = (name: keyof typeof places) => places[name] as unknown as Place;
const boxed = ({ left, top, width, height }: Place): CSSProperties =>
  ({ left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%` });

const PARTS = [
  { id: "head", label: ["Kopf", "Head"], icon: Crown, count: [`${CLOSET_ITEMS.hats.length - 1} Hüte`, `${CLOSET_ITEMS.hats.length - 1} hats`], thumb: "thumb-hat-crown", from: "top", to: "l1" },
  { id: "body", label: ["Körper", "Body"], icon: Shirt, count: [`${CLOSET_ITEMS.outfits.length - 1} Outfits`, `${CLOSET_ITEMS.outfits.length - 1} outfits`], thumb: "thumb-outfit-robe", from: "l1", to: "l2" },
  { id: "extras", label: ["Extras", "Extras"], icon: Glasses, count: [`${CLOSET_ITEMS.extras.length} Teile`, `${CLOSET_ITEMS.extras.length} items`], thumb: "thumb-extra-glasses", from: "l2", to: "base" },
] as const;
const SHELVES: Record<ClosetShelf, readonly [string, string]> = {
  hats: ["Hüte", "Hats"], outfits: ["Outfits", "Outfits"], skins: ["Farben", "Colours"], extras: ["Extras", "Extras"],
};
const shelfOf = (part: ClosetPart): ClosetShelf => part === "head" ? "hats" : part === "body" ? "outfits" : "extras";

export function CloudyCloset() {
  const { accessories, ready, saving, saveAccessories } = useCloudy();
  const { language } = useLanguage();
  const l = language === "en" ? 1 : 0;
  const t = (de: string, en: string) => (l ? en : de);
  const [part, setPart] = useState<ClosetPart | null>(null);
  const [shelf, setShelf] = useState<ClosetShelf>("hats");
  const [page, setPage] = useState(0);
  /** Trying on is free. Only "Anziehen" writes to the account. */
  const [draft, setDraft] = useState<CloudyLook | null>(null);
  const [cheer, setCheer] = useState(0);
  const root = useRef<HTMLElement>(null);
  const look = draft || accessories;
  const changed = Boolean(draft && !sameCloudyLook(draft, accessories));
  const items = CLOSET_ITEMS[shelf];
  const pages = Math.ceil(items.length / CLOSET_PAGE);
  const shown = items.slice(page * CLOSET_PAGE, (page + 1) * CLOSET_PAGE);
  const large = place("closet-large"), small = place("closet-small");

  const turnTo = (next: ClosetShelf) => { setShelf(next); setPage(closetPage(next, look)); };
  const openPart = (next: ClosetPart) => { setPart(next); turnTo(shelfOf(next)); };
  const leave = () => {
    const from = part;
    setPart(null);
    setDraft(null);
    requestAnimationFrame(() => [...(root.current?.querySelectorAll<HTMLElement>(`[data-part="${from}"]`) || [])].find((node) => node.offsetParent)?.focus());
  };
  const save = async (next: CloudyLook) => {
    setCheer((value) => value + 1);
    try {
      await saveAccessories(next);
      toast.success(t("Cloudy trägt jetzt deinen neuen Look.", "Cloudy is wearing your new look."));
    } catch {
      toast.error(t("Dein Look ist hier gespeichert. Cloudy synchronisiert ihn, sobald die Verbindung wieder funktioniert.", "Your look is saved here. Cloudy will sync it when the connection returns."));
    }
  };
  // The keyboard follows the wardrobe as it opens.
  useEffect(() => {
    if (part) root.current?.querySelector<HTMLElement>(".cw-parts [aria-pressed=true]")?.focus({ preventScroll: true });
  }, [part]);

  return (
    <section ref={root} className="cw-stage" data-open={part ? "true" : "false"} data-theme-fixed data-no-translate
      aria-label={t("Cloudys Kleiderschrank", "Cloudy’s wardrobe")} aria-busy={!ready || saving}
      onKeyDown={(event) => { if (event.key === "Escape" && part) { event.stopPropagation(); leave(); } }}>
      <img className="cw-room" src={closetImage("room")} alt="" width={2256} height={1280} />
      <div className="cw-figure">
        <img className="cw-podium" src={closetImage("podium")} alt="" style={boxed(place("podium"))} />
        <span className="cw-shadow" />
        {ready && <CloudyClosetFigure look={look} cheer={cheer} />}
      </div>

      <div className="cw-overview" inert={part !== null}>
        {(["arrow-head", "arrow-body", "arrow-extras"] as const).map((name) => (
          <img key={name} className="cw-arrow" data-arrow={name.slice(6)} src={closetImage(name)} alt="" style={boxed(place(name))} />
        ))}
        <div className="cw-small" style={boxed(small)}>
          <img src={closetImage("closet-small")} alt="" />
          {PARTS.map(({ id, label, count, icon: Icon, from, to, thumb }) => (
            <button key={id} type="button" data-part={id} disabled={!ready || saving} onClick={() => openPart(id)}
              style={{ "--from": `${small.points[from][1]}%`, "--to": `${small.points[to][1]}%` } as CSSProperties}>
              <img className="cw-part-thumb" src={closetImage(thumb)} alt="" />
              <span className="cw-pill"><Icon size={18} aria-hidden="true" />{label[l]}<small>{count[l]}</small></span>
            </button>
          ))}
        </div>
        <div className="cw-bar">
          <button type="button" className="cw-button" disabled={!ready || saving} onClick={() => void save(randomCloudyLook(accessories))}>
            <Dices size={18} aria-hidden="true" />{t("Zufälliger Look", "Random look")}
          </button>
          {ready && !sameCloudyLook(accessories, CLOUDY_DEFAULT_LOOK) && (
            <button type="button" className="cw-button" disabled={saving} onClick={() => void save(CLOUDY_DEFAULT_LOOK)}>
              <RotateCcw size={17} aria-hidden="true" />{t("Zurücksetzen", "Reset")}
            </button>
          )}
        </div>
      </div>

      <div className="cw-inside" inert={part === null}>
        <div className="cw-parts" role="group" aria-label={t("Bereich", "Area")}>
          {PARTS.map(({ id, label }) => (
            <button key={id} type="button" aria-pressed={part === id} onClick={() => openPart(id)}>{label[l]}</button>
          ))}
        </div>
        <div className="cw-head">
          {part === "body" ? (
            <div className="cw-parts" role="group" aria-label={t("Körper", "Body")}>
              {(["outfits", "skins"] as const).map((id) => (
                <button key={id} type="button" aria-pressed={shelf === id} onClick={() => turnTo(id)}>{SHELVES[id][l]}</button>
              ))}
            </div>
          ) : <h2>{SHELVES[shelf][l]}</h2>}
          <button type="button" className="cw-round" onClick={leave} aria-label={t("Schrank schließen", "Close wardrobe")}><X size={20} aria-hidden="true" /></button>
        </div>
        <div className="cw-large" style={boxed(large)}>
          <img src={closetImage("closet-large")} alt="" />
          <div key={`${shelf}-${page}`} role="group" aria-label={SHELVES[shelf][l]}>
            {shown.map((item, index) => {
              const [x, y] = large.points[`a${index}`], [right, bottom] = large.points[`b${index}`], floor = large.points[`s${index}`][1];
              const worn = item.worn(look);
              return (
                <button key={item.key} type="button" className="cw-item" aria-pressed={worn}
                  style={{ left: `${x}%`, top: `${y}%`, width: `${right - x}%`, height: `${bottom - y}%`, "--floor": `${((bottom - floor) / (bottom - y)) * 100}%`, "--index": index } as CSSProperties}
                  onClick={() => { setDraft(item.wear(look)); setCheer((value) => value + 1); }}>
                  {item.image ? <img src={closetImage(item.image)} alt="" data-kind={shelf} /> : <Ban className="cw-none" size={34} aria-hidden="true" />}
                  <span>{worn && <Check size={14} strokeWidth={3} aria-hidden="true" />}{item.label[l]}</span>
                </button>
              );
            })}
          </div>
        </div>
        <div className="cw-bar">
          <button type="button" className="cw-button" data-main="true" disabled={!changed || saving}
            onClick={() => { const next = look; leave(); void save(next); }}>
            <Check size={18} aria-hidden="true" />{t("Anziehen", "Wear it")}
          </button>
          <button type="button" className="cw-button" onClick={leave}><ArrowLeft size={18} aria-hidden="true" />{t("Zurück", "Back")}</button>
        </div>
        {pages > 1 && (
          <div className="cw-pager">
            <button type="button" className="cw-round" disabled={page === 0} onClick={() => setPage(page - 1)} aria-label={t("Vorheriges Regal", "Previous shelf")}><ChevronLeft size={20} aria-hidden="true" /></button>
            <span role="status">{t(`Regal ${page + 1} von ${pages}`, `Shelf ${page + 1} of ${pages}`)}</span>
            <button type="button" className="cw-round" disabled={page === pages - 1} onClick={() => setPage(page + 1)} aria-label={t("Nächstes Regal", "Next shelf")}><ChevronRight size={20} aria-hidden="true" /></button>
          </div>
        )}
      </div>
    </section>
  );
}
