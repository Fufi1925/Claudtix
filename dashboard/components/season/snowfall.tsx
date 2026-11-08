"use client";

import { useEffect, useRef } from "react";
import { ChristmasSnow, createSnowLedge, snowEdgeY, SNOW_LIMITS, type SnowLedge } from "@/lib/christmas-snow";
import { WEBSITE_REDUCED_MOTION_QUERY } from "@/lib/website-motion";

const SURFACES = '[data-snow-surface], .cloudtix-workspace-card, .cloudtix-admin-card, .docs-reading > article, .command-row, .team-member, .legal-section, .public-account > section, main section.rounded-2xl, main section.rounded-3xl';
const EXCLUDED = '[data-snow-exclude], [role="dialog"], [data-popover-layer], [data-theme-fixed="dark"]:not([data-new-homepage]), [data-cloudy-layer]';
type Entry = { element: HTMLElement; ledge: SnowLedge };

export default function Snowfall({ paused }: { paused: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const pausedRef = useRef(paused);
  const refresh = useRef<(() => void) | null>(null);
  useEffect(() => { pausedRef.current = paused; refresh.current?.(); }, [paused]);

  useEffect(() => {
    const node = canvas.current;
    const context = node?.getContext("2d", { alpha: true });
    if (!node || !context) return;
    const snow = new ChristmasSnow(innerWidth, innerHeight);
    const records = new Map<HTMLElement, SnowLedge>();
    const owners = new Map<SnowLedge, HTMLElement>();
    const animations = new Map<HTMLElement, Animation>();
    let visible: Entry[] = [], frame = 0, lastFrame = 0, measuredAt = -Infinity, dirty = true, alive = true;
    let ratio = 1;
    const reduced = matchMedia(WEBSITE_REDUCED_MOTION_QUERY);
    const allowed = () => !pausedRef.current && !document.hidden && !reduced.matches && !document.querySelector('.mono-workspace[data-motion-paused="true"], .cloudtix-public-site[data-public-paused="true"], .cloudtix-public-site[data-public-motion="off"]');

    const resize = () => {
      snow.width = innerWidth; snow.height = innerHeight;
      ratio = Math.min(devicePixelRatio || 1, 1.5);
      node.width = Math.round(innerWidth * ratio); node.height = Math.round(innerHeight * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      dirty = true;
      invalidate();
    };
    const place = (element: HTMLElement, cloudy: boolean): Entry | null => {
      const rect = element.getBoundingClientRect();
      if (rect.width < (cloudy ? 30 : 130) || rect.height < 25 || rect.bottom < 0 || rect.top > innerHeight || rect.right < 0 || rect.left > innerWidth) return null;
      const css = getComputedStyle(element);
      if (css.visibility === "hidden" || css.display === "none" || Number(css.opacity) < .1) return null;
      if (cloudy && element.closest('.is-paused, .is-touring, .is-guiding, [data-paused="true"]')) return null;
      if (!cloudy) {
        // Snow cannot rest on an edge hidden behind a sticky bar or overlay.
        const hit = document.elementFromPoint(Math.max(1, Math.min(innerWidth - 1, rect.left + rect.width / 2)), Math.max(1, rect.top + 3));
        if (!hit || !element.contains(hit)) return null;
      }
      const inset = cloudy ? rect.width * .24 : Math.min(24, parseFloat(css.borderTopLeftRadius) * .65 || 8);
      const width = cloudy ? rect.width * .43 : rect.width - inset * 2;
      const x = rect.left + inset, y = rect.top + (cloudy ? rect.height * .155 : 0);
      let ledge = records.get(element);
      if (!ledge) { ledge = createSnowLedge(x, y, width, cloudy, cloudy ? rect.height * .15 : 0); records.set(element, ledge); }
      ledge.x = x; ledge.y = y; ledge.width = width; ledge.bend = cloudy ? rect.height * .15 : 0;
      owners.set(ledge, element);
      return { element, ledge };
    };
    const measure = () => {
      for (const [element, ledge] of records) if (!element.isConnected) { records.delete(element); owners.delete(ledge); }
      visible = [];
      // Cloudy's geometry is refreshed separately each frame while she moves.
      for (const element of document.querySelectorAll<HTMLElement>('[data-snow-cloudy]')) {
        const entry = place(element, true); if (entry) visible.push(entry);
      }
      for (const element of document.querySelectorAll<HTMLElement>(SURFACES)) {
        if (visible.length >= SNOW_LIMITS.ledges) break;
        if (element.closest(EXCLUDED) || element.matches('button, input, textarea') || element.matches('a:not([data-snow-surface])')) continue;
        const entry = place(element, false); if (entry) visible.push(entry);
      }
      if (records.size > 120) for (const [element, ledge] of records) {
        if (records.size <= 120) break;
        if (!visible.some(entry => entry.element === element)) { records.delete(element); owners.delete(ledge); }
      }
      dirty = false;
    };
    const paint = () => {
      context.clearRect(0, 0, snow.width, snow.height);
      for (const { ledge } of visible) {
        if (ledge.cloudy && !allowed()) continue;
        if (!ledge.heights.some(height => height > .04)) continue;
        const points = ledge.heights.map((height, i) => ({ x: ledge.x + i / (ledge.heights.length - 1) * ledge.width, y: snowEdgeY(ledge, i / (ledge.heights.length - 1)) - height }));
        context.beginPath(); context.moveTo(points[0].x, points[0].y);
        for (let i = 1; i < points.length; i++) context.lineTo(points[i].x, points[i].y);
        for (let i = points.length - 1; i >= 0; i--) context.lineTo(points[i].x, snowEdgeY(ledge, i / (points.length - 1)) + .8);
        context.closePath(); context.fillStyle = '#f1f7fa'; context.shadowColor = '#759dba66'; context.shadowBlur = 2; context.fill(); context.shadowBlur = 0;
      }
      for (const flake of snow.flakes) {
        context.beginPath(); context.arc(flake.x, flake.y, flake.radius, 0, Math.PI * 2); context.fillStyle = `rgba(239,247,252,${flake.alpha})`; context.fill();
      }
      for (const particle of snow.dust) {
        context.beginPath(); context.arc(particle.x, particle.y, 1.4, 0, Math.PI * 2); context.fillStyle = `rgba(245,250,255,${Math.min(1, particle.life)})`; context.fill();
      }
    };
    const shake = (ledge: SnowLedge) => {
      const element = owners.get(ledge);
      if (!element || animations.has(element) || typeof element.animate !== "function") return;
      element.dataset.snowShaking = "true";
      const animation = element.animate([
        { rotate: '0deg', translate: '0 0' }, { rotate: '-7deg', translate: '-2px 0' },
        { rotate: '7deg', translate: '2px 0' }, { rotate: '-5deg', translate: '-2px 0' },
        { rotate: '4deg', translate: '1px 0' }, { rotate: '0deg', translate: '0 0' },
      ], { duration: 860, easing: 'ease-in-out' });
      animations.set(element, animation);
      void animation.finished.catch(() => {}).then(() => {
        if (animations.get(element) === animation) { animations.delete(element); delete element.dataset.snowShaking; }
      });
    };
    const tick = (time: number) => {
      frame = 0;
      if (!alive || !allowed()) return;
      if (lastFrame && time - lastFrame < 32) { frame = requestAnimationFrame(tick); return; }
      const dt = lastFrame ? (time - lastFrame) / 1000 : 0;
      lastFrame = time;
      if (dirty || time - measuredAt > 600) { measure(); measuredAt = time; }
      for (const entry of visible) if (entry.ledge.cloudy) place(entry.element, true);
      const ledges = visible.map(entry => entry.ledge).sort((a, b) => a.y - b.y);
      for (const ledge of snow.step(dt, ledges)) shake(ledge);
      paint();
      frame = requestAnimationFrame(tick);
    };
    const sync = () => {
      if (frame) cancelAnimationFrame(frame);
      frame = 0; lastFrame = 0; dirty = true;
      const running = allowed(); node.dataset.snowRunning = String(running);
      if (running) frame = requestAnimationFrame(tick);
      else {
        for (const [element, animation] of animations) { animation.cancel(); delete element.dataset.snowShaking; }
        animations.clear(); snow.flakes = []; snow.dust = []; measure(); paint();
      }
    };
    const invalidate = () => {
      dirty = true;
      if (!allowed() && !frame && !document.hidden) frame = requestAnimationFrame(() => { frame = 0; measure(); paint(); });
    };
    const changes = new MutationObserver(mutations => {
      invalidate();
      if (mutations.some(mutation => ['data-motion-paused', 'data-public-paused', 'data-public-motion'].includes(mutation.attributeName || ''))) sync();
    });
    changes.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'hidden', 'open', 'data-motion-paused', 'data-public-paused', 'data-public-motion'] });
    resize(); sync(); refresh.current = sync;
    addEventListener('resize', resize); addEventListener('scroll', invalidate, { passive: true, capture: true });
    document.addEventListener('visibilitychange', sync); reduced.addEventListener('change', sync);
    return () => {
      alive = false; refresh.current = null; cancelAnimationFrame(frame); changes.disconnect();
      removeEventListener('resize', resize); removeEventListener('scroll', invalidate, true);
      document.removeEventListener('visibilitychange', sync); reduced.removeEventListener('change', sync);
      for (const [element, animation] of animations) { animation.cancel(); delete element.dataset.snowShaking; }
      records.clear(); owners.clear(); context.clearRect(0, 0, snow.width, snow.height);
    };
  }, []);

  return <canvas ref={canvas} className="christmas-snowfall" aria-hidden="true" data-no-translate data-snowfall />;
}
