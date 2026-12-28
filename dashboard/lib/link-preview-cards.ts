/** Text, emojis and buttons of the Discord card for each public page. Public content only. */
export type CardStats =
  | "home" | "growth" | "commands" | "status" | "team" | "openRoles"
  | "honeypot" | "dashboard" | "features" | "moderation" | "music";

/** Emoji names refer to the CloudTIX emoji pack "mono", for example "ticket" for mono_ticket. */
export type LinkPreviewCard = {
  emoji: string;
  title: string;
  text: string;
  points: [emoji: string, text: string][];
  /** Only for pages with numbers of their own. */
  stats?: CardStats;
  buttons: [label: string, destination: string, emoji: string][];
};

export const LINK_PREVIEW_CARDS: Record<string, LinkPreviewCard> = {
  home: {
    emoji: "cloud", title: "One bot for your whole server",
    text: "Answer support requests, keep chats clean and bring your community together. Set it all up in your browser.",
    points: [["ticket", "**Tickets** with panels and transcripts"], ["shield", "**Protection** with AutoMod and verification"], ["shift", "**Team tools** for shifts and absences"]],
    stats: "home",
    buttons: [["Add to Discord", "invite", "bot_add"], ["Open dashboard", "/dashboard", "settings"], ["See features", "/features", "discover"]],
  },
  features: {
    emoji: "discover", title: "See what CloudTIX can do",
    text: "Four guides show how each part works, what it needs and where its limits are.",
    points: [["ticket", "Tickets and support"], ["shield", "Moderation and security"], ["team", "Team and absences"], ["music", "Music and voice"]],
    stats: "features",
    buttons: [["Explore features", "/features", "discover"], ["Add to Discord", "invite", "bot_add"]],
  },
  "features-tickets": {
    emoji: "ticket_open", title: "Support that stays organized",
    text: "Members open a ticket from a panel. Your team answers in a private channel.",
    points: [["ticket_claim", "**Claim** a ticket so everyone knows who is on it"], ["transcript", "**Save** a transcript when you close it"], ["headphones", "**Talk** in the voice waiting room"]],
    buttons: [["Read the guide", "/features/tickets", "faq"], ["Set up tickets", "/dashboard/guilds", "ticket_settings"]],
  },
  "features-moderation": {
    emoji: "protected", title: "Keep your server safe",
    text: "Choose the protection you need and set exceptions for trusted roles and channels.",
    points: [["automod", "**AutoMod** handles spam and unwanted links"], ["anti_nuke", "**Anti-Nuke** reacts to unwanted server changes"], ["member_verified", "**Verification** checks new members"]],
    stats: "moderation",
    buttons: [["Read the guide", "/features/moderation", "faq"], ["Set up protection", "/dashboard/guilds", "shield"]],
  },
  "features-team": {
    emoji: "team", title: "Know who's on duty",
    text: "Bring shifts, absences and team lists together in Discord.",
    points: [["shift", "**Shifts** pause when someone reports an absence"], ["event_cancel", "**Absences** can assign a role automatically"], ["member_list", "**Team lists** show who does what"]],
    buttons: [["Read the guide", "/features/team", "faq"], ["Set up your team", "/dashboard/guilds", "team"]],
  },
  "features-music": {
    emoji: "music", title: "Listen together",
    text: "Join a voice channel, pick a song and build a queue with your friends.",
    points: [["search", "**Search** by title or paste a link"], ["playlist", "**Queue** the next songs"], ["pause", "**Control** playback from the music panel"]],
    stats: "music",
    buttons: [["Read the guide", "/features/music", "faq"], ["Music commands", "/commands", "play"]],
  },
  growth: {
    emoji: "progress", title: "Watch CloudTIX grow",
    text: "See how many servers and members use CloudTIX today and how it got there.",
    points: [["statistics", "Current server and member counts"], ["leaderboard", "Charts of the full recorded history"]],
    stats: "growth",
    buttons: [["View growth", "/growth", "statistics"], ["Be part of it", "invite", "bot_add"]],
  },
  ideas: {
    emoji: "idea", title: "Got an idea for CloudTIX?",
    text: "See what others suggest and vote for what you want next.",
    points: [["vote", "**Vote** for the ideas you like"], ["edit", "**Suggest** something new"], ["bell", "**Follow** what happens to it"]],
    buttons: [["Browse ideas", "/ideas", "idea"], ["Suggest an idea", "/ideas/new", "edit"]],
  },
  "new-idea": {
    emoji: "edit", title: "Tell us what's missing",
    text: "A few clear sentences are enough. Sign in with Discord to send your idea.",
    points: [["one", "Describe the problem"], ["two", "Explain your idea"], ["three", "Send it and collect votes"]],
    buttons: [["Write your idea", "/ideas/new", "edit"], ["Check existing ideas", "/ideas", "search"]],
  },
  "my-ideas": {
    emoji: "checklist", title: "What happened to your ideas?",
    text: "Find everything you suggested in one list. Only you can see this page after signing in.",
    points: [["progress", "Current status of each idea"], ["conversation", "Replies from the team"]],
    buttons: [["Open my ideas", "/ideas/me", "checklist"], ["Add another idea", "/ideas/new", "add"]],
  },
  commands: {
    emoji: "command", title: "Find the right command",
    text: "Search by name or browse by category. Every entry explains what the command does and how to use it.",
    points: [["search", "Search as you type"], ["permissions", "See usage and permissions"]],
    stats: "commands",
    buttons: [["Search commands", "/commands", "search"], ["Read the docs", "/docs", "faq"]],
  },
  docs: {
    emoji: "faq", title: "Set up CloudTIX step by step",
    text: "Short guides for your first setup and for every feature after that.",
    points: [["home", "**Start** with the bot and your first server"], ["ticket", "**Build** tickets, verification and shifts"], ["permissions", "**Fix** missing Discord permissions"]],
    buttons: [["Open the docs", "/docs", "faq"], ["Ask for help", "support", "support"]],
  },
  status: {
    emoji: "online", title: "Is CloudTIX running?",
    text: "Check the bot, website, server and API before you troubleshoot your own setup.",
    points: [["event", "Daily availability for up to 90 days"], ["warning", "Past disruptions with date and duration"]],
    stats: "status",
    buttons: [["Check status", "/status", "performance"], ["Report a problem", "support", "bug"]],
  },
  team: {
    emoji: "love", title: "The people behind CloudTIX",
    text: "Find out who builds the bot, runs it and helps in support.",
    points: [["developer", "Who develops CloudTIX"], ["supporter", "Who to ask for help"]],
    stats: "team",
    buttons: [["Meet the team", "/team", "team"], ["Join us", "/team/apply", "application"]],
  },
  "team-apply": {
    emoji: "application", title: "We're looking for you",
    text: "Pick a role, answer a few questions and tell us what you enjoy doing.",
    points: [["form", "Apply online with your Discord account"], ["application_review", "Follow the status of your application"]],
    stats: "openRoles",
    buttons: [["Apply now", "/team/apply", "send"], ["Meet the team", "/team", "team"]],
  },
  premium: {
    emoji: "vip", title: "Get more out of your servers",
    text: "Boost our support server and unlock Premium for up to three servers. It never renews automatically.",
    points: [["booster", "**1 boost** for 2 months, **2 boosts** for 5 months"], ["ticket", "**Ticket AI** and your own ticket forms"], ["server_backup", "**Extended backups** for your server"]],
    buttons: [["See Premium", "/premium", "vip"], ["Manage Premium", "/dashboard/premium", "settings"], ["Ask a question", "support", "question"]],
  },
  "premium-manage": {
    emoji: "wallet", title: "Your Premium at a glance",
    text: "Sign in to assign your server slots and see how long Premium stays active.",
    points: [["server", "Three slots for your servers"], ["timer", "Remaining time"], ["booster", "Your boost rewards"]],
    buttons: [["Manage my slots", "/dashboard/premium", "server_settings"], ["Compare offers", "/premium", "booster"]],
  },
  beta: {
    emoji: "tester", title: "Be the first to try it",
    text: "Test new features before everyone else and help us find what needs work.",
    points: [["new", "Try unfinished features"], ["bug", "Report what breaks"], ["feedback", "Tell us what to improve"]],
    buttons: [["Apply for the beta", "/dashboard/premium/beta", "tester"], ["Ask a question", "support", "question"]],
  },
  dashboard: {
    emoji: "settings", title: "Your server, your settings",
    text: "Sign in with Discord and set up CloudTIX in your browser. No commands needed.",
    points: [["structure", "Turn modules on and off"], ["message_edit", "Design panels and messages"], ["bot_settings", "Change settings at any time"]],
    stats: "dashboard",
    buttons: [["Open dashboard", "/dashboard", "settings"], ["Setup guide", "/docs", "faq"]],
  },
  servers: {
    emoji: "server", title: "Which server is next?",
    text: "You see every server you're allowed to manage. Pick one to change its settings.",
    points: [["server_settings", "Open a server that already has CloudTIX"], ["bot_add", "Add CloudTIX to another one"]],
    buttons: [["Choose a server", "/dashboard/guilds", "server"], ["Add to Discord", "invite", "bot_add"]],
  },
  account: {
    emoji: "member_profile", title: "Your CloudTIX account",
    text: "Your activity, settings and data in one place. Private and only visible to you.",
    points: [["xp", "Your level and activity"], ["watch", "Your recent sign-ins"], ["save", "A copy of your data"]],
    buttons: [["Open my account", "/konto", "member"], ["Privacy", "/privacy", "locked"]],
  },
  login: {
    emoji: "join", title: "Sign in with Discord",
    text: "Use the Discord account you already have. There's no extra password to remember.",
    points: [["server", "Manage your servers"], ["idea", "Vote and share ideas"]],
    buttons: [["Sign in", "/auth/login", "join"], ["How we use your data", "/privacy", "locked"]],
  },
  imprint: {
    emoji: "signature", title: "Who runs CloudTIX",
    text: "The provider's name, address and contact details as required by law.",
    points: [["message", "Questions about the bot? Our support server is the fastest way."]],
    buttons: [["Read legal notice", "/imprint", "signature"], ["Contact support", "support", "support"]],
  },
  privacy: {
    emoji: "password", title: "What happens to your data",
    text: "Read what CloudTIX stores, why it's needed and how you stay in control.",
    points: [["database", "What is stored and for how long"], ["save", "How to request a copy"], ["delete", "How to delete your data"]],
    buttons: [["Read privacy policy", "/privacy", "password"], ["Open my account", "/konto", "member"]],
  },
  terms: {
    emoji: "rules", title: "The rules for using CloudTIX",
    text: "These terms apply to the bot, the website and the dashboard.",
    points: [["yes", "What you can expect from us"], ["no", "What isn't allowed"]],
    buttons: [["Read the terms", "/terms", "rules"], ["Privacy", "/privacy", "locked"]],
  },
  cookies: {
    emoji: "database", title: "Every cookie, explained",
    text: "The full list of cookies and browser storage on the CloudTIX website.",
    points: [["info", "What each entry is for"], ["watch", "How long it stays"]],
    buttons: [["Read cookie policy", "/cookies", "database"], ["Privacy", "/privacy", "locked"]],
  },
  legal: {
    emoji: "certificate", title: "All legal documents in one place",
    text: "Search the legal notice, privacy policy, terms and cookie policy together.",
    points: [["search", "One search for every document"], ["link", "Links to each section"]],
    buttons: [["Open overview", "/legal", "certificate"], ["Contact", "/imprint", "message"]],
  },
  honeypot: {
    emoji: "anti_spam", title: "A trap for spam bots",
    text: "Spam bots write in every channel. The honeypot is the one channel no member should use, so they give themselves away.",
    points: [["statistics", "See what the traps caught"]],
    stats: "honeypot",
    buttons: [["See the results", "/honeypot/stats", "statistics"], ["Set up a honeypot", "/dashboard/guilds", "anti_bot"]],
  },
};
