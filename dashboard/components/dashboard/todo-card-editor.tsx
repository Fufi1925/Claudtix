"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Check, Lock, Plus, Trash2, X } from "lucide-react";
import { EmojiText } from "./emoji-field";
import { ComposeMessagePreview } from "./compose-message-preview";

export type TaskBlock = {
  type:
    | "text"
    | "divider"
    | "image"
    | "buttons"
    | "section"
    | "file"
    | "status"
    | "done";
  text?: string;
  url?: string;
  label?: string;
  buttons?: { label: string; url: string }[];
};
export type TaskCard = {
  kind: "embed" | "v2";
  embed?: {
    title?: string;
    description?: string;
    thumbnail?: string;
    image?: string;
    footer_text?: string;
    fields?: { name: string; value: string; inline?: boolean }[];
  };
  blocks?: TaskBlock[];
  footer?: string;
};
export function defaultTaskCard(kind: "embed" | "v2" = "embed"): TaskCard {
  return kind === "embed"
    ? {
        kind,
        embed: {
          title: "{title}",
          description: "{description}",
          footer_text: "CloudTIX · To-do",
          fields: [],
        },
      }
    : {
        kind,
        blocks: [
          { type: "text", text: "## {title}" },
          { type: "text", text: "{description}\n\nAngelegt von {author}" },
          { type: "divider" },
          { type: "status" },
          { type: "divider" },
          { type: "done" },
        ],
        footer: "CloudTIX · To-do",
      };
}
const VARIABLES = [
  ["{title}", "Aufgabentitel", "Regelwerk überarbeiten"],
  ["{description}", "Beschreibung", "Die Kapitel 3 und 4 zusammenfassen."],
  ["{task}", "Aufgabentext", "Die Kapitel 3 und 4 zusammenfassen."],
  ["{author}", "Ersteller als Erwähnung", "@Max"],
  ["{creator}", "Name des Erstellers", "Max"],
  ["{department}", "Zugewiesene Abteilung", "@Support"],
  ["{status}", "Aufgabenstatus", "Offen"],
  ["{guild}", "Servername", "CloudTIX Support"],
  ["{guild.id}", "Server-ID", "123456789012345678"],
  [
    "{guild.icon}",
    "Server-Icon für ein Bildfeld",
    "https://cdn.discordapp.com/embed/avatars/0.png",
  ],
  ["{memberCount}", "Mitgliederzahl", "171"],
];
function sample(value: string = "") {
  return value.replace(
    /\{[A-Za-z.]+\}/g,
    (key) => VARIABLES.find((item) => item[0] === key)?.[2] || key,
  );
}
export function TaskCardPreview({
  card,
  color,
}: {
  card: TaskCard;
  color: string;
}) {
  const embed = card.embed || {};
  const fields = [
    ...(embed.fields || []).map((field) => ({
      ...field,
      name: sample(field.name),
      value: sample(field.value),
    })),
    { name: "Status", value: "Offen" },
    { name: "Abteilung", value: "@Support" },
    { name: "Erstellt von", value: "@Max" },
  ];
  type PreviewBlock = {
    type: string;
    text?: string;
    url?: string;
    buttons?: { label: string; url: string }[];
  };
  const blocks: PreviewBlock[] = (card.blocks || []).flatMap<PreviewBlock>(
    (block) => {
      if (block.type === "status")
        return [
          {
            type: "text",
            text: "**Offen**\nAbteilung: @Support\nErstellt von: @Max",
          },
        ];
      if (block.type === "done") return [{ type: "todo-done" }];
      if (block.type === "section")
        return [{ ...block, text: sample(block.text), url: sample(block.url) }];
      if (block.type === "file")
        return [
          {
            type: "text",
            text: `${sample(block.label || "Datei öffnen")} · ${block.url}`,
          },
        ];
      return [
        {
          ...block,
          text: sample(block.text),
          url: sample(block.url),
          buttons: block.buttons?.map((button) => ({
            ...button,
            label: sample(button.label),
          })),
        },
      ];
    },
  );
  if (card.kind === "v2" && card.footer)
    blocks.push({ type: "text", text: `-# ${sample(card.footer)}` });
  return (
    <>
      <ComposeMessagePreview
        payload={{
          task_preview: true,
          kind: card.kind,
          color,
          blocks,
          embed: {
            ...embed,
            title: sample(embed.title),
            description: sample(embed.description),
            image: sample(embed.image),
            thumbnail: sample(embed.thumbnail),
            footer_text: sample(embed.footer_text),
            fields,
            color,
          },
        }}
      />
      {card.kind === "embed" && (
        <span className="ct-todo-preview-button">
          <Check size={14} />
          Erledigt
        </span>
      )}
    </>
  );
}
const LABELS: Record<TaskBlock["type"], string> = {
  text: "Text",
  divider: "Trenner",
  image: "Media Gallery",
  buttons: "Link-Knöpfe",
  section: "Sektion",
  file: "Datei-Link",
  status: "Status und zugewiesene Rollen",
  done: "Erledigt-Knopf",
};
export function TaskCardEditor({
  initial,
  color,
  onApply,
  onClose,
}: {
  initial: TaskCard;
  color: string;
  onApply: (card: TaskCard, color: string) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [card, setCard] = useState<TaskCard>(() =>
    JSON.parse(JSON.stringify(initial)),
  );
  const [accent, setAccent] = useState(color);
  const [tab, setTab] = useState<"design" | "templates">("design");
  const [query, setQuery] = useState("");
  const [problem, setProblem] = useState("");
  const lastField = useRef<{
    node: HTMLInputElement | HTMLTextAreaElement | HTMLDivElement;
    update: (text: string) => void;
  } | null>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  const field = (
    value: string,
    update: (text: string) => void,
    label: string,
    maxLength = 2000,
    multiline = false,
  ) => {
    const props = {
      value,
      maxLength,
      "aria-label": label,
      onChange: (
        event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
      ) => update(event.target.value),
      onFocus: (
        event: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>,
      ) => {
        lastField.current = { node: event.target, update };
      },
    };
    return (
      <label className="ct-card-editor-field">
        {label}
        {label.includes("URL") ? <input {...props} type="url" /> : <EmojiText
          inputLabel={label} value={value} onChange={update} limit={maxLength}
          rows={multiline ? 4 : undefined} onFocus={props.onFocus} /> }
      </label>
    );
  };
  const updateEmbed = (value: Partial<NonNullable<TaskCard["embed"]>>) =>
    setCard((current) => ({
      ...current,
      embed: { ...current.embed, ...value },
    }));
  const updateBlock = (index: number, value: Partial<TaskBlock>) =>
    setCard((current) => ({
      ...current,
      blocks: current.blocks?.map((block, i) =>
        i === index ? { ...block, ...value } : block,
      ),
    }));
  const insert = (variable: string) => {
    const target = lastField.current;
    if (!target) {
      setProblem(
        "Klicke zuerst in das Textfeld, in das die Variable eingefügt werden soll.",
      );
      return;
    }
    const { node, update } = target;
    if (node instanceof HTMLDivElement) {
      node.dispatchEvent(new CustomEvent("rich-text-insert", { detail: variable }));
      return;
    }
    const start = node.selectionStart ?? node.value.length;
    const end = node.selectionEnd ?? start;
    const text = node.value.slice(0, start) + variable + node.value.slice(end);
    if (node.maxLength > 0 && text.length > node.maxLength) {
      setProblem("Das Textfeld ist bereits zu lang.");
      return;
    }
    update(text);
    requestAnimationFrame(() => {
      node.focus();
      node.setSelectionRange(start + variable.length, start + variable.length);
    });
    setProblem("");
  };
  const apply = () => {
    const text =
      card.kind === "embed"
        ? card.embed?.description || ""
        : (card.blocks || []).map((block) => block.text || "").join("\n");
    if (!/^#[0-9a-f]{6}$/i.test(accent)) {
      setProblem("Bitte eine gültige Hex-Farbe eingeben.");
      return;
    }
    if (!text.includes("{task}") && !text.includes("{description}")) {
      setProblem("Die Aufgabenkarte benötigt {task} oder {description}.");
      return;
    }
    onApply(card, accent.toUpperCase());
  };
  return (
    <dialog
      ref={dialog}
      className="ct-task-editor"
      aria-labelledby="ct-task-editor-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <header>
        <div>
          <h2 id="ct-task-editor-title">Aufgabenkarte</h2>
          <p>
            Gestalte ein Embed oder Components-V2-Layout. Die Vorschau zeigt
            Beispielwerte.
          </p>
        </div>
        <div className="ct-todo-header-actions">
          <button
            type="button"
            onClick={onClose}
            className="cloudtix-workspace-action is-secondary"
          >
            <X size={15} />
            Abbrechen
          </button>
          <button
            type="button"
            onClick={apply}
            className="cloudtix-workspace-action"
          >
            <Check size={15} />
            Übernehmen
          </button>
        </div>
      </header>
      <div className="ct-task-editor-scroll">
        <div className="cloudtix-workspace-segmented mb-5">
          <button
            type="button"
            aria-pressed={tab === "design"}
            onClick={() => setTab("design")}
          >
            Gestalten
          </button>
          <button
            type="button"
            aria-pressed={tab === "templates"}
            onClick={() => setTab("templates")}
          >
            Vorlagen
          </button>
        </div>
        {problem && (
          <p role="alert" className="ct-task-editor-error">
            {problem}
          </p>
        )}
        <div className="ct-task-editor-grid">
          <div className="space-y-5">
            {tab === "templates" ? (
              <section className="ct-overview-card">
                <h3>Aufgaben-Vorlagen</h3>
                <p className="ct-muted">
                  Eine Vorlage ersetzt nur den Entwurf in diesem Editor. Erst
                  Übernehmen und Speichern sichern sie.
                </p>
                {["Standard", "Team-Aufgabe", "Support-Aufgabe"].map(
                  (name, index) => (
                    <button
                      type="button"
                      key={name}
                      className="ct-task-template"
                      onClick={() => {
                        const template = defaultTaskCard(
                          index ? "v2" : "embed",
                        );
                        if (index && template.blocks)
                          template.blocks[0].text =
                            index === 1
                              ? "## Team · {title}"
                              : "## Support · {title}";
                        setCard(template);
                        lastField.current = null;
                        setTab("design");
                      }}
                    >
                      {name}
                      <span>{index ? "Components V2" : "Embed"}</span>
                    </button>
                  ),
                )}
              </section>
            ) : (
              <>
                <section className="ct-overview-card">
                  <h3>Nachrichtenformat</h3>
                  <div className="cloudtix-workspace-segmented my-4">
                    {(["embed", "v2"] as const).map((kind) => (
                      <button
                        type="button"
                        key={kind}
                        aria-pressed={card.kind === kind}
                        onClick={() => {
                          if (kind !== card.kind) {
                            setCard(defaultTaskCard(kind));
                            lastField.current = null;
                          }
                        }}
                      >
                        {kind === "embed" ? "Embed" : "Components V2"}
                      </button>
                    ))}
                  </div>
                  <div className="ct-todo-color">
                    <input
                      type="color"
                      aria-label="Akzentfarbe auswählen"
                      value={
                        /^#[0-9a-f]{6}$/i.test(accent) ? accent : "#9CACE1"
                      }
                      onChange={(e) => setAccent(e.target.value)}
                    />
                    <input
                      aria-label="Hex-Farbe"
                      maxLength={7}
                      value={accent}
                      onChange={(e) => setAccent(e.target.value)}
                    />
                  </div>
                  <p className="ct-muted">
                    Ein Formatwechsel startet mit der passenden Standardkarte.
                  </p>
                </section>
                <section className="ct-overview-card">
                  <h3>Variablen</h3>
                  <p className="ct-muted">
                    Klicke auf eine Variable, um sie in das zuletzt bearbeitete
                    Textfeld einzufügen.
                  </p>
                  <input
                    className="ct-task-variable-search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Variablen durchsuchen …"
                    aria-label="Variablen suchen"
                  />
                  <div className="ct-task-variables">
                    {VARIABLES.filter((item) =>
                      item
                        .join(" ")
                        .toLowerCase()
                        .includes(query.toLowerCase()),
                    ).map(([key, label, example]) => (
                      <button
                        type="button"
                        key={key}
                        onClick={() => insert(key)}
                      >
                        <code>{key}</code>
                        <b>{label}</b>
                        <small>Beispiel: {example}</small>
                      </button>
                    ))}
                  </div>
                </section>
                {card.kind === "embed" ? (
                  <section className="ct-overview-card space-y-4">
                    <h3>Embed bearbeiten</h3>
                    {field(
                      card.embed?.title || "",
                      (text) => updateEmbed({ title: text }),
                      "Titel",
                      200,
                    )}
                    {field(
                      card.embed?.description || "",
                      (text) => updateEmbed({ description: text }),
                      "Beschreibung",
                      2000,
                      true,
                    )}
                    {field(
                      card.embed?.thumbnail || "",
                      (text) => updateEmbed({ thumbnail: text }),
                      "Kleines Bild · URL",
                      500,
                    )}
                    {field(
                      card.embed?.image || "",
                      (text) => updateEmbed({ image: text }),
                      "Großes Bild · URL",
                      500,
                    )}
                    {field(
                      card.embed?.footer_text || "",
                      (text) => updateEmbed({ footer_text: text }),
                      "Footer",
                      300,
                    )}
                    {(card.embed?.fields || []).map((item, index) => (
                      <div key={index} className="ct-task-block">
                        {field(
                          item.name,
                          (text) =>
                            updateEmbed({
                              fields: card.embed?.fields?.map((value, i) =>
                                i === index ? { ...value, name: text } : value,
                              ),
                            }),
                          "Feldname",
                          200,
                        )}
                        {field(
                          item.value,
                          (text) =>
                            updateEmbed({
                              fields: card.embed?.fields?.map((value, i) =>
                                i === index ? { ...value, value: text } : value,
                              ),
                            }),
                          "Feldinhalt",
                          800,
                          true,
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            updateEmbed({
                              fields: card.embed?.fields?.filter(
                                (_, i) => i !== index,
                              ),
                            })
                          }
                        >
                          <Trash2 size={14} />
                          Feld entfernen
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      className="cloudtix-workspace-action is-secondary"
                      disabled={(card.embed?.fields?.length || 0) >= 20}
                      onClick={() =>
                        updateEmbed({
                          fields: [
                            ...(card.embed?.fields || []),
                            { name: "Feld", value: "{department}" },
                          ],
                        })
                      }
                    >
                      <Plus size={14} />
                      Feld hinzufügen
                    </button>
                    <p className="ct-muted">
                      <Lock size={13} className="inline" /> Status, Abteilung
                      und Erledigt-Knopf werden ergänzt.
                    </p>
                  </section>
                ) : (
                  <section className="ct-overview-card">
                    <h3>Component Editor (V2)</h3>
                    <div className="ct-task-blocks">
                      {(card.blocks || []).map((block, index) => {
                        const locked =
                          block.type === "status" || block.type === "done";
                        return (
                          <div
                            className={`ct-task-block ${locked ? "is-locked" : ""}`}
                            key={`${index}:${block.type}`}
                          >
                            <div className="ct-task-block-heading">
                              <strong>
                                {locked && <Lock size={13} />}
                                {LABELS[block.type]}
                              </strong>
                              <div>
                                {[-1, 1].map((direction) => (
                                  <button
                                    type="button"
                                    key={direction}
                                    disabled={
                                      index + direction < 0 ||
                                      index + direction >=
                                        (card.blocks?.length || 0)
                                    }
                                    aria-label={
                                      direction < 0
                                        ? "Baustein nach oben"
                                        : "Baustein nach unten"
                                    }
                                    onClick={() =>
                                      setCard((current) => {
                                        const list = [
                                          ...(current.blocks || []),
                                        ];
                                        [list[index], list[index + direction]] =
                                          [
                                            list[index + direction],
                                            list[index],
                                          ];
                                        lastField.current = null;
                                        return { ...current, blocks: list };
                                      })
                                    }
                                  >
                                    {direction < 0 ? (
                                      <ArrowUp size={14} />
                                    ) : (
                                      <ArrowDown size={14} />
                                    )}
                                  </button>
                                ))}
                                {!locked && (
                                  <button
                                    type="button"
                                    aria-label="Baustein entfernen"
                                    onClick={() => {
                                      setCard((current) => ({
                                        ...current,
                                        blocks: current.blocks?.filter(
                                          (_, i) => i !== index,
                                        ),
                                      }));
                                      lastField.current = null;
                                    }}
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                )}
                              </div>
                            </div>
                            {locked ? (
                              <p className="ct-muted">
                                Pflichtbestandteil: verschiebbar, nicht
                                entfernbar.
                              </p>
                            ) : (
                              <>
                                {["text", "section"].includes(block.type) &&
                                  field(
                                    block.text || "",
                                    (text) => updateBlock(index, { text }),
                                    "Text",
                                    2000,
                                    true,
                                  )}
                                {["image", "section", "file"].includes(
                                  block.type,
                                ) &&
                                  field(
                                    block.url || "",
                                    (url) => updateBlock(index, { url }),
                                    block.type === "file"
                                      ? "Datei-Link · HTTP(S)"
                                      : "Bild-URL",
                                    500,
                                  )}
                                {block.type === "file" &&
                                  field(
                                    block.label || "Datei öffnen",
                                    (label) => updateBlock(index, { label }),
                                    "Linktext",
                                    80,
                                  )}
                                {block.type === "buttons" &&
                                  (block.buttons || []).map((button, i) => (
                                    <div key={i}>
                                      {field(
                                        button.label,
                                        (label) =>
                                          updateBlock(index, {
                                            buttons: block.buttons?.map(
                                              (item, j) =>
                                                i === j
                                                  ? { ...item, label }
                                                  : item,
                                            ),
                                          }),
                                        "Beschriftung",
                                        80,
                                      )}
                                      {field(
                                        button.url,
                                        (url) =>
                                          updateBlock(index, {
                                            buttons: block.buttons?.map(
                                              (item, j) =>
                                                i === j
                                                  ? { ...item, url }
                                                  : item,
                                            ),
                                          }),
                                        "Link · HTTP(S)",
                                        500,
                                      )}
                                    </div>
                                  ))}
                              </>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    <div className="ct-task-add-blocks">
                      {(
                        [
                          "text",
                          "section",
                          "image",
                          "divider",
                          "buttons",
                          "file",
                        ] as const
                      ).map((type) => (
                        <button
                          type="button"
                          key={type}
                          disabled={(card.blocks?.length || 0) >= 14}
                          onClick={() =>
                            setCard((current) => ({
                              ...current,
                              blocks: [
                                ...(current.blocks || []),
                                {
                                  type,
                                  ...(type === "text" || type === "section"
                                    ? { text: "Neuer Text" }
                                    : {}),
                                  ...(type === "buttons"
                                    ? {
                                        buttons: [
                                          {
                                            label: "Link öffnen",
                                            url: "https://cloudtix.up.railway.app",
                                          },
                                        ],
                                      }
                                    : {}),
                                },
                              ],
                            }))
                          }
                        >
                          <Plus size={13} />
                          {LABELS[type]}
                        </button>
                      ))}
                    </div>
                    {field(
                      card.footer || "",
                      (footer) =>
                        setCard((current) => ({ ...current, footer })),
                      "Footer",
                      300,
                    )}
                  </section>
                )}
              </>
            )}
          </div>
          <aside className="ct-task-preview">
            <h3>LIVE-VORSCHAU</h3>
            <TaskCardPreview card={card} color={accent} />
            <section className="ct-overview-card mt-5">
              <h3>Tipps</h3>
              <p className="ct-muted">
                Markdown ist in Texten möglich. Beim Senden setzt CloudTIX die
                echten Werte ein. Status und Erledigt-Knopf bleiben Teil jeder
                Karte.
              </p>
            </section>
          </aside>
        </div>
      </div>
    </dialog>
  );
}
