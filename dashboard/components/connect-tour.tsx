"use client";
import { useLayoutEffect, useRef, useState } from "react";
import { CircleHelp } from "lucide-react";
import s from "./ai-connect.module.css";

export function ConnectTour({storageKey, t}: {
  storageKey: string;
  t: (de:string, en:string) => string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState(-1);
  const steps = [
    ["address", t("Adresse einfügen", "Add the address"), t("Kopiere die Adresse und füge sie in den Einstellungen deiner KI als neuen MCP-Server ein.", "Copy the address and add it as a new MCP server in your assistant’s settings.")],
    ["prompt", t("Code anfordern", "Request a code"), t("Sende diese Frage im Chat deiner KI. Der Code gilt fünf Minuten.", "Send this question in your AI chat. The code works for five minutes.")],
    ["server", t("Server auswählen", "Choose a server"), t("Suche nach Name oder ID. Wähle deinen Server, gib dort deinen eigenen Code ein und tippe auf „Verbinden“.", "Search by name or ID. Select your server, enter your own code and choose Connect.")],
  ];
  const target = steps[step]?.[0];
  useLayoutEffect(() => {
    try { if (!localStorage.getItem(storageKey)) setStep(0); } catch { /* Replay stays available. */ }
  }, [storageKey]);

  useLayoutEffect(() => {
    const modal = dialog.current!;
    const root = modal.closest("section")!;
    if (!target) return;
    const element = root.querySelector<HTMLElement>(`[data-tour="${target}"]`)!;
    const place = () => {
      if (!element.getClientRects().length) { setStep(-1); return; }
      const rect = element.getBoundingClientRect();
      const left = rect.left - 6, top = rect.top - 6;
      const right = rect.right + 6, bottom = rect.bottom + 6;
      modal.style.setProperty("--hole", `polygon(evenodd,0 0,100% 0,100% 100%,0 100%,0 0,${left}px ${top}px,${right}px ${top}px,${right}px ${bottom}px,${left}px ${bottom}px,${left}px ${top}px)`);
      Object.assign(modal.querySelector("i")!.style, {left:left+"px", top:top+"px", width:right-left+"px", height:bottom-top+"px"});
      const card = modal.querySelector("article")!;
      const below = innerHeight - bottom >= top;
      card.style.top = below ? bottom+16+"px" : "auto";
      card.style.bottom = below ? "auto" : innerHeight-top+16+"px";
      card.style.maxHeight = Math.max(100, (below ? innerHeight-bottom : top)-26)+"px";
      card.style.left = Math.max(12, Math.min(innerWidth-card.offsetWidth-12, (left+right-card.offsetWidth)/2))+"px";
    };
    if (!element.getClientRects().length) { setStep(-1); return; }
    element.scrollIntoView({block:"center", behavior:"instant"});
    modal.showModal();
    place();
    const observer = new ResizeObserver(place);
    observer.observe(element);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
      modal.close();
    };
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
      <article>
        <small>{step+1} / {steps.length}</small>
        <h3 id="tour-heading">{steps[step]?.[1]}</h3>
        <p>{steps[step]?.[2]}</p>
        <div className={s.actions}>
          {step < 2 && <button onClick={finish}>{t("Überspringen","Skip")}</button>}
          <button className={s.primary} onClick={() => step === 2 ? finish() : setStep(step+1)}>
            {step === 2 ? t("Los geht’s","Get started") : t("Weiter","Next")}
          </button>
        </div>
      </article>
    </dialog>
  </>;
}
