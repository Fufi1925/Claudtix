import type { StickyPayload } from "./sticky-message-editor";

/** A normal editable payload: selecting a preset never sends a message. */
export function dizzyControlTemplate(language: string, discordEmoji: string, origin: string): StickyPayload {
  const english = language === "en";
  return {
    kind: "v2", color: "#493178", allow_mentions: false,
    blocks: [
      { id: "dizzy-heading", type: "text", text: `## ${discordEmoji} ${english ? "Discord Check" : "Dizzy-Kontrolle"}` },
      { id: "dizzy-divider-top", type: "divider" },
      { id: "dizzy-instructions", type: "text", text: english
        ? "> Enter your **Roblox username** here (e.g. `Max_Mustermann23`) to confirm your Discord check."
        : "> Schreibe hier **deinen Roblox-Benutzernamen** rein (z. B. `Max_Mustermann23`), um deine Discord-Kontrolle zu bestätigen." },
      { id: "dizzy-divider-bottom", type: "divider" },
      { id: "dizzy-footer", type: "image", url: `${origin}/images/sticky/dizzy-footer.png` },
    ],
  };
}
