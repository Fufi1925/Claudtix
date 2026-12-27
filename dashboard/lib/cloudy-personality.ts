import type { CloudySettingsSavedDetail } from "./cloudy-events";
export type CloudyLine = readonly [string, string];
/** Bounded memory belongs to one mounted account scene, never to other users. */
export function createCloudyVoice() {
  const recent = new Map<string, number[]>();
  return (key: string, lines: readonly CloudyLine[]): [string, string] => {
    const used = recent.get(key) || [];
    const candidates = lines.map((_, i) => i).filter((i) => !used.includes(i));
    const pool = candidates.length
      ? candidates
      : lines.map((_, i) => i).filter((i) => i !== used.at(-1));
    const index = pool[Math.floor(Math.random() * pool.length)] ?? 0;
    recent.set(key, [...used, index].slice(-Math.min(2, lines.length - 1)));
    if (recent.size > 40) recent.delete(recent.keys().next().value!);
    return [...lines[index]];
  };
}
export const CLOUDY_PAT_LINES: readonly CloudyLine[] = [
  [
    "Ohh, eine Streicheleinheit! Da schwebe ich gleich ein bisschen leichter.",
    "Aww, a little pat! I feel a bit lighter already.",
  ],
  [
    "Danke für den Stupser. Was möchtest du heute zusammen anschauen?",
    "Thanks for the nudge. What shall we look at together today?",
  ],
  [
    "Mein kleines Wolkenherz freut sich. Brauchst du Hilfe oder magst du plaudern?",
    "My little cloud heart is happy. Need a hand, or fancy a chat?",
  ],
  [
    "Da bin ich! Lust auf einen neuen Hut oder einen kleinen Wolkenwitz?",
    "Here I am! Fancy a new hat or a little cloud joke?",
  ],
];
export const CLOUDY_TIPS: Record<string, readonly CloudyLine[]> = {
  tickets: [
    [
      "Kleiner Ticket-Tipp: Mit einem Öffnungsformular erfährt dein Team schon beim Start, worum es geht.",
      "A little ticket tip: an opening form tells your team what the request is about right from the start.",
    ],
    [
      "Wenn du ein Ticket-Panel einrichtest, prüfe auch die zugehörigen Kategorien und Teamrollen. Soll ich dich begleiten?",
      "When setting up a ticket panel, check its categories and team roles too. Want me to guide you?",
    ],
  ],
  "ticket-ai": [
    [
      "Bei der Ticket-KI hilft konkretes Serverwissen. Beschreibe Abläufe möglichst klar, damit passende Antworten gefunden werden.",
      "Specific server knowledge helps the ticket AI. Describe your procedures clearly so it can find relevant answers.",
    ],
  ],
  antinuke: [
    [
      "Ein kleiner Schutz-Tipp: Schau dir neben dem Einschalter auch die Grenzen und Ausnahmen von Anti-Nuke an.",
      "A little protection tip: check Anti-Nuke's limits and exceptions as well as its main switch.",
    ],
    [
      "Nimm dir bei Schutz-Einstellungen ruhig einen Moment für die Beschriftungen. Ich kann dir den Bereich erklären.",
      "Take a moment to read the labels in protection settings. I can explain this area if you'd like.",
    ],
  ],
  automod: [
    [
      "Bei AutoMod lohnt sich ein Blick auf die Ausnahmen. So passen deine Regeln besser zu deinem Server.",
      "With AutoMod, take a look at the exceptions. They help your rules fit your server.",
    ],
  ],
  logging: [
    [
      "Ein hilfreiches Protokoll braucht einen passenden Kanal. Schau auch, welche Ereignisse du wirklich sehen möchtest.",
      "A useful log needs the right channel. Check which events you actually want to see, too.",
    ],
  ],
  account: [
    [
      "Mein Aussehen gehört dir: Im Kleiderschrank würfelt dir „Zufälliger Look“ jederzeit etwas Neues zusammen.",
      "My look is yours to choose: in the wardrobe, “Random look” rolls the dice for something new.",
    ],
  ],
  dashboard: [
    [
      "Du suchst eine Einstellung? Frag mich im Chat nach dem Bereich. Ich zeige dir einen erreichbaren Weg dorthin.",
      "Looking for a setting? Ask me about it in chat. I'll show you an available way to get there.",
    ],
  ],
  home: [
    [
      "Wenn du deinen Server einrichten möchtest, starte im Dashboard. Ich begleite dich bei den nächsten Schritten.",
      "To set up your server, start in the dashboard. I can guide you through the next steps.",
    ],
  ],
};
export function cloudyPraise(
  detail: CloudySettingsSavedDetail,
  name: readonly [string, string],
): { key: string; lines: readonly CloudyLine[] } {
  if (detail.feedback?.enabled === false)
    return {
      key: "disabled",
      lines: [
        [
          `${name[0]} ist jetzt aus. War das so geplant? Du kannst die Einstellung hier wieder ändern.`,
          `${name[1]} is now off. Was that what you intended? You can change the setting here again.`,
        ],
        [
          `Die Änderung ist gespeichert: ${name[0]} ist deaktiviert. Schau kurz, ob das zu deinem Plan passt.`,
          `The change is saved: ${name[1]} is disabled. Take a moment to check that it fits your plan.`,
        ],
        [
          `${name[0]} wurde ausgeschaltet. Wenn du unsicher bist, erkläre ich dir den Bereich gern.`,
          `${name[1]} was switched off. If you're unsure, I can explain this area.`,
        ],
      ],
    };
  if (detail.feedback?.feature === "antinuke")
    return {
      key: "antinuke",
      lines: [
        [
          "Anti-Nuke ist jetzt aktiv. Gut, dass du dich um den Schutz deines Servers kümmerst!",
          "Anti-Nuke is now active. It's good to see you looking after your server's protection!",
        ],
        [
          "Der Anti-Nuke-Schalter ist gespeichert. Ein guter nächster Blick: Grenzen und Ausnahmen.",
          "Your Anti-Nuke switch is saved. A good next step: review its limits and exceptions.",
        ],
        [
          "Gut eingerichtet: Anti-Nuke ist an. Deine gewählten Schutzregeln können jetzt greifen.",
          "Nicely set up: Anti-Nuke is on. Your chosen protection rules can now take effect.",
        ],
      ],
    };
  if (detail.feedback)
    return {
      key: "enabled",
      lines: [
        [
          `${name[0]} ist jetzt aktiv. Ein Schritt geschafft!`,
          `${name[1]} is now active. That's one step done!`,
        ],
        [
          `Gut gemacht, ${name[0]} ist eingeschaltet. Magst du dir noch die zugehörigen Optionen ansehen?`,
          `Nicely done, ${name[1]} is switched on. Want to check its related options next?`,
        ],
        [
          `Das hat geklappt: ${name[0]} ist an. Ich schwebe mit zum nächsten Schritt.`,
          `That worked: ${name[1]} is on. I'll float along to the next step with you.`,
        ],
      ],
    };
  return {
    key: `saved-${detail.scope}`,
    lines:
      detail.scope === "account"
        ? [
            [
              "Gespeichert. Jetzt passt dein Konto ein bisschen besser zu dir.",
              "Saved. Your account is a little more your own now.",
            ],
            [
              "Deine Auswahl ist übernommen. Schön, wenn sich alles richtig anfühlt.",
              "Your choice is saved. It's nice when things feel just right.",
            ],
            [
              "Das hat geklappt! Deine Kontoeinstellungen sind aktualisiert.",
              "That worked! Your account settings are updated.",
            ],
          ]
        : [
            [
              "Das hat geklappt! Deine Einstellungen sind gespeichert.",
              "That worked! Your settings are saved.",
            ],
            [
              "Ein Schritt geschafft. Die Änderung ist übernommen – ich begleite dich gern weiter.",
              "One step done. The change is saved — I'll happily keep you company.",
            ],
            [
              "Alles gespeichert. Gut, dass du dir Zeit für die Einrichtung nimmst.",
              "All saved. It's good to see you taking time with the setup.",
            ],
            [
              "Deine Auswahl ist angekommen. Was möchtest du als Nächstes einrichten?",
              "Your choice is saved. What would you like to set up next?",
            ],
          ],
  };
}
