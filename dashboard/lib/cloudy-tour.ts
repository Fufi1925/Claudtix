import { cloudyDimensions, cloudyViewport, visibleBox } from "@/lib/cloudy";

export type CloudyTourStep = {
  id: string;
  title: [string, string];
  text: [string, string];
  target?: HTMLElement;
};

export const CLOUDY_TOUR_WELCOME: CloudyTourStep = {
  id: "welcome",
  title: ["Willkommen! Ich bin Cloudy.", "Welcome! I'm Cloudy."],
  text: [
    "Ich bin deine kleine Begleitwolke bei CloudTIX. Gemeinsam schauen wir kurz auf die Bereiche, die du gerade vor dir hast. Du kannst jederzeit weitergehen, zurückspringen oder den Rundgang beenden.",
    "I'm your little cloud companion at CloudTIX. Let's take a quick look at the areas you can see right now. You can move forward, go back or end the tour whenever you like.",
  ],
};

export const CLOUDY_TOUR_DONE: CloudyTourStep = {
  id: "done",
  title: ["Dein Dashboard wartet auf dich.", "Your dashboard is ready."],
  text: [
    "Geschafft! Wähle jetzt deinen nächsten Schritt. Ich fliege wieder mit und suche mir freie Plätze über den Karten. Den Rundgang findest du später in meiner Sprechblase oder unter Konto → Einstellungen → Cloudy.",
    "All set! Choose your next step. I'll keep you company and find clear spots above the cards. You can replay this tour from my speech bubble or under Account → Preferences → Cloudy.",
  ],
};

const CLOUDY_HANDLING: CloudyTourStep = {
  id: "cloudy",
  title: [
    "Eine kleine Wolke mit Persönlichkeit",
    "A little cloud with personality",
  ],
  text: [
    "Meine Augen folgen deiner Maus. Klick mich an, um mich kennenzulernen oder mit Herzen zu streicheln. Ein Doppelklick zeigt einen Trick; mit K mache ich einen Rückwärtssalto, solange du gerade keinen Text eingibst. Unter Konto → Einstellungen → Cloudy kannst du mich ausblenden.",
    "My eyes follow your mouse. Click me to say hello or give me a pat with hearts. Double-click for a trick; press K for a backflip while you're not typing. You can hide me under Account → Preferences → Cloudy.",
  ],
};

type TargetDefinition = Omit<CloudyTourStep, "target"> & {
  selectors: string[];
};

/** Check viewport and scroll-container clipping before highlighting a target. */
function isVisibleTarget(element: HTMLElement): boolean {
  if (
    !element.isConnected ||
    element.closest(
      '[data-cloudy-layer], [hidden], [aria-hidden="true"], [inert]',
    )
  )
    return false;
  const rect = visibleBox(element);
  if (!rect) return false;
  const viewport = cloudyViewport();
  let left = Math.max(viewport.left, rect.left);
  let top = Math.max(viewport.top, rect.top);
  let right = Math.min(viewport.right, rect.right);
  let bottom = Math.min(viewport.bottom, rect.bottom);
  for (
    let ancestor: HTMLElement | null = element.parentElement;
    ancestor;
    ancestor = ancestor.parentElement
  ) {
    const style = getComputedStyle(ancestor);
    if (
      style.display === "none" ||
      style.visibility === "hidden" ||
      style.visibility === "collapse" ||
      Number(style.opacity) === 0
    )
      return false;
    const bounds = ancestor.getBoundingClientRect();
    if (/hidden|clip|auto|scroll/.test(style.overflowX)) {
      left = Math.max(left, bounds.left);
      right = Math.min(right, bounds.right);
    }
    if (/hidden|clip|auto|scroll/.test(style.overflowY)) {
      top = Math.max(top, bounds.top);
      bottom = Math.min(bottom, bounds.bottom);
    }
  }
  if (
    right - left < Math.min(24, rect.width * 0.4) ||
    bottom - top < Math.min(16, rect.height * 0.4)
  )
    return false;
  const hit = document
    .elementsFromPoint((left + right) / 2, (top + bottom) / 2)
    .find((node) => !node.closest("[data-cloudy-layer]"));
  return Boolean(hit && (hit === element || element.contains(hit)));
}

function findTarget(selectors: string[]): HTMLElement | undefined {
  for (const selector of selectors) {
    const target = Array.from(
      document.querySelectorAll<HTMLElement>(selector),
    ).find(isVisibleTarget);
    if (target) return target;
  }
  return undefined;
}

