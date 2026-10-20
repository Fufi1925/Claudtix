import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import {
  EmojiText,
  EmojiDraftField,
  RichEmojiEditor,
} from "@/components/dashboard/emoji-field";
import { DiscordEmojiText } from "@/components/dashboard/discord-emoji";
import { ComposeMessagePreview } from "@/components/dashboard/compose-message-preview";
import { StickyMessageEditor } from "@/components/dashboard/sticky-message-editor";
import { TaskCardEditor } from "@/components/dashboard/todo-card-editor";
import { ApplicationsPanel } from "@/components/dashboard/applications-panel";
import { LanguageProvider } from "@/lib/i18n/LanguageContext";
const raw = "<a:cloudy__test__emoji:123456789012345678>";
function App() {
  const [value, change] = useState("Start " + raw + " Ende");
  const [sticky, setSticky] = useState<any>({ kind: "text", content: raw });
  const [dialog, setDialog] = useState(false);
  (window as any).setEmojiValue = change;
  (window as any).setStickyValue = setSticky;
  return (
    <main>
      <h1>Emoji regression harness</h1>
      <section id="editor">
        <label>
          <span>Beschreibung</span>
          <EmojiText
            value={value}
            onChange={change}
            limit={2000}
            rows={3}
            inputLabel="Nachricht bearbeiten"
          />
        </label>
        <output>{value}</output>
      </section>
      <section id="preview">
        <ComposeMessagePreview
          payload={{
            kind: "text",
            content:
              "**Fett** " + raw + " " + raw + " <img src=x onerror=alert(1)>",
          }}
        />
      </section>
      <section id="simple">
        <DiscordEmojiText text={raw} />
      </section>
      <section id="limited">
        <RichEmojiEditor
          value="12345"
          onChange={(value) => ((window as any).limited = value)}
          limit={5}
        />
      </section>
      <section id="draft">
        <EmojiDraftField
          defaultValue="Entwurf"
          onCommit={(value) => ((window as any).draft = value)}
          limit={2000}
        />
      </section>
      <section id="sticky">
        <StickyMessageEditor
          value={sticky}
          onChange={setSticky}
          suggestions={[]}
        />
        <output>{JSON.stringify(sticky)}</output>
      </section>
      <section id="applications">
        <ApplicationsPanel guildId="123" />
      </section>
      <button id="dialog-open" onClick={() => setDialog(true)}>
        Dialog
      </button>
      {dialog && (
        <TaskCardEditor
          initial={
            {
              kind: "embed",
              embed: { title: raw, description: "Test", fields: [] },
            } as any
          }
          color="#000000"
          onApply={() => {}}
          onClose={() => setDialog(false)}
        />
      )}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<LanguageProvider initialLanguage="de"><App /></LanguageProvider>);
