"use client";
import { WEBSITE_REDUCED_MOTION_QUERY } from "@/lib/website-motion";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { CircleHelp, X } from "lucide-react";
import { useCloudy } from "@/components/cloudy/cloudy-provider";
import { CloudyFace } from "./cloudy/cloudy-face";
import s from "./ai-connect.module.css";

export function ConnectTour({storageKey, t}: {
  storageKey: string;
  t: (de:string, en:string) => string;
}) {
  const { accessories, ready } = useCloudy();
  const dialog = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState(-1);
  const steps = [
    ["overview", t("Hallo, ich bin Cloudy!", "Hi, I’m Cloudy!"), t("Ich zeige dir, wie du deine KI mit einem Discord-Server verbindest. Während der Tour wird noch nichts verbunden.", "I’ll show you how to connect your AI assistant to a Discord server. The tour won’t connect anything.")],
    ["address", t("Kopiere die Adresse", "Copy the address"), t("Nach der Tour kopierst du hier die MCP-Adresse. Damit findet deine KI den Zugang zu CloudTIX.", "After the tour, copy the MCP address here. It tells your assistant where to reach CloudTIX.")],
    ["settings", t("Füge CloudTIX hinzu", "Add CloudTIX"), t("Öffne in deiner KI die Einstellungen für MCP oder Connectors. Lege einen neuen Server an, füge die Adresse als URL ein und speichere sie.", "Open MCP or Connectors in your assistant’s settings. Add a server, paste the address into the URL field and save it.")],
    ["guide", t("Brauchst du die Anleitung?", "Need the guide?"), t("Mit diesem Button kopierst du den Link zur technischen Anleitung für deine KI. Für die Verbindung reicht die MCP-Adresse.", "This button copies a link to the technical guide for your assistant. You only need the MCP address to connect.")],
    ["prompt", t("Frag nach deinem Code", "Ask for your code"), t("Sende diese Frage im Chat deiner KI. Kopiere den 16-stelligen Code aus der Antwort. Er ist fünf Minuten gültig.", "Send this question in your AI chat. Copy the 16-character code from the reply. It expires in five minutes.")],
    ["server", t("Finde deinen Server", "Find your server"), t("Gib einen Teil des Namens oder die Discord-ID ein. Du siehst nur Server, die du verwaltest und auf denen CloudTIX installiert ist.", "Enter part of the name or the Discord ID. Only servers you manage that have CloudTIX installed appear here.")],
    ["list", t("Bestätige die Verbindung", "Confirm the connection"), t("Wähle deinen Server aus. Gib nur deinen eigenen Code ein und tippe auf „Verbinden“. Zu Beginn fragt die KI vor jeder Änderung nach.", "Select your server. Enter only your own code and choose Connect. At first, your assistant asks before each change.")],
  ];
  const target = steps[step]?.[0];
  const last = step === steps.length - 1;

  useEffect(() => {
    try { if (localStorage.getItem(storageKey)) return; } catch { return; }
    const root = dialog.current!.closest("section")!;
    let timer: number | undefined;
    function schedule() {
      clearTimeout(timer);
      if (document.readyState !== "complete" || document.hidden || !root.getClientRects().length) return;
      timer = window.setTimeout(() => {
        if (root.getClientRects().length && !document.hidden) setStep(0);
      }, 1000);
    }
    const observer = new ResizeObserver(schedule);
    if (step === -1 && ready) {
      observer.observe(root);
      window.addEventListener("load", schedule);
      document.addEventListener("visibilitychange", schedule);
    }
    return () => {
      clearTimeout(timer);
      observer.disconnect();
      window.removeEventListener("load", schedule);
      document.removeEventListener("visibilitychange", schedule);
    };
  }, [storageKey, step, ready]);

  const open = step >= 0;
  useLayoutEffect(() => {
    if (!open) return;
    const modal = dialog.current!;
    const pet = document.querySelector<HTMLElement>(".cloudy-pet.is-present");
    const start = pet?.getBoundingClientRect();
    modal.showModal();
    const face = modal.querySelector<HTMLElement>("." + s.cloud)!;
    const flight = modal.querySelector<HTMLElement>("." + s.flight)!;
    const frame = requestAnimationFrame(() => {
      if (matchMedia(WEBSITE_REDUCED_MOTION_QUERY).matches) return;
      const end = face.getBoundingClientRect();
      const x = start?.width ? start.left + (start.width-end.width)/2 : innerWidth-end.width-30;
      const y = start?.height ? start.top + (start.height-end.height)/2 : 40;
      Object.assign(flight.style, {width:end.width+"px", left:end.left+"px", top:end.top+"px"});
      const motion = flight.animate([
        {transform:`translate(${x-end.left}px,${y-end.top}px) rotate(10deg)`, opacity:1},
        {transform:"translateY(4px) rotate(-3deg)", opacity:1, offset:.88},
        {transform:"none", opacity:1}
      ], {duration:680, easing:"cubic-bezier(.22,.7,.25,1)"});
      motion.onfinish = () => { face.style.visibility = ""; };
    });
    if (!matchMedia(WEBSITE_REDUCED_MOTION_QUERY).matches) face.style.visibility = "hidden";
    return () => {
      cancelAnimationFrame(frame);
      flight.getAnimations().forEach(animation => animation.cancel());
      modal.close();
    };
  }, [open]);

  useLayoutEffect(() => {
    if (!target) return;
    const modal = dialog.current!;
    const root = modal.closest("section")!;
    const find = (name:string) => root.querySelector<HTMLElement>(`[data-tour="${name}"]`);
    const element = find(target) || find("server") || root;
    const card = modal.querySelector("article")!;
    const ring = modal.querySelector("i")!;
    function place() {
      if (!element.getClientRects().length) { setStep(-1); return; }
      const rect = element.getBoundingClientRect();
      const bounds = modal.getBoundingClientRect();
      const ceiling = Math.min(104, bounds.height * .16);
      const floor = card.getBoundingClientRect().top - 20;
      const height = Math.min(rect.height, Math.max(34, floor-ceiling));
      const y = ceiling + (floor-ceiling-height)/2;
      if (Math.abs(rect.top-y)>1) window.scrollBy({top:rect.top-y, behavior:"instant"});
      const box = element.getBoundingClientRect();
      const left = Math.max(4,box.left-5), top = Math.max(4,box.top-5);
      const right = Math.min(bounds.width-4,box.right+5), bottom = top+height+10;
      // Match the rounded border so no sharp corners of the page show through.
      const r = Math.min(20, (bottom-top)/2);
      const hole = `M${left+r} ${top} H${right-r} Q${right} ${top} ${right} ${top+r} V${bottom-r} Q${right} ${bottom} ${right-r} ${bottom} H${left+r} Q${left} ${bottom} ${left} ${bottom-r} V${top+r} Q${left} ${top} ${left+r} ${top} Z`;
      modal.style.setProperty("--hole", `path(evenodd, "M0 0 H${bounds.width} V${bounds.height} H0 Z ${hole}")`);
      Object.assign(ring.style, {left:left+"px", top:top+"px", width:right-left+"px", height:bottom-top+"px"});
    }
    if (target === "list") element.parentElement!.scrollTop = 0;
    card.scrollTop = 0;
    place();
    const observer = new ResizeObserver(place);
    observer.observe(element);
    observer.observe(card);
    observer.observe(modal);
    return () => observer.disconnect();
  }, [target]);

  function finish() {
    try { localStorage.setItem(storageKey, "1"); } catch { /* Private browsing */ }
    setStep(-1);
    dialog.current?.closest("section")?.scrollIntoView({block:"start"});
  }
  return <>
    <button onClick={() => setStep(0)}><CircleHelp size={18}/>{t("Tour starten","Start tour")}</button>
    <dialog ref={dialog} className={s.tour} aria-labelledby="tour-heading" onCancel={finish}>
      <i aria-hidden/>
      {open && <article>
        <div className={s.head}>
          <div className={s.cloud} aria-hidden><CloudyFace happy action={step === 0 ? "waving" : "idle"} accessories={accessories}/></div>
          <div aria-live="polite">
            <small>{step ? t(`Schritt ${step} von 6`, `Step ${step} of 6`) : "CloudTIX"}</small>
            <h3 id="tour-heading">{steps[step][1]}</h3>
          </div>
          <button onClick={finish} aria-label={t("Tour beenden","End tour")}><X size={20}/></button>
        </div>
        <progress value={step} max={steps.length-1} aria-label={t("Fortschritt","Progress")}/>
        <p key={step} aria-live="polite">{steps[step][2]}</p>
        <div className={s.controls}>
          <button onClick={() => step ? setStep(step-1) : finish()}>{step ? t("Zurück","Back") : t("Später","Later")}</button>
          <button className={s.primary} onClick={() => last ? finish() : setStep(step+1)}>
            {!step ? t("Tour beginnen","Begin tour") : last ? t("Einrichten","Get started") : t("Weiter","Next")}
          </button>
        </div>
      </article>}
      {open && <div className={s.flight} aria-hidden><CloudyFace happy action="waving" accessories={accessories}/></div>}
    </dialog>
  </>;
}