function targetStep(definition: TargetDefinition): CloudyTourStep | undefined {
  const target = findTarget(definition.selectors);
  if (!target) return undefined;
  const { selectors: _selectors, ...step } = definition;
  return { ...step, target };
}

const SERVER_STEP: TargetDefinition = {
  id: "servers",
  selectors: [
    'main .cloudtix-workspace-page-heading a[href="/dashboard/guilds"]',
    '.cloudtix-workspace-server-switch a[href="/dashboard/guilds"]',
    '[data-cloudy-tour="servers"]',
    '#cloudtix-admin-navigation a[href="/dashboard/guilds"]',
    'main a[href="/dashboard/guilds"]',
  ],
  title: ["Beginne bei deinem Server", "Start with your server"],
  text: [
    "Über die Serverauswahl öffnest du eine Community, für die du Dashboard-Zugriff hast. Im Server-Workspace richtest du anschließend ihre verfügbaren Funktionen ein. Hier kannst du auch später den Server wechseln.",
    "Use the server picker to open a community you have dashboard access to. Its workspace contains the features you can configure. You can return here whenever you want to switch servers.",
  ],
};

const CONTEXT_STEPS: Record<string, TargetDefinition> = {
  overview: {
    id: "overview",
    selectors: ["main .cloudtix-workspace-stat"],
    title: ["Die wichtigsten Zahlen zuerst", "Your key numbers at a glance"],
    text: [
      "Die Übersichtskarten zeigen dir die Zahlen für diese Seite. Achte auf die Beschriftung: Sie erklärt, ob sich ein Wert auf deine Community, deine verbundenen Server oder das CloudTIX-Netzwerk bezieht.",
      "These overview cards show the numbers for this page. Their labels explain whether a value describes your community, your connected servers or the CloudTIX network.",
    ],
  },
  serverCard: {
    id: "server-card",
    selectors: [
      'main .cloudtix-workspace-server-row[href^="/dashboard/guild/"]',
      'main .cloudtix-workspace-server-card[href^="/dashboard/guild/"]',
    ],
    title: ["Deine Community öffnen", "Open your community"],
    text: [
      "Dieser Eintrag führt direkt in den Workspace eines verbundenen Servers. Dort siehst du seinen Überblick und die Bereiche, die für deinen Zugriff verfügbar sind.",
      "This entry opens a connected server's workspace. You'll find its overview and the areas available with your access there.",
    ],
  },
  serverSearch: {
    id: "server-search",
    selectors: [
      'main input[aria-label="Server suchen"]',
      'main input[aria-label="Search servers"]',
    ],
    title: ["Den richtigen Server finden", "Find the right server"],
    text: [
      "Suche hier nach einem Servernamen oder einer Server-ID. Die Liste darunter zeigt passende Communities; verbundene Server lassen sich direkt verwalten.",
      "Search by server name or server ID here. The list below shows matching communities; connected servers can be managed directly.",
    ],
  },
  modules: {
    id: "modules",
    selectors: [
      'main input[aria-label="Server-Module suchen"]',
      'main input[aria-label="Search server modules"]',
      "main .cloudtix-workspace-module-card",
    ],
    title: ["Finde das passende Modul", "Find the right module"],
    text: [
      "Hier findest du die Einrichtung deiner Serverfunktionen. Suche nach einem Modul oder öffne seine Karte. Der Einrichtungsstatus hilft dir, angefangene Bereiche wiederzufinden.",
      "Find your server features here. Search for a module or open its card. The setup status helps you return to areas you've already started configuring.",
    ],
  },
  tickets: {
    id: "tickets",
    selectors: [
      'main .cloudtix-workspace-module-card[href$="/tickets"]',
      '#cloudtix-workspace-navigation a[href$="/tickets"]',
    ],
    title: ["Ein Platz für deinen Support", "A home for your support"],
    text: [
      "Der Ticket-Bereich enthält die Support-Einstellungen für diesen Server. Dort kannst du die verfügbaren Panels, Kategorien und Abläufe passend für dein Team einrichten.",
      "The ticket area contains this server's support settings. Configure the available panels, categories and workflows to suit your team.",
    ],
  },
  security: {
    id: "security",
    selectors: [
      'main .cloudtix-workspace-module-card[href$="/automod"]',
      'main .cloudtix-workspace-module-card[href$="/antinuke"]',
      'main .cloudtix-workspace-module-card[href$="/verification"]',
      '#cloudtix-workspace-navigation a[href$="/automod"]',
      '#cloudtix-workspace-navigation a[href$="/antinuke"]',
      '#cloudtix-workspace-navigation a[href$="/verification"]',
    ],
    title: [
      "Schutz passend zu deiner Community",
      "Protection for your community",
    ],
    text: [
      "In den Sicherheitsbereichen findest du die für deinen Zugriff sichtbaren Schutzfunktionen. Öffne das gewünschte Modul und lies seine Optionen, bevor du Regeln oder Aktionen änderst.",
      "Security areas contain the protection features visible with your access. Open the module you need and read its options before changing rules or actions.",
    ],
  },
  moduleState: {
    id: "module-state",
    selectors: ["main .cloudtix-workspace-module-state button"],
    title: ["Ist das Modul aktiv?", "Is this module enabled?"],
    text: [
      "Dieser Schalter zeigt, ob das aktuelle Modul auf dem Server freigegeben ist. Wenn es aktiv ist, bestimmen die Einstellungen darunter, wie es arbeitet. Prüfe den Status, bevor du die Details einrichtest.",
      "This control shows whether the current module is enabled on the server. When enabled, the settings below determine how it works. Check its status before configuring the details.",
    ],
  },
  support: {
    id: "support",
    selectors: [
      '.cloudtix-workspace-shortcuts a[href*="discord.gg"]',
      '#cloudtix-workspace-navigation a[href$="/help"]',
    ],
    title: ["Du musst nicht allein suchen", "Help is close by"],
    text: [
      "Über diesen Support-Einstieg findest du Hilfe, wenn du bei einer Einrichtung nicht weiterkommst. Beschreibe dabei kurz, was du erreichen möchtest und an welcher Stelle es hakt.",
      "Use this support entry when you get stuck with a setup. Briefly describe what you're trying to do and where you're having trouble.",
    ],
  },
};

