"use client";

import { useRef, useState } from "react";
import { Check, LayoutDashboard, Music2, Pause, Play, Settings2, SkipForward, Ticket, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { brandAsset } from "@/lib/brand";
import styles from "./dashboard-product-demo.module.css";

type Copy = (de: string, en: string) => string;

/** Real shared dashboard controls with local sample data. No session,
 * server connection or write request is needed to explore the product. */
export function DashboardProductDemo({ copy }: { copy: Copy }) {
  const [tab, setTab] = useState(0);
  const [tickets, setTickets] = useState(true);
  const [claimed, setClaimed] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [track, setTrack] = useState(0);
  const tabs = useRef<Array<HTMLButtonElement | null>>([]);
  const items = [
    { label: copy("Übersicht", "Overview"), icon: LayoutDashboard },
    { label: "Tickets", icon: Ticket },
    { label: copy("Musik", "Music"), icon: Music2 },
  ];
  const tracks = ["CloudTIX Sessions · Morning", "CloudTIX Sessions · Evening"];
  return <div className={styles.preview} data-product-demo>
    <div className={styles.caption}>
      <span>{copy("Dashboard ausprobieren", "Explore the dashboard")}</span>
      <span>{copy("Beispieldaten · keine Serveränderungen", "Sample data · no server changes")}</span>
    </div>
    <div className={styles.window}>
      <div className={styles.topbar}>
        <span className={styles.brand}><img src={brandAsset("icon-192.png")} width={26} height={26} alt="" />CloudTIX</span>
        <span>{copy("Beispielserver", "Sample server")}</span>
        <span className={styles.avatar} aria-hidden="true">M</span>
      </div>
      <div className={styles.workspace}>
        <nav className={styles.nav} role="tablist" aria-label={copy("Dashboard-Beispiel", "Dashboard example")}>
          {items.map((item, i) => <button key={item.label} type="button" role="tab" id={`product-tab-${i}`}
            aria-controls={`product-panel-${i}`} aria-selected={tab === i} tabIndex={tab === i ? 0 : -1}
            ref={node => { tabs.current[i] = node; }} onClick={() => setTab(i)}
            onKeyDown={event => {
              const next = event.key === "ArrowRight" ? (i + 1) % items.length : event.key === "ArrowLeft" ? (i + items.length - 1) % items.length : event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 : null;
              if (next === null) return;
              event.preventDefault(); setTab(next); tabs.current[next]?.focus();
            }}><item.icon size={17} aria-hidden="true" /><span>{item.label}</span></button>)}
        </nav>
        <div className={styles.content} role="tabpanel" id={`product-panel-${tab}`} aria-labelledby={`product-tab-${tab}`} tabIndex={0}>
          <header className={styles.heading}><h2>{tab === 0 ? copy("Dein Server im Überblick", "Your server at a glance") : tab === 1 ? copy("Support organisieren", "Organize support") : copy("Gemeinsam Musik hören", "Listen together")}</h2>
            <p>{tab === 0 ? copy("Module verwalten und offene Anfragen finden.", "Manage modules and find open requests.") : tab === 1 ? copy("Anfragen zuweisen und im Team bearbeiten.", "Assign requests and work on them together.") : copy("Wiedergabe und Warteschlange direkt steuern.", "Control playback and your queue.")}</p>
          </header>
          {tab === 0 && <>
            <div className={styles.metrics}>
              {[{ name: copy("Mitglieder", "Members"), value: "248", icon: Users }, { name: copy("Offene Tickets", "Open tickets"), value: claimed ? "2" : "3", icon: Ticket }, { name: copy("Aktive Module", "Active modules"), value: tickets ? "8" : "7", icon: Settings2 }].map(item => <div key={item.name}><span><item.icon size={16} aria-hidden="true" />{item.name}</span><strong data-numeric>{item.value}</strong></div>)}
            </div>
            <Card className={styles.moduleCard}><CardHeader><CardTitle>{copy("Deine Module", "Your modules")}</CardTitle></CardHeader><CardContent>
              <div className={styles.moduleRow}><div><Ticket size={18} aria-hidden="true" /><span><strong>{copy("Ticket-System", "Ticket system")}</strong><small>{copy("Supportanfragen in Discord sammeln", "Collect support requests in Discord")}</small></span></div><Switch checked={tickets} onCheckedChange={setTickets} aria-label={copy("Ticket-System im Beispiel aktivieren", "Enable ticket system in example")} /></div>
              <div className={styles.moduleRow}><div><Music2 size={18} aria-hidden="true" /><span><strong>{copy("Musik", "Music")}</strong><small>{copy("Titel suchen und gemeinsam hören", "Find tracks and listen together")}</small></span></div><button type="button" onClick={() => setTab(2)}>{copy("Öffnen", "Open")}</button></div>
            </CardContent></Card>
            <p className={styles.feedback} role="status">{tickets ? copy("Tickets sind im Beispiel eingeschaltet.", "Tickets are enabled in this example.") : copy("Tickets sind im Beispiel ausgeschaltet.", "Tickets are disabled in this example.")}</p>
          </>}
          {tab === 1 && <Card className={styles.ticketCard}><CardHeader><CardTitle>{copy("Offene Supportanfrage", "Open support request")}</CardTitle></CardHeader><CardContent>
            <div className={styles.request}><span className={styles.avatar} aria-hidden="true">M</span><div><strong>Mia</strong><p>{copy("Ich brauche Hilfe bei der Einrichtung.", "I need help with setup.")}</p></div></div>
            <div className={styles.requestFooter}><code>#support-0042</code><Button size="sm" onClick={() => setClaimed(true)} disabled={claimed}>{claimed ? <Check size={16} /> : <Users size={16} />}{claimed ? copy("Übernommen", "Claimed") : copy("Übernehmen", "Claim request")}</Button></div>
            <p className={styles.feedback} role="status">{claimed ? copy("Beispiel: Die Anfrage ist jetzt dir zugewiesen.", "Example: This request is now assigned to you.") : copy("Noch niemandem zugewiesen.", "Not assigned yet.")}</p>
          </CardContent></Card>}
          {tab === 2 && <Card className={styles.musicCard}><CardHeader><CardTitle>{copy("Musik steuern", "Control music")}</CardTitle></CardHeader><CardContent>
            <div className={styles.track}><span><Music2 size={26} aria-hidden="true" /></span><div><strong>{tracks[track]}</strong><p role="status">{playing ? copy("Beispiel · Wiedergabe läuft", "Example · Playing") : copy("Beispiel · Pausiert", "Example · Paused")}</p></div></div>
            <div className={styles.progress} aria-hidden="true"><span /></div>
            <div className={styles.musicControls}><Button variant="outline" size="sm" onClick={() => setPlaying(value => !value)}>{playing ? <Pause size={16} /> : <Play size={16} />}{playing ? copy("Pause", "Pause") : copy("Fortsetzen", "Resume")}</Button><Button variant="outline" size="sm" onClick={() => { setTrack(value => 1 - value); setPlaying(true); }}><SkipForward size={16} />{copy("Nächster Titel", "Next track")}</Button></div>
            <p className={styles.feedback}>{copy("Bedienbeispiel ohne Audiowiedergabe.", "Control example without audio playback.")}</p>
          </CardContent></Card>}
        </div>
      </div>
    </div>
  </div>;
}
