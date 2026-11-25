"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  Activity, ArrowDown, ArrowLeft, ArrowRight, AudioLines, Bell, Bug, Check, ChevronRight,
  Cloud, Cookie, ExternalLink, Hash, LayoutDashboard, LifeBuoy, Menu, Search,
  Send, Settings2, ShieldCheck, Ticket, Users, X,
} from "lucide-react";
import { CookieHinweis } from "@/components/cookie-hinweis";
import { LanguageSwitcher } from "@/components/language-switcher";
import { INVITE_URL } from "@/components/site-nav";
import { loginUrl } from "@/lib/auth-navigation";
import { brandAsset } from "@/lib/brand";
import { SUPPORT_INVITE } from "@/lib/legal";
import styles from "./design-preview.module.css";

const PATH = "/new-homepage1173";
const ICON = brandAsset("icon-192.png");
const views = ["start", "login", "server", "dashboard", "bugs"] as const;
type View = (typeof views)[number];

const servers = [
  { name: "CloudTIX Studio", initials: "CS", count: 268, installed: true },
  { name: "Nordlicht", initials: "NL", count: 96, installed: true },
  { name: "Community Lab", initials: "CL", count: 143, installed: true },
  { name: "Creator Hub", initials: "CH", count: 0, installed: false },
  { name: "After Hours", initials: "AH", count: 0, installed: false },
];

const modules = [
  { name: "Übersicht", group: "Server", icon: LayoutDashboard, detail: "Serveraktivität und Status deiner Module." },
  { name: "Einrichtung", group: "Server", icon: Settings2, detail: "Stelle Sprache, Benachrichtigungen und Standardkanäle ein." },
  { name: "Statistiken", group: "Server", icon: Activity, detail: "Sieh dir an, wie aktiv deine Community ist." },
  { name: "Tickets", group: "Community", icon: Ticket, detail: "Organisiere Supportanfragen mit Ticketkategorien und Teams." },
  { name: "Team", group: "Community", icon: Users, detail: "Verwalte Teamrollen, Teamlisten und Abmeldungen." },
  { name: "Voice-Support", group: "Community", icon: LifeBuoy, detail: "Leite Mitglieder aus einem Warteraum an dein Team weiter." },
  { name: "Musik", group: "Community", icon: AudioLines, detail: "Spiele Musik in Sprachkanälen und verwalte die Warteschlange." },
  { name: "Moderation", group: "Sicherheit", icon: ShieldCheck, detail: "Verwalte Moderationsregeln und Benachrichtigungen." },
  { name: "Anti-Nuke", group: "Sicherheit", icon: ShieldCheck, detail: "Reagiere auf ungewöhnlich viele Aktionen in kurzer Zeit." },
  { name: "Logging", group: "Sicherheit", icon: Bell, detail: "Lege fest, welche Ereignisse in welchem Kanal erscheinen." },
];

const activity = {
  7: [6, 12, 8, 16, 22, 17, 24],
  30: [5, 8, 6, 12, 10, 15, 11, 18, 16, 23, 19, 25],
  90: [4, 12, 21, 17, 20, 23, 15, 24, 18, 22, 26, 24],
};

const suggestions = [
  { question: "Wie richte ich Tickets ein?", answer: "Öffne Tickets in der Sidebar. Wähle einen Kanal für das Ticket-Panel und eine Support-Rolle, die neue Tickets bearbeiten darf." },
  { question: "Wie funktioniert Anti-Nuke?", answer: "Unter Anti-Nuke legst du fest, welche Aktionen CloudTIX überwacht. Schwellenwerte helfen, einzelne Änderungen von auffälligen Serien zu unterscheiden." },
  { question: "Was kann ich mit Voice-Support tun?", answer: "Unter Voice-Support kannst du einen Warteraum und einen Benachrichtigungskanal für dein Team festlegen." },
];

function parseView(value: string | undefined): View {
  return views.find((view) => view === value) ?? "start";
}

function parseServer(value: string | undefined) {
  const index = Number(value);
  return Number.isInteger(index) && servers[index]?.installed ? index : 0;
}