function saveStep(): CloudyTourStep | undefined {
  const selector = 'main button, [data-dashboard-save-bar="true"] button';
  const target = Array.from(
    document.querySelectorAll<HTMLElement>(selector),
  ).find(
    (element) =>
      /^(?:speichern|save(?: changes| settings)?|einstellungen speichern|änderungen speichern|konfiguration speichern)(?:[.!…\s]|$)/i.test(
        element.textContent?.trim() || "",
      ) && isVisibleTarget(element),
  );
  return target
    ? {
        id: "save",
        target,
        title: ["Änderungen bewusst übernehmen", "Apply your changes"],
        text: [
          "Nutze den Speichern-Knopf dieses Bereichs, um deinen Entwurf zu übernehmen. Falls Pflichtfelder fehlen, korrigiere zuerst die markierten Angaben. Nach erfolgreichem Speichern freue ich mich mit dir.",
          "Use this area's Save button to apply your draft. If required fields are missing, fix the marked entries first. I'll celebrate with you after a successful save.",
        ],
      }
    : undefined;
}

/** Build at most ten short steps from controls actually visible on this page. */
export function buildCloudyTour(): CloudyTourStep[] {
  if (typeof document === "undefined")
    return [CLOUDY_TOUR_WELCOME, CLOUDY_HANDLING, CLOUDY_TOUR_DONE];
  const steps: CloudyTourStep[] = [];
  const compact = cloudyDimensions().compact;
  const used = new Set<HTMLElement>();
  const add = (step?: CloudyTourStep) => {
    if (!step?.target || used.has(step.target)) return;
    used.add(step.target);
    steps.push(step);
  };
  add(targetStep(SERVER_STEP));
  const search = findTarget([
    ".cloudtix-workspace-nav-search input",
    ".cloudtix-admin-nav-search input",
  ]);
  const navigation =
    search ||
    findTarget([
      'button[aria-label="Navigation öffnen"]',
      'button[aria-label="Admin-Navigation öffnen"]',
      '#cloudtix-workspace-navigation a[aria-current="page"]',
      '#cloudtix-admin-navigation button[aria-current="page"]',
      ".cloudtix-workspace-brand",
      ".cloudtix-admin-brand",
    ]);
  if (navigation)
    add({
      id: "navigation",
      target: navigation,
      title: search
        ? ["Deinen Bereich schnell finden", "Find your area quickly"]
        : ["Deine Navigation", "Your navigation"],
      text:
        compact && navigation.matches('button[aria-label$="Navigation öffnen"]')
          ? [
              "Mit diesem Menüknopf öffnest du die Navigation. Dort findest du die Bereiche, die für deinen Zugriff verfügbar sind. Tippe auf einen Bereich, um dorthin zu wechseln; das Menü lässt sich anschließend wieder schließen.",
              "This menu button opens your navigation. It contains the areas available with your access. Tap an area to visit it; you can then close the menu again.",
            ]
          : search
            ? [
                "Die Suche filtert deine verfügbaren Dashboard-Bereiche. Gib einen Namen ein, um schneller zum passenden Bereich zu kommen. Deine Favoriten bleiben in der Seitenleiste griffbereit.",
                "Search filters your available dashboard areas. Type a name to find the area you need more quickly. Your favourites stay close by in the sidebar.",
              ]
            : [
                "Über die Seitenleiste wechselst du zwischen den Bereichen, die für deinen Zugriff angezeigt werden. Wenn sie eingeklappt ist, kannst du sie unten wieder erweitern.",
                "The sidebar lets you move between the areas available with your access. If it's collapsed, you can expand it again at the bottom.",
              ],
    });
  const path = window.location.pathname;
  const isGuild = /^\/dashboard\/guild\//.test(path);
  const context = isGuild
    ? [
        saveStep(),
        targetStep(CONTEXT_STEPS.moduleState),
        ...["modules", "tickets", "security", "overview", "support"].map(
          (key) => targetStep(CONTEXT_STEPS[key]),
        ),
      ]
    : [
        saveStep(),
        ...["overview", "serverSearch", "serverCard", "support"].map((key) =>
          targetStep(CONTEXT_STEPS[key]),
        ),
      ];
  let contextCount = 0;
  for (const candidate of context) {
    if (contextCount >= 3) break;
    const before = steps.length;
    add(candidate);
    if (steps.length > before) contextCount++;
  }
  const premium = targetStep({
    id: "premium",
    selectors: [
      'main a[href$="/premium"]',
      '#cloudtix-workspace-navigation a[href$="/premium"]',
      '[data-cloudy-tour="premium"]',
    ],
    title: ["Dein Premium-Bereich", "Your Premium area"],
    text: isGuild
      ? [
          "Hier siehst du den Premiumstatus dieses Servers und seine verfügbaren Funktionen. Welche Optionen nutzbar sind, richtet sich nach dem Zugang und den Berechtigungen dieses Servers.",
          "View this server's Premium status and available features here. Which options you can use depends on this server's access and permissions.",
        ]
      : [
          "Im Premium-Bereich findest du deinen Zugang und die Informationen zu deinen Serverplätzen. Freigeschaltete Funktionen findest du anschließend in den passenden Serverbereichen.",
          "Your Premium area contains your access and server-slot information. Unlocked features are available in their corresponding server areas.",
        ],
  });
  add(premium);
  add(
    targetStep({
      id: "account",
      selectors: [
        '[data-cloudy-tour="account"] > button',
        '.cloudtix-workspace-account a[href="/account"]',
        '[data-cloudy-tour="account"]',
      ],
      title: ["Dein Konto, dein Stil", "Your account, your style"],
      text: [
        "Über dein Kontomenü öffnest du die persönlichen Einstellungen. Dort findest du Sprache, Darstellung und deine Startseite. Im Abschnitt Cloudy kannst du mich ausblenden oder diesen Rundgang erneut starten.",
        "Open your personal settings through your account menu. You'll find language, appearance and your start page there. The Cloudy section lets you hide me or replay this tour.",
      ],
    }),
  );
  return [
    CLOUDY_TOUR_WELCOME,
    ...steps.slice(0, 7),
    compact
      ? {
          ...CLOUDY_HANDLING,
          text: [
            "Meine Augen folgen deinem Finger, wenn du die Seite berührst. Tippe mich an, um mich kennenzulernen oder mit Herzen zu streicheln. Zweimal tippen zeigt einen Trick. In meiner Sprechblase findest du auch einen Knopf für den Rückwärtssalto. Unter Konto → Einstellungen → Cloudy kannst du mich ausblenden.",
            "My eyes follow your finger when you touch the page. Tap me to say hello or give me a pat with hearts. Double-tap for a trick. My speech bubble also has a backflip button. You can hide me under Account → Preferences → Cloudy.",
          ],
        }
      : CLOUDY_HANDLING,
    CLOUDY_TOUR_DONE,
  ];
}
