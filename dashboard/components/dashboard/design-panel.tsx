"use client";
import { useDashboardConfirmation } from "@/components/dashboard/dashboard-confirmation";
import { DashboardHeadingContent, DashboardPrimaryAction } from "@/components/dashboard/dashboard-page-header";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Check,
  Crown,
  Eye,
  Image as ImageIcon,
  Info,
  Layers,
  Loader2,
  Lock,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
  Type,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { BRAND_LOGO } from "@/lib/brand";
import {
  DEFAULT_NAME_STYLE,
  DESIGN_FONTS,
  normalizeNameStyle,
  namePreviewStyle,
  renderProfileName,
  type GuildDesign,
  type NameStyle,
} from "@/lib/guild-design";
import { WebsiteSelect } from "@/components/ui/website-select";
import { FleetDialog } from "./fleet-dialog";
import { DesignStylePicker } from "./design-style-picker";
import { DesignColorPicker } from "./design-color-picker";
import { CloudyFace } from "@/components/cloudy/cloudy-face";

type ImageDraft = string | null | undefined;
type SaveScope = "all" | "bio" | "style" | "logo";
const count = (text: string) => Array.from(text).length;
const limitText = (text: string, limit: number) =>
  Array.from(text).slice(0, limit).join("");

async function uploadDesignImage(guildId: string, field: "avatar" | "banner", image: string) {
  const comma = image.indexOf(",");
  const type = image.slice(5, image.indexOf(";"));
  const encoded = image.slice(comma + 1);
  const padding = encoded.endsWith("==") ? 2 : encoded.endsWith("=") ? 1 : 0;
  const size = encoded.length / 4 * 3 - padding;
  const upload_id = crypto.randomUUID();
  const chunkSize = 3 * 1024 * 1024; // Base64 characters: 2.25 MiB of image data.
  for (let offset = 0, index = 0; offset < encoded.length; offset += chunkSize, index++) {
    await api.designImageChunk(guildId, {
      upload_id, field, type, size, index, chunk: encoded.slice(offset, offset + chunkSize),
    });
  }
  return { upload_id };
}

function ImageField({
  title,
  value,
  current,
  disabled,
  onChange,
  maxBytes,
}: {
  title: string;
  value: ImageDraft;
  current: string | null;
  disabled: boolean;
  onChange: (value: ImageDraft) => void;
  maxBytes: number;
}) {
  const input = useRef<HTMLInputElement>(null);
  const reader = useRef<FileReader | null>(null);
  const latestChange = useRef(onChange);
  latestChange.current = onChange;
  useEffect(() => () => reader.current?.abort(), []);
  const image = value === undefined ? current : value;
  const choose = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (
      !["image/png", "image/jpeg", "image/gif", "image/webp"].includes(
        file.type,
      )
    )
      return toast.error("Bitte wähle PNG, JPEG, GIF oder WebP.");
    if (!file.size || file.size > maxBytes)
      return toast.error(
        `Bitte wähle ein Bild bis ${Math.floor(maxBytes / 1024 / 1024)} MB.`,
      );
    reader.current?.abort();
    const next = new FileReader();
    reader.current = next;
    next.onload = () => latestChange.current(String(next.result));
    next.onerror = () => toast.error("Das Bild konnte nicht gelesen werden.");
    next.readAsDataURL(file);
  };
  return (
    <div className="ct-design-image-field">
      <div className="ct-design-image-summary">
        {image ? (
          <img src={image} alt={`${title}: Vorschau`} />
        ) : (
          <span>
            <ImageIcon size={23} />
          </span>
        )}
        <p>
          {image
            ? value === undefined
              ? "Aktuelles Serverbild"
              : "Neues Bild im Entwurf"
            : value === null
              ? "Wird beim Speichern entfernt"
              : "Kein eigenes Serverbild gesetzt"}
        </p>
      </div>
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/gif,image/webp"
        disabled={disabled}
        onChange={choose}
        className="hidden"
        aria-label={`${title} hochladen`}
      />
      <div className="ct-design-actions">
        <button
          type="button"
          disabled={disabled}
          className="cloudtix-workspace-action is-secondary"
          onClick={() => input.current?.click()}
        >
          <Upload size={14} />
          Bild wählen
        </button>
        {image && (
          <button
            type="button"
            disabled={disabled}
            className="cloudtix-workspace-action is-secondary"
            onClick={() => onChange(null)}
          >
            <X size={14} />
            Entfernen
          </button>
        )}
        {value !== undefined && (
          <button
            type="button"
            disabled={disabled}
            className="ct-design-text-button"
            onClick={() => onChange(undefined)}
          >
            Entwurf verwerfen
          </button>
        )}
      </div>
      <p className="ct-design-hint">
        PNG, JPEG, GIF oder WebP · bis {Math.floor(maxBytes / 1024 / 1024)} MB
      </p>
    </div>
  );
}

