"use client";
import { AnimatePresence, motion, useIsPresent } from "motion/react";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Check, ChevronRight, Copy, Heart, Import, Pencil, Share, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { sameCloudyLook, type CloudyLook } from "@/lib/cloudy-accessories";
import { describeLook, outfitCode, parseOutfitCode, type OutfitChange, type OutfitGallery, type SavedOutfit } from "@/lib/cloudy-gallery";
import { ClosetDialog } from "./cloudy-closet-dialog";
import { OutfitLayers } from "./cloudy-closet-figure";

type View = "list" | "save" | "detail" | "import" | "share" | "delete";
type Props = {
  animate: boolean;
  userId: string;
  initial: "list" | "save";
  look: CloudyLook;
  editing: SavedOutfit | null;
  onClose: () => void;
  onEditConflict: () => void;
  onGallery: (gallery: OutfitGallery) => void;
  onSaved: () => void;
  onPreview: (look: CloudyLook, edit?: SavedOutfit) => void;
};

const depth = { list: 0, save: 1, import: 1, detail: 1, share: 2, delete: 2 };
const slide = {
  enter: (direction: number) => ({ x: direction * 100 + "%", opacity: .5 }),
  active: { x: "0%", opacity: 1 },
  exit: (direction: number) => ({ x: -direction * 100 + "%", opacity: 0 }),
};

function GalleryPage({ children, direction, animate }: { children: ReactNode; direction: number; animate: boolean }) {
  const present = useIsPresent();
  return <motion.div className="cw-page" inert={!present} aria-hidden={!present}
    custom={direction} variants={slide} initial={animate ? "enter" : false} animate="active" exit="exit"
    transition={{ duration: animate ? .32 : 0, ease: [.22, .78, .24, 1] }}>
    {children}
  </motion.div>;
}

function Portrait({ look }: { look: CloudyLook }) {
  return <span aria-hidden className="cw-portrait" data-night={look.skin === "night" || undefined}>
    <OutfitLayers look={look} />
  </span>;
}