function Brand({ onClick }: { onClick: () => void }) {
  return <button type="button" className={styles.brand} onClick={onClick}><img src={ICON} alt="" width={34} height={34} />CloudTIX</button>;
}

function Landing({ open, dashboard }: { open: (view: View) => void; dashboard: () => void }) {
  return (
    <main className={styles.landing}>
      <section className={styles.hero}>
        <div>
          <h1>Dein Discord.<br /><span>Deine Regeln.</span></h1>
          <p>Tickets beantworten, dein Team organisieren und deinen Server schützen. Alles an einem Ort mit CloudTIX.</p>
          <div className={styles.actions}>
            <button type="button" className={styles.primary} onClick={() => open("login")}>Dashboard ansehen <ArrowRight size={17} /></button>
            <a className={styles.secondary} href={INVITE_URL} target="_blank" rel="noreferrer">Zu Discord hinzufügen <ExternalLink size={15} /></a>
          </div>
        </div>
        <div className={styles.heroCard}>
          <div className={styles.windowBar}><img src={ICON} alt="" width={31} height={31} /><strong>CloudTIX Studio</strong><span>Beispielserver</span></div>
          <div className={styles.productBody}>
            <div className={styles.productRail} aria-hidden="true"><LayoutDashboard size={18} /><Ticket size={18} /><ShieldCheck size={18} /><Users size={18} /></div>
            <div className={styles.productMain}>
              <div className={styles.productTitle}><span>Serverübersicht</span><Activity size={18} /></div>
              <div className={styles.productMetrics}><div><Users size={15} /><strong>268</strong><small>Mitglieder</small></div><div><Ticket size={15} /><strong>12</strong><small>Offene Tickets</small></div></div>
              <div className={styles.productChart} aria-hidden="true">{activity[30].map((value, index) => <i key={index} style={{ height: value * 3 + "%" }} />)}</div>
              <button type="button" className={styles.textButton} onClick={dashboard}>Beispielserver öffnen <ChevronRight size={16} /></button>
            </div>
          </div>
        </div>
      </section>
      <a href="#funktionen" className={styles.discover}>Funktionen entdecken <ArrowDown size={15} /></a>
      <section id="funktionen" className={styles.features}>
        <h2>Was brauchst du auf deinem Server?</h2>
        <div className={styles.featureGrid}>
          {[modules[3], modules[4], modules[7]].map(({ name, detail, icon: Icon }) => <article key={name}><Icon size={23} /><h3>{name}</h3><p>{detail}</p></article>)}
        </div>
      </section>
    </main>
  );
}

function Login({ open }: { open: (view: View) => void }) {
  return (
    <main className={styles.login}>
      <div className={styles.loginCard}>
        <button type="button" className={styles.textButton} onClick={() => open("start")}><ArrowLeft size={16} /> Startseite</button>
        <img src={ICON} alt="" width={66} height={66} />
        <h1>Dein CloudTIX-Panel</h1>
        <p>Wähle einen Beispielserver und sieh dir das neue Dashboard an.</p>
        <button type="button" className={styles.primary} onClick={() => open("server")}>Vorschau öffnen <ArrowRight size={17} /></button>
        <Link className={styles.secondary} href={loginUrl("/dashboard")}>Zum regulären Discord-Login <ExternalLink size={15} /></Link>
      </div>
    </main>
  );
}