export function DesignPanel({ guildId }: { guildId: string }) {
  const ask = useDashboardConfirmation();
  const [data, setData] = useState<GuildDesign | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [nickname, setNickname] = useState("");
  const [bio, setBio] = useState("");
  const [avatar, setAvatar] = useState<ImageDraft>(undefined);
  const [banner, setBanner] = useState<ImageDraft>(undefined);
  const [style, setStyle] = useState<NameStyle>({ ...DEFAULT_NAME_STYLE });
  const [logosOpen, setLogosOpen] = useState(false);
  const [previewMode, setPreviewMode] = useState<"profile" | "message">(
    "profile",
  );
  const revision = useRef(0);
  const action = useRef(false);
  const invalidateRequests = useCallback(() => {
    ++revision.current;
  }, []);
  const loadDraft = useCallback((response: GuildDesign) => {
    setData(response);
    setNickname(response.editable_nickname ?? response.current?.nickname ?? "");
    setBio(response.bio || "");
    setStyle(normalizeNameStyle(response.display_name_style));
    setAvatar(undefined);
    setBanner(undefined);
  }, []);
  const load = useCallback(async () => {
    const request = ++revision.current;
    setLoading(true);
    setError("");
    try {
      const response = await api.design(guildId);
      if (revision.current === request) loadDraft(response);
    } catch (err: any) {
      if (revision.current === request)
        setError(err?.message || "Das Design konnte nicht geladen werden.");
    } finally {
      if (revision.current === request) setLoading(false);
    }
  }, [guildId, loadDraft]);
  useEffect(() => {
    action.current = false;
    setBusy("");
    setLogosOpen(false);
    void load();
    return invalidateRequests;
  }, [load, invalidateRequests]);

  const nameDirty =
    nickname.trim() !==
    (data?.editable_nickname ?? data?.current.nickname ?? "").trim();
  const bioDirty = bio !== (data?.bio || "");
  const styleDirty =
    JSON.stringify(style) !==
    JSON.stringify(normalizeNameStyle(data?.display_name_style));
  const dirty =
    nameDirty ||
    bioDirty ||
    styleDirty ||
    avatar !== undefined ||
    banner !== undefined;
  useEffect(() => {
    if (!dirty) return;
    const guard = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [dirty]);
  const locked =
    data?.guild_id !== guildId ||
    !data?.premium ||
    !data?.may_edit ||
    Boolean(busy);

  const save = async (scope: SaveScope, logoId?: string) => {
    if (locked || action.current || !data) return;
    const payload: Record<string, unknown> = {};
    if ((scope === "all" || scope === "style") && nameDirty)
      payload.nickname = nickname;
    if (scope === "all") {
      if (avatar !== undefined) payload.avatar = avatar;
      if (banner !== undefined) payload.banner = banner;
    }
    if (scope === "bio" || (scope === "all" && bioDirty)) payload.bio = bio;
    if (scope === "style" || (scope === "all" && styleDirty))
      payload.display_name_style = style;
    if (scope === "logo") payload.logo_id = logoId;
    if (!Object.keys(payload).length) return;
    action.current = true;
    setBusy(scope === "logo" ? `logo-${logoId}` : scope);
    const request = revision.current;
    try {
      if (data.limits.image_bytes > 8 * 1024 * 1024) {
        for (const field of ["avatar", "banner"] as const) {
          if (typeof payload[field] === "string" && (payload[field] as string).startsWith("data:")) {
            payload[field] = await uploadDesignImage(guildId, field, payload[field] as string);
            if (revision.current !== request) return;
          }
        }
      }
      const response: GuildDesign = await api.designSave(guildId, payload);
      if (revision.current !== request) return;
      if (scope === "all") loadDraft(response);
      else {
        setData(response);
        if (scope === "bio") setBio(response.bio || "");
        if (scope === "style") {
          setNickname(response.editable_nickname);
          setStyle(normalizeNameStyle(response.display_name_style));
        }
        if (scope === "logo") setAvatar(undefined);
      }
      toast.success(
        scope === "bio"
          ? "Guild-Bio gespeichert."
          : scope === "style"
            ? "Schriftstil gespeichert."
            : scope === "logo"
              ? "Logo ausgerüstet."
              : "Serverprofil gespeichert.",
      );
    } catch (err: any) {
      if (revision.current === request)
        toast.error(
          err?.message || "Das Design konnte nicht gespeichert werden.",
        );
    } finally {
      if (revision.current === request) {
        action.current = false;
        setBusy("");
      }
    }
  };
  const reset = async () => {
    if (locked || action.current) return;
    if (
      !await ask({
        title: { de: "Design zurücksetzen?", en: "Reset design?" },
        message: {
          de: "CloudTIX setzt Anzeigename, Profilbild, Banner, Beschreibung und Schriftstil auf diesem Server zurück. Ungespeicherte Änderungen gehen verloren.",
          en: "CloudTIX will reset the display name, profile picture, banner, bio and type style on this server. You’ll lose unsaved changes.",
        },
        confirmLabel: { de: "Zurücksetzen", en: "Reset" },
        destructive: true,
      })
    )
      return;
    action.current = true;
    setBusy("reset");
    const request = revision.current;
    try {
      const response = await api.designReset(guildId);
      if (revision.current === request) {
        loadDraft(response);
        toast.success("Standardprofil wiederhergestellt.");
      }
    } catch (err: any) {
      if (revision.current === request)
        toast.error(err?.message || "Zurücksetzen fehlgeschlagen.");
    } finally {
      if (revision.current === request) {
        action.current = false;
        setBusy("");
      }
    }
  };

  if (loading || (data && data.guild_id !== guildId && !error))
    return (
      <div
        className="cloudtix-settings-card flex items-center gap-3"
        role="status"
      >
        <Loader2 size={18} className="animate-spin" />
        Design wird geladen …
      </div>
    );
  if (error || !data)
    return (
      <section className="cloudtix-settings-card" role="alert">
        <h2>Design nicht erreichbar</h2>
        <p>{error || "Das aktuelle Serverprofil ist nicht verfügbar."}</p>
        <button
          type="button"
          className="cloudtix-workspace-action mt-4"
          onClick={() => void load()}
        >
          Erneut laden
        </button>
      </section>
    );
  const baseName = nickname.trim() || data.current.name || "CloudTIX";
  const discordName = renderProfileName(baseName, style.font);
  const name = style.preview_font === "standard" ? discordName : baseName;
  const effects = [
    { value: "solid", label: "Einfarbig" },
    { value: "gradient", label: "Farbverlauf" },
    { value: "neon", label: "Neon" },
    { value: "toon", label: "Toon" },
    { value: "pop", label: "Pop" },
    { value: "glow", label: "Leuchten" },
  ];
  const profileAvatar =
    avatar === undefined
      ? data.current.avatar || BRAND_LOGO
      : avatar || data.current.global_avatar || BRAND_LOGO;
  const profileBanner = banner === undefined ? data.current.banner : banner;
  const equipped = data.logos?.find((logo) => logo.id === data.logo_id);
  const nameStyle = namePreviewStyle(style);
  const profileName = (
    <div className="cloudtix-design-profile-name">
      <h3 className="theme-filter-reset" style={nameStyle}>{name}</h3>
      <span>APP</span>
    </div>
  );
  const spin = (scope: string) =>
    busy === scope ? (
      <Loader2 size={14} className="animate-spin" />
    ) : (
      <Save size={14} />
    );
  return (
    <div className="cloudtix-settings-page ct-design-page">
      <header className="cloudtix-settings-heading">
        <DashboardHeadingContent><div>
          <p className="cloudtix-workspace-eyebrow">DEIN SERVER. DEIN STIL.</p>
          <h1>Design</h1>
          <p>
            Gestalte Name, Logo, Banner und Guild-Bio von CloudTIX für deinen
            Server.
          </p>
        </div></DashboardHeadingContent>
        <DashboardPrimaryAction><button
          type="button"
          className="cloudtix-workspace-action"
          disabled={locked || !dirty}
          onClick={() => void save("all")}
        >
          {spin("all")}Alles speichern
        </button></DashboardPrimaryAction>
      </header>
      {data.premium && !data.may_edit && (
        <div className="cloudtix-settings-running">
          <Lock size={17} />
          <p>Das Design darf hier nur der Server-Inhaber ändern.</p>
        </div>
      )}
      {data.premium && data.may_edit && !data.permissions.ok && (
        <div role="alert" className="cloudtix-settings-warning">
          <strong>Der Anzeigename kann hier nicht geändert werden.</strong>
          <p>{data.permissions.detail}</p>
        </div>
      )}
      <div className="ct-design-access" data-premium-locked={!data.premium}>
        <fieldset
          ref={(element) => {
            element?.toggleAttribute("inert", !data.premium);
          }}
          className="ct-design-editor"
          disabled={!data.premium}
          aria-label="Serverdesign einstellen"
          aria-hidden={!data.premium || undefined}
        >
          <div className="cloudtix-design-layout">
            <div className="ct-design-sections">
              <section className="cloudtix-settings-card">
                <div className="cloudtix-settings-card-title">
                  <span>
                    <Sparkles size={18} />
                  </span>
                  <div>
                    <h2>Anzeigename</h2>
                    <p>Ein eigener Name für deine Community.</p>
                  </div>
                </div>
                <label
                  htmlFor="ct-design-name"
                  className="cloudtix-settings-field-label"
                >
                  Bot-Name auf diesem Server
                </label>
                <input
                  id="ct-design-name"
                  className="ct-design-input"
                  disabled={locked}
                  value={nickname}
                  maxLength={data.limits.nickname * 2}
                  onChange={(event) =>
                    setNickname(limitText(event.target.value, data.limits.nickname))
                  }
                  placeholder={data.current.name || "CloudTIX"}
                />
                <div className="ct-design-field-footer">
                  <p>Leer lassen für den normalen Bot-Namen.</p>
                  <span>
                    {count(nickname)}/{data.limits.nickname}
                  </span>
                </div>
              </section>
              <section className="cloudtix-settings-card">
                <div className="cloudtix-settings-card-title">
                  <span>
                    <ImageIcon size={18} />
                  </span>
                  <div>
                    <h2>Bot-Logo</h2>
                    <p>
                      Lade ein eigenes Profilbild hoch oder wähle aus unserer
                      Sammlung.
                    </p>
                  </div>
                </div>
                <ImageField
                  key={`${guildId}-avatar`}
                  title="Bot-Logo"
                  value={avatar}
                  current={data.current.guild_avatar}
                  disabled={locked}
                  onChange={setAvatar}
                  maxBytes={data.limits.image_bytes}
                />
              </section>
              <section className="cloudtix-settings-card">
                <div className="cloudtix-settings-card-title">
                  <span>
                    <ImageIcon size={18} />
                  </span>
                  <div>
                    <h2>Bot-Banner</h2>
                    <p>Das breite Bild hinter deinem Serverprofil.</p>
                  </div>
                </div>
                <ImageField
                  key={`${guildId}-banner`}
                  title="Bot-Banner"
                  value={banner}
                  current={data.current.banner}
                  disabled={locked}
                  onChange={setBanner}
                  maxBytes={data.limits.image_bytes}
                />
              </section>
              <section className="cloudtix-settings-card">
                <div className="cloudtix-settings-card-title">
                  <span>
                    <Layers size={18} />
                  </span>
                  <div>
                    <h2>Logo-Sammlung</h2>
                    <p>CloudTIX-Logos, direkt für deinen Server ausrüsten.</p>
                  </div>
                </div>
                <div className="ct-design-collection-summary">
                  {equipped ? (
                    <>
                      <img src={equipped.url} alt="Aktives Sammlungslogo" />
                      <div>
                        <strong>{equipped.name}</strong>
                        <small>
                          STANDARD
                          {avatar !== undefined ? " · Bildentwurf vorhanden" : ""}
                        </small>
                      </div>
                    </>
                  ) : (
                    <p>Kein Sammlungslogo aktiv</p>
                  )}
                  <button
                    type="button"
                    className="cloudtix-workspace-action is-secondary"
                    disabled={Boolean(busy)}
                    onClick={() => setLogosOpen(true)}
                  >
                    <Layers size={14} />
                    Sammlung öffnen
                  </button>
                </div>
              </section>
              <section className="cloudtix-settings-card">
                <div className="cloudtix-settings-card-title">
                  <span>
                    <BookOpen size={18} />
                  </span>
                  <div>
                    <h2>Guild-Bio</h2>
                    <p>Die Beschreibung im Bot-Profil, nur auf diesem Server.</p>
                  </div>
                </div>
                <label
                  htmlFor="ct-design-bio"
                  className="cloudtix-settings-field-label"
                >
                  Deine Bio · maximal {data.limits.bio} Zeichen
                </label>
                <textarea
                  id="ct-design-bio"
                  className="ct-design-input ct-design-bio"
                  rows={4}
                  value={bio}
                  disabled={locked}
                  maxLength={data.limits.bio * 2}
                  onChange={(event) =>
                    setBio(limitText(event.target.value, data.limits.bio))
                  }
                  placeholder="Erzähle kurz, was CloudTIX für deine Community macht …"
                />
                <div className="ct-design-field-footer">
                  <span aria-live="polite">
                    {count(bio)}/{data.limits.bio}
                  </span>
                  <button
                    type="button"
                    className="cloudtix-workspace-action is-secondary"
                    disabled={locked || !bioDirty}
                    onClick={() => void save("bio")}
                  >
                    {spin("bio")}Bio speichern
                  </button>
                </div>
              </section>
              <section className="cloudtix-settings-card">
                <div className="cloudtix-settings-card-title">
                  <span>
                    <Type size={18} />
                  </span>
                  <div>
                    <h2>Schriftstil</h2>
                    <p>Schriftarten, Effekte und eigene Farben für deine Profil-Vorschau.</p>
                  </div>
                </div>
                <div className="ct-design-style-fields">
                  <div>
                    <span className="cloudtix-settings-field-label">Schriftart</span>
                    <DesignStylePicker label="Schriftart" value={style.preview_font} disabled={locked}
                      options={DESIGN_FONTS.map(font => ({ value: font.value, label: font.label,
                        sample: <span data-no-translate style={{ fontFamily: font.family, fontWeight: font.weight }}>{font.label}</span> }))}
                      onChange={value => setStyle(current => ({ ...current, preview_font: value as NameStyle["preview_font"] }))} />
                  </div>
                  <div>
                    <span className="cloudtix-settings-field-label">Effekt</span>
                    <DesignStylePicker label="Effekt" value={style.effect} disabled={locked}
                      options={effects.map(effect => ({ ...effect,
                        sample: <span className="ct-design-effect-option"><b className="theme-filter-reset" aria-hidden="true"
                          style={namePreviewStyle({ ...style, effect: effect.value as NameStyle["effect"], color: style.color || "#F2F2F2" })}>Aa</b>{effect.label}</span> }))}
                      onChange={value => setStyle(current => ({ ...current, effect: value as NameStyle["effect"] }))} />
                  </div>
                </div>
                <div className="ct-design-style-colors" data-gradient={style.effect === "gradient"}>
                  <div>
                    <span className="cloudtix-settings-field-label">{style.effect === "gradient" ? "Erste Farbe" : "Farbe"}</span>
                    <DesignColorPicker label={style.effect === "gradient" ? "Erste Farbe" : "Farbe"} disabled={locked} value={style.color}
                      onChange={color => setStyle(current => ({ ...current, color }))} />
                  </div>
                  {style.effect === "gradient" && <div>
                    <span className="cloudtix-settings-field-label">Zweite Farbe · Verlauf</span>
                    <DesignColorPicker label="Zweite Farbe" disabled={locked} value={style.secondary_color} allowNone={false}
                      onChange={color => setStyle(current => ({ ...current, secondary_color: color || "#FFFFFF" }))} />
                  </div>}
                </div>
                <p className="cloudtix-settings-field-label ct-design-preview-label">Vorschau</p>
                <div className="ct-design-name-sample" data-no-translate data-theme-fixed="dark">
                  <strong style={nameStyle}>{name}</strong>
                </div>
                <p className="ct-design-hint">Schriftarten, Farbe und Effekte gestalten deine Dashboard-Vorschau. Das Namensformat unten bestimmt den Namen, den Discord anzeigt.</p>
                <details className="ct-design-discord-format">
                  <summary>Namensformat in Discord</summary>
                  <label>
                    <span className="cloudtix-settings-field-label">Discord-Name</span>
                    <WebsiteSelect disabled={locked} value={style.font} aria-label="Namensformat in Discord"
                      onChange={event => setStyle(current => ({ ...current, font: event.target.value as NameStyle["font"] }))}>
                      <option value="standard">Standard</option><option value="bold">Fett · Sans</option>
                      <option value="serif">Fett · Serif</option><option value="script">Schreibschrift</option>
                      <option value="monospace">Monospace</option>
                    </WebsiteSelect>
                  </label>
                  <p className="ct-design-discord-name" data-no-translate>{discordName}</p>
                </details>
                <div className="ct-design-actions ct-design-actions-end">
                  <button
                    type="button"
                    className="ct-design-text-button"
                    disabled={locked}
                    onClick={() => setStyle({ ...DEFAULT_NAME_STYLE })}
                  >
                    <RotateCcw size={13} />
                    Stil zurücksetzen
                  </button>
                  <button
                    type="button"
                    className="cloudtix-workspace-action is-secondary"
                    disabled={locked || (!styleDirty && !nameDirty)}
                    onClick={() => void save("style")}
                  >
                    {spin("style")}Stil speichern
                  </button>
                </div>
              </section>
              <section className="cloudtix-settings-card">
                <div className="cloudtix-design-draft-state">
                  <span
                    className={`cloudtix-settings-badge ${dirty ? "has-changes" : ""}`}
                  >
                    {dirty ? "Ungespeicherte Änderungen" : "Profil ist aktuell"}
                  </span>
                  {dirty && (
                    <button
                      type="button"
                      className="ct-design-text-button"
                      disabled={Boolean(busy)}
                      onClick={() => loadDraft(data)}
                    >
                      Entwurf verwerfen
                    </button>
                  )}
                </div>
                <p className="ct-design-hint">
                  Dieses Profil gilt nur für {data.guild_name || "diesen Server"}.
                </p>
                {data.deviates.abweichung && (
                  <button
                    type="button"
                    className="cloudtix-workspace-action is-secondary mt-4"
                    disabled={locked}
                    onClick={() => void reset()}
                  >
                    {busy === "reset" ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <RotateCcw size={14} />
                    )}
                    Standardprofil wiederherstellen
                  </button>
                )}
              </section>
            </div>
            <aside className="cloudtix-settings-card cloudtix-design-preview">
              <div className="cloudtix-settings-card-title">
                <span>
                  <Eye size={18} />
                </span>
                <div>
                  <h2>Live-Vorschau</h2>
                  <p>Dein Entwurf für {data.guild_name || "deine Community"}.</p>
                </div>
              </div>
              <nav className="cloudtix-settings-tabs" aria-label="Profilvorschau">
                <button
                  type="button"
                  aria-pressed={previewMode === "profile"}
                  onClick={() => setPreviewMode("profile")}
                >
                  Profil
                </button>
                <button
                  type="button"
                  aria-pressed={previewMode === "message"}
                  onClick={() => setPreviewMode("message")}
                >
                  Nachricht
                </button>
              </nav>
              {previewMode === "profile" ? (
                <div className="cloudtix-design-profile" data-no-translate data-theme-fixed="dark">
                  <div className="cloudtix-design-profile-banner">
                    {profileBanner ? (
                      <img
                        src={profileBanner}
                        alt="Server-Banner in der Vorschau"
                      />
                    ) : (
                      <div className="cloudtix-design-banner-placeholder">
                        <ImageIcon size={26} />
                        <span>Dein Server-Banner</span>
                      </div>
                    )}
                  </div>
                  <div className="cloudtix-design-profile-content">
                    <img
                      src={profileAvatar}
                      alt="Profilbild in der Vorschau"
                      className="cloudtix-design-profile-avatar"
                    />
                    <span
                      className="cloudtix-design-profile-online"
                      title="Vorschau"
                    />
                    {profileName}
                    <p>{data.guild_name}</p>
                    <div className="cloudtix-design-profile-about">
                      <small>ÜBER MICH</small>
                      <p className="ct-design-bio-preview">
                        {bio || "Keine Guild-Bio gesetzt."}
                      </p>
                      <div>
                        <ShieldCheck size={14} />
                        <span>CloudTIX · Serverprofil</span>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="cloudtix-design-message" data-no-translate data-theme-fixed="dark">
                  <img src={profileAvatar} alt="" />
                  <div>
                    {profileName}
                    <small>Heute um 12:00 Uhr</small>
                    <p>
                      Willkommen in unserer Community! Schön, dass du dabei bist.
                    </p>
                    <div className="cloudtix-design-message-embed">
                      <strong>Dein Server. Dein Stil.</strong>
                      <p>
                        So erscheint CloudTIX mit deinem Profil auf diesem Server.
                      </p>
                    </div>
                  </div>
                </div>
              )}
              <p className="cloudtix-design-preview-note">
                <Info size={14} />
                Name, Logo, Banner und Bio werden nach dem Speichern übernommen.
                Farben und Effekte sind eine Vorschau im Dashboard.
              </p>
            </aside>
          </div>
        </fieldset>
        {!data.premium && (
          <div className="ct-design-premium-overlay">
            <section
              className="ct-design-premium-card"
              aria-labelledby="ct-design-premium-title"
            >
              <div className="ct-design-premium-cloudy">
                <CloudyFace
                  happy
                  action="proud"
                  accessories={{
                    hat: "crown",
                    outfit: "none",
                    bow: false,
                    glasses: false,
                  }}
                />
              </div>
              <span className="ct-design-premium-badge">
                <Crown size={14} /> Nur mit Premium
              </span>
              <h2 id="ct-design-premium-title">Dein Server. Dein Design.</h2>
              <p>
                Gib CloudTIX einen eigenen Namen, ein Logo, einen Banner und
                eine Guild-Bio. Mit Premium kannst du dein Serverprofil hier
                gestalten.
              </p>
              <Link
                href={`/dashboard/guild/${guildId}/premium`}
                className="cloudtix-workspace-action"
              >
                Premium öffnen <ArrowRight size={15} />
              </Link>
            </section>
          </div>
        )}
      </div>
      {logosOpen && (
        <FleetDialog
          labelledBy="ct-design-logos-title"
          onClose={() => {
            if (!busy) setLogosOpen(false);
          }}
        >
          <div className="ct-design-collection-dialog">
            <header>
              <div>
                <h2 id="ct-design-logos-title">Logo-Sammlung</h2>
                <p>Wähle ein CloudTIX-Logo für deinen Server.</p>
              </div>
              <button
                type="button"
                disabled={Boolean(busy)}
                aria-label="Logo-Sammlung schließen"
                onClick={() => setLogosOpen(false)}
              >
                <X size={20} />
              </button>
            </header>
            <p className="cloudtix-settings-field-label">STANDARD</p>
            <div className="ct-design-logo-grid">
              {data.logos.map((logo) => (
                <article key={logo.id}>
                  <img src={logo.url} alt={`CloudTIX ${logo.name}`} />
                  <h3>{logo.name}</h3>
                  <button
                    type="button"
                    className="cloudtix-workspace-action"
                    disabled={locked || data.logo_id === logo.id}
                    onClick={() => void save("logo", logo.id)}
                  >
                    {busy === `logo-${logo.id}` ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : data.logo_id === logo.id ? (
                      <Check size={14} />
                    ) : null}
                    {data.logo_id === logo.id ? "Ausgerüstet" : "Ausrüsten"}
                  </button>
                </article>
              ))}
            </div>
            {!data.premium && (
              <p className="ct-design-hint">
                Zum Ausrüsten wird Premium benötigt.
              </p>
            )}
            <p className="ct-design-hint">
              Ausrüsten ersetzt das Profilbild auf diesem Server. Ein gewählter
              Bildentwurf wird dabei verworfen.
            </p>
          </div>
        </FleetDialog>
      )}
    </div>
  );
}
