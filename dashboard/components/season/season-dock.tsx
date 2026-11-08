"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { House } from "lucide-react";
import { usePathname } from "next/navigation";
import { useWebsiteSeason } from "./website-season-provider";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { SantaHatDrawing } from "@/components/cloudy/cloudy-hat";
import { placeSeasonDock, type DockBox } from "@/lib/season-dock-placement";

export function SeasonDock() {
  const { mode, choose, available } = useWebsiteSeason();
  const { language } = useLanguage();
  const pathname = usePathname();
  const root = useRef<HTMLElement>(null);
  const [position, setPosition] = useState<DockBox | null>(null);
  const en = language === "en";
  useEffect(() => {
    if (!available) { setPosition(null); return; }
    let queued = 0;
    const measure = () => {
      queued = 0;
      const element = root.current;
      if (!element) return;
      if (document.querySelector('dialog[open], [aria-modal="true"], .cloudy-layer.is-touring, .cloudy-layer.is-guiding')) { setPosition(null); return; }
      const viewport = window.visualViewport;
      const offsetX = viewport?.offsetLeft || 0, offsetY = viewport?.offsetTop || 0;
      const style = getComputedStyle(element);
      const safeBottom = parseFloat(style.getPropertyValue('--dock-safe-bottom')) || 0;
      const width = viewport?.width || innerWidth, height = (viewport?.height || innerHeight) - safeBottom;
      const obstacles: DockBox[] = [];
      const selectors = 'button,a,input,textarea,select,main p,main label,main h1,main h2,main h3,main h4,main h5,main h6,[role="switch"],[data-dashboard-save-bar],[data-floating-obstacle],[data-sonner-toast],[data-popover-layer],[data-dashboard-surface],.cloudtix-workspace-navigation,.cloudtix-admin-navigation,.mono-sidebar,[class~="fixed"]';
      for (const other of document.querySelectorAll<HTMLElement>(selectors)) {
        if (element.contains(other)) continue;
        const rect = other.getBoundingClientRect();
        if (rect.width < 1 || rect.height < 1 || rect.bottom <= offsetY || rect.top >= offsetY + height || rect.right <= offsetX || rect.left >= offsetX + width) continue;
        const css = getComputedStyle(other);
        if (css.display === 'none' || css.visibility === 'hidden' || Number(css.opacity) < .1) continue;
        obstacles.push({ left: rect.left - offsetX, top: rect.top - offsetY, right: rect.right - offsetX, bottom: rect.bottom - offsetY });
      }
      const placed = placeSeasonDock(width, height, obstacles);
      const next = placed ? { left: placed.left + offsetX, right: placed.right + offsetX, top: placed.top + offsetY, bottom: placed.bottom + offsetY } : null;
      setPosition(old => JSON.stringify(old) === JSON.stringify(next) ? old : next);
    };
    const schedule = () => { if (!queued) queued = requestAnimationFrame(measure); };
    const changes = new MutationObserver(schedule);
    changes.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'open', 'hidden', 'aria-modal'] });
    const sizes = new ResizeObserver(schedule); sizes.observe(document.body);
    addEventListener('resize', schedule); addEventListener('scroll', schedule, { capture: true, passive: true });
    window.visualViewport?.addEventListener('resize', schedule); window.visualViewport?.addEventListener('scroll', schedule);
    const timer = setInterval(schedule, 700); schedule();
    return () => {
      cancelAnimationFrame(queued); clearInterval(timer); changes.disconnect(); sizes.disconnect();
      removeEventListener('resize', schedule); removeEventListener('scroll', schedule, true);
      window.visualViewport?.removeEventListener('resize', schedule); window.visualViewport?.removeEventListener('scroll', schedule);
    };
  }, [available, pathname]);
  useLayoutEffect(() => { window.dispatchEvent(new Event('cloudtix:cloudy-avoidance')); }, [position]);
  return <aside ref={root} className="season-dock" data-season-dock data-no-translate role="group" aria-label={en ? 'Website design' : 'Website-Design'} aria-hidden={!position || undefined} inert={!position || undefined} style={{ left: position?.left || 0, top: position?.top || 0, visibility: position ? 'visible' : 'hidden' }}>
    <button type="button" disabled={!available} aria-pressed={mode === 'normal'} aria-label={en ? 'Normal design' : 'Normales Design'} title={en ? 'Normal design' : 'Normales Design'} onClick={() => choose('normal')}><House size={20} aria-hidden="true" /></button>
    <button type="button" disabled={!available} aria-pressed={mode === 'christmas'} aria-label={en ? 'Christmas design' : 'Weihnachtsdesign'} title={en ? 'Christmas design' : 'Weihnachtsdesign'} onClick={() => choose('christmas')}><svg viewBox="20 -12 75 48" width="31" height="24" aria-hidden="true"><SantaHatDrawing /></svg></button>
  </aside>;
}