function ServerPicker({ select }: { select: (index: number) => void }) {
  const [query, setQuery] = useState("");
  const filtered = servers.map((server, index) => ({ ...server, index })).filter((server) => server.name.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <main className={styles.serverPage}>
      <div className={styles.pageLead}><div><h1>Deine Server</h1><p>Wähle einen Beispielserver für die Dashboard-Vorschau.</p></div><label className={styles.search}><Search size={17} /><input aria-label="Server suchen" placeholder="Server suchen" value={query} onChange={(event) => setQuery(event.target.value)} /></label></div>
      {!filtered.length && <p className={styles.empty}>Keine passenden Server gefunden.</p>}
      {[true, false].map((installed) => {
        const group = filtered.filter((server) => server.installed === installed);
        return group.length > 0 && <section className={styles.serverGroup} key={String(installed)}><h2>{installed ? "CloudTIX installiert" : "Ohne CloudTIX"} <span>{group.length}</span></h2><div className={styles.serverGrid}>
          {group.map((server) => {
            const contents = <><span className={styles.serverIcon}>{server.initials}</span><span><strong>{server.name}</strong><small>{installed ? "Zum Beispiel-Dashboard" : "CloudTIX hinzufügen"}</small></span>{installed ? <ChevronRight size={17} /> : <ExternalLink size={15} />}</>;
            return installed ? <button type="button" className={styles.serverCard} key={server.name} onClick={() => select(server.index)}>{contents}</button> : <a className={styles.serverCard} key={server.name} href={INVITE_URL} target="_blank" rel="noreferrer">{contents}</a>;
          })}
        </div></section>;
      })}
    </main>
  );
}

function ActivityCards({ count }: { count: number }) {
  const [period, setPeriod] = useState<keyof typeof activity>(30);
  const total = activity[period].reduce((sum, value) => sum + value, 0);
  const metrics = [{ title: "Mitglieder", value: count, icon: Users }, { title: "Kanäle", value: 24, icon: Hash }, { title: "Rollen", value: 16, icon: ShieldCheck }];
  return <>
    <div className={styles.metrics}>{metrics.map(({ title, value, icon: Icon }) => <article key={title}><Icon size={19} /><span>{title}</span><strong>{value}</strong></article>)}</div>
    <div className={styles.charts}>
      <article className={styles.panel}><div className={styles.chartHeader}><div><h2>Serveraktivität</h2><p>{total} Aktionen in {period} Tagen</p></div><div className={styles.period}>{([7, 30, 90] as const).map((value) => <button type="button" key={value} aria-pressed={period === value} onClick={() => setPeriod(value)}>{value} T</button>)}</div></div><div className={styles.chart} role="img" aria-label={`Beispieldiagramm mit ${total} Aktionen`}>{activity[period].map((value, index) => <i key={index} style={{ height: value * 3.6 + "%" }} />)}</div><div className={styles.axis}><span>Vor {period} Tagen</span><span>Heute</span></div></article>
      <article className={styles.panel}><h2>Aktivität nach Typ</h2><div className={styles.donut} aria-hidden="true"><span><strong>{total}</strong><small>Aktionen</small></span></div><ul className={styles.legend}><li><i /> Tickets <strong>44 %</strong></li><li><i /> Moderation <strong>34 %</strong></li><li><i /> Team <strong>22 %</strong></li></ul></article>
    </div>
  </>;
}

function Assistant({ close }: { close: () => void }) {
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<{ question: string; answer: string }[]>([]);
  function ask(question: string) {
    if (!question.trim()) return;
    const normalized = question.toLowerCase();
    const answer = suggestions.find((entry) => normalized.includes(entry.question.includes("Anti-Nuke") ? "anti" : entry.question.includes("Voice") ? "voice" : "ticket"))?.answer
      ?? "In dieser Vorschau kannst du Fragen zu Tickets, Anti-Nuke und Voice-Support ausprobieren.";
    setMessages((current) => [...current, { question: question.trim(), answer }]);
    setInput("");
  }
  return <aside className={styles.assistant} aria-label="Cloudy Assistent">
    <div className={styles.assistantHead}><Cloud size={24} /><div><strong>Frag Cloudy</strong><small>Beispielantworten</small></div><button type="button" className={styles.iconButton} onClick={close} aria-label="Assistent schließen"><X size={18} /></button></div>
    <div className={styles.conversation} aria-live="polite">
      <p>Ich zeige dir, wie du CloudTIX für deinen Server einrichtest.</p>
      {messages.map((message, index) => <div key={index}><p className={styles.question}>{message.question}</p><p>{message.answer}</p></div>)}
      <div className={styles.suggestions}>{suggestions.map(({ question }) => <button type="button" key={question} onClick={() => ask(question)}>{question}</button>)}</div>
    </div>
    <form onSubmit={(event) => { event.preventDefault(); ask(input); }}><input aria-label="Frage an Cloudy" placeholder="Frag Cloudy zur Einrichtung" value={input} maxLength={200} onChange={(event) => setInput(event.target.value)} /><button className={styles.iconButton} type="submit" aria-label="Frage senden"><Send size={17} /></button></form>
  </aside>;
}