/** Names and favourites stay in the account. Only the catalogue choices are shared. */
export function CloudyOutfits({ onGallery, animate, userId, initial, look, editing, onClose, onEditConflict, onSaved, onPreview }: Props) {
  const de = useLanguage().language === "de";
  const l = de ? 0 : 1;
  const t = (german: string, english: string) => de ? german : english;
  const dialog = useRef<HTMLDialogElement>(null);
  const [view, setView] = useState<View>(initial);
  const [gallery, setGallery] = useState<OutfitGallery | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [selected, setSelected] = useState("");
  const [name, setName] = useState(editing?.name ?? "");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [favorites, setFavorites] = useState(false);
  const active = gallery?.outfits.find(item => item.id === selected);
  const imported = parseOutfitCode(code);
  const duplicate = gallery?.outfits.find(item => item.id !== editing?.id && sameCloudyLook(item.look, look));
  const knownImport = imported && gallery?.outfits.find(item => sameCloudyLook(item.look, imported));
  const title = {
    list: t("Meine Outfits", "My outfits"),
    save: editing ? t("Outfit bearbeiten", "Edit outfit") : t("Outfit speichern", "Save outfit"),
    detail: active?.name ?? t("Meine Outfits", "My outfits"), import: t("Outfit importieren", "Import outfit"),
    share: t("Outfit teilen", "Share outfit"), delete: t("Outfit löschen?", "Delete outfit?"),
  }[view];
  const [direction, setDirection] = useState(1);
  const navigate = (next: View) => {
    setDirection(depth[next] < depth[view] ? -1 : 1);
    setError(""); setConflict(false); setCopied(false); setCode(""); setView(next);
  };
  const reload = () => {
    if (editing) onEditConflict();
    navigate("list"); setGallery(null); setAttempt(value => value + 1);
  };

  useLayoutEffect(() => {
    const node = dialog.current!;
    node.scrollTop = 0;
    (node.querySelector<HTMLElement>(".cw-page:not([inert]) [data-start]") ?? node.querySelector("h2"))?.focus({ preventScroll: true });
  }, [view]);
  useEffect(() => {
    let live = true;
    api.getCloudyOutfits(userId).then(result => {
      if (live) { setGallery(result); onGallery(result); setError(""); }
    }).catch(() => {
      if (live) setError(de ? "Deine Outfits konnten nicht geladen werden." : "Couldn’t load your outfits.");
    });
    return () => { live = false; };
  }, [userId, attempt, de, onGallery]);

  const change = async (action: OutfitChange) => {
    if (busy) return;
    setError(""); setBusy(true);
    try {
      const result = await api.changeCloudyOutfit(userId, action);
      if (!dialog.current?.open) return;
      setGallery(result); onGallery(result);
      if (action.op === "create" || action.op === "edit") {
        toast.success(t("Outfit gespeichert.", "Outfit saved."));
        onSaved();
      } else if (action.op === "delete") {
        toast.success(t("Outfit gelöscht.", "Outfit deleted."));
        navigate("list");
      }
    } catch (reason) {
      const status = (reason as { status?: number }).status;
      setConflict(status === 409);
      setError(status === 409
        ? t("Dieses Outfit wurde inzwischen geändert oder gelöscht. Lade deine Galerie neu.", "This outfit changed or was deleted. Reload your gallery.")
        : status === 422
        ? t("Die Galerie ist voll. Lösche ein Outfit, um Platz zu schaffen.", "Your gallery is full. Delete an outfit to make room.")
        : status === 400
        ? t("Prüfe den Namen und deine Auswahl.", "Check the name and your selection.")
        : t("Speichern nicht bestätigt. Prüfe deine Galerie und versuche es erneut.", "Couldn’t confirm the change. Check your gallery and try again."));
    } finally { setBusy(false); }
  };

  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true); setError("");
    } catch {
      setCopied(false);
      dialog.current?.querySelector<HTMLInputElement>("input[readonly]")?.select();
      setError(t("Kopiere den markierten Code manuell.", "Copy the selected code manually."));
    }
  };
  const share = async (value: string) => {
    setError("");
    try { await navigator.share({ text: value }); }
    catch (e) {
      if ((e as Error).name !== "AbortError") setError(t("Kopiere den Code, um ihn zu teilen.", "Copy the code to share it."));
    }
  };
  const favorite = (item: SavedOutfit) => <button type="button" className="cw-icon cw-heart"
    aria-label={t(`Favorit „${item.name}“`, `Favourite “${item.name}”`)} aria-pressed={item.favorite} disabled={busy}
    onClick={() => void change({ op: "favorite", id: item.id, revision: item.revision, favorite: !item.favorite })}>
    <Heart aria-hidden size={21} fill={item.favorite ? "currentColor" : "none"} />
  </button>;

  const back = view === "delete" || view === "share" ? "detail" : "list";
  const trimmed = name.trim();
  const valid = trimmed.length > 0 && Array.from(trimmed).length <= 40 && !/[\p{Cc}\p{Cs}\p{Zl}\p{Zp}\u202a-\u202e\u2066-\u2069]/u.test(trimmed);
  const list = gallery?.outfits.filter(item => !favorites || item.favorite) ?? [];
  return (
    <ClosetDialog dialog={dialog} title={title} busy={busy} onClose={onClose}
      onBack={view !== "list" && view !== "save" ? () => navigate(back) : undefined}>
      <div className="cw-pages">
        <AnimatePresence initial={false} custom={direction}>
          <GalleryPage key={view} animate={animate} direction={direction}>
        {view === "list" && <>
          <div className="cw-gallery-tools">
            <button type="button" className="cw-button" disabled={busy} onClick={() => navigate("import")}>
              <Import size={18} aria-hidden />{t("Code eingeben", "Enter code")}
            </button>
            {gallery && gallery.outfits.length > 0 && <button type="button" className="cw-button" disabled={busy}
              aria-pressed={favorites} onClick={() => setFavorites(!favorites)}>
              <Heart size={17} aria-hidden fill={favorites ? "currentColor" : "none"} />{t("Favoriten", "Favourites")}
            </button>}
          </div>
          {!gallery && !error && <p role="status">{t("Outfits werden geladen …", "Loading outfits…")}</p>}
          {gallery && (list.length ? <>
            <ul className="cw-outfits">
              {list.map(item => <li key={item.id}>
                <button type="button" disabled={busy} onClick={() => { setSelected(item.id); navigate("detail"); }}>
                  <Portrait look={item.look} />
                  <span><strong dir="auto">{item.name}</strong><small>{describeLook(item.look, l)}</small></span>
                  <ChevronRight aria-hidden size={18} />
                </button>
                {favorite(item)}
              </li>)}
            </ul>
            <p className="cw-caption">{t(`${gallery.outfits.length} von ${gallery.limit} Outfits gespeichert`, `${gallery.outfits.length} of ${gallery.limit} outfits saved`)}</p>
          </> : favorites
            ? <p role="status">{t("Markiere ein Outfit mit dem Herz, damit es hier erscheint.", "Tap the heart on an outfit to see it here.")}</p>
            : <div className="cw-empty">
              <Portrait look={look} />
              <h3>{t("Dein erstes Outfit", "Your first outfit")}</h3>
              <p>{t("Speichere Cloudys Look, damit du ihn später wieder anprobieren kannst.", "Save Cloudy’s look to try it on again later.")}</p>
              <button type="button" className="cw-button cw-primary" onClick={() => navigate("save")}>{t("Outfit speichern", "Save outfit")}</button>
            </div>)}
        </>}

        {view === "save" && <form className="cw-form" onSubmit={event => {
          event.preventDefault();
          if (!gallery || duplicate || !valid || busy || conflict) return;
          void change(editing
            ? { op: "edit", id: editing.id, revision: editing.revision, name: trimmed, look }
            : { op: "create", name: trimmed, look });
        }}>
          <Portrait look={look} />
          <p className="cw-caption">{describeLook(look, l)}</p>
          {duplicate && <p role="status"><bdi>{duplicate.name}</bdi></p>}
          <label>{t("Outfitname", "Outfit name")}
            <input data-start required dir="auto" value={name} onChange={event => setName(event.target.value)} autoComplete="off"
              maxLength={80} aria-describedby="cw-name-help" aria-invalid={name.length > 0 && !valid} disabled={busy} />
          </label>
          <small id="cw-name-help">{t("Bis zu 40 Zeichen. Speichern ändert den getragenen Look nicht.", "Up to 40 characters. Saving won’t change what Cloudy wears.")}</small>
          {name.length > 0 && !valid && <p role="status">{t("Gib einen Namen mit 1 bis 40 Zeichen ohne Steuerzeichen ein.", "Enter 1 to 40 characters without control characters.")}</p>}
          <button type="submit" className="cw-button cw-primary" disabled={!gallery || !!duplicate || busy || !valid || conflict}>
            {busy ? t("Speichert …", "Saving…") : t("Speichern", "Save")}
          </button>
        </form>}

        {view === "import" && <form className="cw-form" onSubmit={e => { e.preventDefault(); if (imported) onPreview(imported); }}>
          <label>{t("Outfit-Code", "Outfit code")}
            <input data-start value={code} autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={80}
              placeholder="CT1-…" onChange={event => setCode(event.target.value)} aria-invalid={!!code && !imported} />
          </label>
          {!code && <p>{t("Füge hier einen Code aus einem anderen Kleiderschrank ein.", "Paste a code shared from another wardrobe.")}</p>}
          {code && !imported && <p role="status">{t("Der Code ist unvollständig oder ungültig.", "The code is incomplete or invalid.")}</p>}
          {imported && <><Portrait look={imported} /><p className="cw-caption" role="status">{knownImport ? <bdi>{knownImport.name}</bdi> : describeLook(imported, l)}</p></>}
          <button type="submit" className="cw-button cw-primary" disabled={!imported}>{t("Anprobieren", "Try on")}</button>
        </form>}

        {active && view === "detail" && <>
          <Portrait look={active.look} />
          <p className="cw-caption">{describeLook(active.look, l)}</p>
          <div className="cw-detail-actions">
            <button type="button" className="cw-button cw-primary" onClick={() => onPreview(active.look)}>{t("Anprobieren", "Try on")}</button>
            <button type="button" className="cw-button" onClick={() => onPreview(active.look, active)}><Pencil size={17} aria-hidden />{t("Bearbeiten", "Edit")}</button>
            <button type="button" className="cw-button" onClick={() => navigate("share")}><Share size={17} aria-hidden />{t("Teilen", "Share")}</button>
            <button type="button" className="cw-button cw-danger" onClick={() => navigate("delete")}><Trash2 size={17} aria-hidden />{t("Löschen", "Delete")}</button>
          </div>
        </>}

        {active && view === "share" && <div className="cw-form">
          <Portrait look={active.look} />
          <label>{t("Outfit-Code", "Outfit code")}<input readOnly value={outfitCode(active.look)} onFocus={e => e.currentTarget.select()} /></label>
          <p>{t("Der Code enthält nur die ausgewählten Teile. Andere können ihn unter „Meine Outfits“ eingeben.", "The code contains only the items. Others can enter it under “My outfits”.")}</p>
          <button type="button" className="cw-button cw-primary" onClick={() => void copy(outfitCode(active.look))}>
            {copied ? <Check size={18} aria-hidden /> : <Copy size={18} aria-hidden />}
            <span aria-live="polite">{copied ? t("Code kopiert", "Code copied") : t("Code kopieren", "Copy code")}</span>
          </button>
          {typeof navigator !== "undefined" && typeof navigator.share === "function" &&
            <button type="button" className="cw-button" onClick={() => void share(outfitCode(active.look))}><Share size={18} aria-hidden />{t("Teilen …", "Share…")}</button>}
        </div>}

        {active && view === "delete" && <>
          <p>{t(`„${active.name}“ wird aus deiner Galerie gelöscht. Cloudy behält, was er gerade trägt.`, `“${active.name}” will be deleted from your gallery. Cloudy will keep wearing his current look.`)}</p>
          <div className="cw-gallery-tools">
            <button type="button" data-start className="cw-button" disabled={busy} onClick={() => navigate("detail")}>{t("Abbrechen", "Cancel")}</button>
            <button type="button" className="cw-button cw-danger" disabled={busy || conflict} onClick={() => void change({ op: "delete", id: active.id, revision: active.revision })}>
              {busy ? t("Löscht …", "Deleting…") : t("Outfit löschen", "Delete outfit")}
            </button>
          </div>
        </>}
        {error && <div role="alert" className="cw-error">
          <p>{error}</p>
          {(conflict || (view === "list" && !gallery)) &&
            <button type="button" className="cw-button" onClick={reload}>{t("Neu laden", "Reload")}</button>}
        </div>}
          </GalleryPage>
        </AnimatePresence>
      </div>
    </ClosetDialog>
  );
}