function Dashboard({ index, back }: { index: number; back: () => void }) {
  const [tab, setTab] = useState("Übersicht");
  const [filter, setFilter] = useState("");
  const [mobileNav, setMobileNav] = useState(false);
  const [assistant, setAssistant] = useState(false);
  const [enabled, setEnabled] = useState(["Tickets", "Moderation", "Logging"]);
  const selected = modules.find((module) => module.name === tab) ?? modules[0];
  const server = servers[index];
  const visible = modules.filter((module) => module.name.toLowerCase().includes(filter.trim().toLowerCase()));
  const isActive = enabled.includes(tab);
  return <main className={styles.dashboard}>
    <button type="button" className={styles.mobileNav} aria-expanded={mobileNav} onClick={() => setMobileNav(!mobileNav)}><Menu size={18} /> Servermenü</button>
    <aside className={styles.sidebar} data-open={mobileNav} aria-label="Servermenü">
      <button type="button" className={styles.serverBack} onClick={back}><ArrowLeft size={17} /> Server wechseln</button>
      <div className={styles.sidebarServer}><span className={styles.serverIcon}>{server.initials}</span><strong>{server.name}</strong></div>
      <label className={styles.search}><Search size={16} /><input aria-label="Module suchen" placeholder="Module suchen" value={filter} onChange={(event) => setFilter(event.target.value)} /></label>
      <nav aria-label="Dashboard-Module">
        {["Server", "Community", "Sicherheit"].map((group) => {
          const groupModules = visible.filter((module) => module.group === group);
          return groupModules.length > 0 && <div key={group}><h2>{group}</h2>{groupModules.map(({ name, icon: Icon }) => <button type="button" key={name} aria-current={tab === name ? "page" : undefined} onClick={() => { setTab(name); setMobileNav(false); }}><Icon size={17} /><span>{name}</span>{enabled.includes(name) && <i aria-label="Aktiv" />}</button>)}</div>;
        })}
        {!visible.length && <p>Keine passenden Module.</p>}
      </nav>
    </aside>
    <section className={styles.dashboardBody}>
      <div className={styles.dashboardTitle}><div><p>{server.name} · Beispieldaten</p><h1>{tab === "Übersicht" ? "Willkommen zurück" : tab}</h1></div><button type="button" className={styles.secondary} onClick={() => setAssistant(!assistant)} aria-expanded={assistant}><Cloud size={17} /> Frag Cloudy</button></div>
      {tab === "Übersicht" || tab === "Statistiken" ? <><ActivityCards count={server.count} /><article className={styles.panel}><h2>Modulstatus</h2><p>{enabled.length} Module aktiv</p><div className={styles.moduleLinks}>{enabled.map((name) => <button key={name} type="button" onClick={() => setTab(name)}><Check size={15} /> {name}</button>)}</div></article></> :
        <article className={styles.panel}><h2>{tab === "Einrichtung" ? "Servereinstellungen" : "Moduleinstellungen"}</h2><p>{selected.detail}</p>{tab === "Einrichtung" ? <label className={styles.field}>Beispielkanal<select><option># allgemein</option><option># team</option><option># support</option></select></label> : <div className={styles.toggleRow}><span>{tab} aktivieren</span><button className={styles.switch} type="button" role="switch" aria-label={`${tab} aktivieren`} aria-checked={isActive} onClick={() => setEnabled(isActive ? enabled.filter((name) => name !== tab) : [...enabled, tab])}><i /></button></div>}</article>}
    </section>
    {assistant && <Assistant close={() => setAssistant(false)} />}
  </main>;
}

function BugReport() {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [submitted, setSubmitted] = useState(false);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
  }
  return <main className={styles.bugs}><h1>Fehler melden</h1><p>Formularvorschau. Für eine echte Meldung gibt es den <a href={SUPPORT_INVITE} target="_blank" rel="noreferrer">CloudTIX-Support</a>.</p>
    <form className={styles.panel} onSubmit={submit}>
      <label className={styles.field}>Titel <input required maxLength={120} value={title} onChange={(event) => { setTitle(event.target.value); setSubmitted(false); }} placeholder="Kurze Beschreibung des Fehlers" /><small>{title.length}/120</small></label>
      <label className={styles.field}>Beschreibung <textarea required maxLength={3000} rows={6} value={description} onChange={(event) => { setDescription(event.target.value); setSubmitted(false); }} placeholder="Was ist passiert und wie lässt es sich nachstellen?" /><small>{description.length}/3000</small></label>
      <label className={styles.field}>Bereich <select><option>Allgemein</option><option>Webseite</option><option>Dashboard</option><option>Discord-Bot</option></select></label>
      <label className={styles.field}>Screenshot (optional) <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" /></label>
      <button type="submit" className={styles.primary}><Send size={17} /> Probe abschließen</button>
      {submitted && <p role="status">Formular geprüft. Die Eingaben bleiben in dieser Vorschau.</p>}
    </form>
  </main>;
}

export function DesignPreview({ initialView, initialServer }: { initialView?: string; initialServer?: string }) {
  const [view, setView] = useState(() => parseView(initialView));
  const [serverIndex, setServerIndex] = useState(() => parseServer(initialServer));
  const [cookieRequest, setCookieRequest] = useState(0);
  useEffect(() => {
    const sync = () => {
      const params = new URLSearchParams(window.location.search);
      setView(parseView(params.get("ansicht") ?? undefined));
      setServerIndex(parseServer(params.get("server") ?? undefined));
    };
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);

  function open(next: View, index = 0) {
    if (next === view) return;
    const params = new URLSearchParams();
    if (next !== "start") params.set("ansicht", next);
    if (next === "dashboard") params.set("server", String(index));
    window.history.pushState(null, "", params.size ? `${PATH}?${params}` : PATH);
    setView(next);
    setServerIndex(index);
    window.scrollTo({ top: 0 });
  }

  return <div className={styles.preview} data-design-preview data-theme-fixed="dark">
    <header className={styles.topbar}>
      <Brand onClick={() => open("start")} />
      <nav aria-label="Vorschau-Navigation">
        <button type="button" aria-current={view === "start" ? "page" : undefined} onClick={() => open("start")}>Startseite</button>
        <button type="button" aria-current={["server", "dashboard", "login"].includes(view) ? "page" : undefined} onClick={() => open("login")}>Dashboard</button>
        <button type="button" aria-current={view === "bugs" ? "page" : undefined} onClick={() => open("bugs")}><Bug size={16} /> <span>Fehler melden</span></button>
      </nav>
      <div className={styles.topActions}><button type="button" className={styles.iconButton} onClick={() => setCookieRequest((value) => value + 1)} aria-label="Cookie-Einstellungen öffnen"><Cookie size={19} /></button><LanguageSwitcher compactLabel graphite /></div>
    </header>
    {view === "start" && <Landing open={open} dashboard={() => open("dashboard")} />}
    {view === "login" && <Login open={open} />}
    {view === "server" && <ServerPicker select={(index) => open("dashboard", index)} />}
    {view === "dashboard" && <Dashboard index={serverIndex} back={() => open("server")} />}
    {view === "bugs" && <BugReport />}
    <footer className={styles.footer}><span>CloudTIX · Designvorschau</span><Link href="/privacy">Datenschutz</Link><Link href="/">Reguläre Website <ExternalLink size={13} /></Link></footer>
    <CookieHinweis showRequest={cookieRequest} />
  </div>;
}
