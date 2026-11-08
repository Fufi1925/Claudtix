"use client";

import { useEffect, useRef } from "react";
import { ChristmasSnow, createSnowLedge, seedNavbarSnow, snowEdgeY, SNOW_LIMITS, type SnowLedge } from "@/lib/christmas-snow";
import { cloudSnowEnvelope } from "@/lib/snow-outline";
import { WEBSITE_REDUCED_MOTION_QUERY } from "@/lib/website-motion";

const SURFACES = '[data-snow-surface], .cloudtix-workspace-card, .cloudtix-admin-card, .docs-reading > article, .command-row, .team-member, .legal-section, .public-account > section, main section.rounded-2xl, main section.rounded-3xl';
const NAVBARS = '[data-public-nav], .dashboard-topbar, .mono-topbar, [data-snow-navbar]';
const EXCLUDED = '[data-snow-exclude], [role="dialog"], [data-popover-layer], [data-theme-fixed="dark"]:not([data-new-homepage]), [data-cloudy-layer]';
type Entry = { element: HTMLElement; ledge: SnowLedge };

export default function Snowfall({ paused, speed }: { paused: boolean; speed: number }) {
  const canvas = useRef<HTMLCanvasElement>(null), pausedRef = useRef(paused), speedRef = useRef(speed), refresh = useRef<(() => void) | null>(null);
  useEffect(() => { speedRef.current = speed; }, [speed]);
  useEffect(() => { pausedRef.current = paused; refresh.current?.(); }, [paused]);
  useEffect(() => {
    const node = canvas.current, context = node?.getContext("2d", { alpha: true });
    if (!node || !context) return;
    const snow = new ChristmasSnow(innerWidth, innerHeight), records = new Map<HTMLElement, SnowLedge>(), owners = new Map<SnowLedge, HTMLElement>();
    const animations = new Map<HTMLElement, Animation>(), lengths = new WeakMap<SVGGeometryElement, number>();
    let visible: Entry[] = [], frame = 0, lastFrame = 0, measuredAt = -Infinity, dirty = true, scrolled = false, alive = true;
    const reduced = matchMedia(WEBSITE_REDUCED_MOTION_QUERY);
    const allowed = () => !pausedRef.current && !document.hidden && !reduced.matches && !document.querySelector('.mono-workspace[data-motion-paused="true"], .cloudtix-public-site[data-public-paused="true"], .cloudtix-public-site[data-public-motion="off"]');

    const cloudOutline = (element: HTMLElement) => {
      const points: Array<{ x: number; y: number }> = [];
      let angle = 0;
      for (const shape of element.querySelectorAll<SVGGeometryElement>('[data-snow-shape]')) {
        const matrix = shape.getScreenCTM();
        if (!matrix) continue;
        if (shape.dataset.snowShape === 'cloud') angle = Math.atan2(matrix.b, matrix.a) * 180 / Math.PI;
        let length = lengths.get(shape);
        if (!length) { length = shape.getTotalLength(); lengths.set(shape, length); }
        const samples = shape.dataset.snowShape === 'hat' ? 30 : 54;
        for (let i = 0; i <= samples; i++) {
          const point = shape.getPointAtLength(length * i / samples);
          points.push({ x: matrix.a * point.x + matrix.c * point.y + matrix.e, y: matrix.b * point.x + matrix.d * point.y + matrix.f });
        }
      }
      const outline = cloudSnowEnvelope(points);
      return outline ? { ...outline, angle } : null;
    };
    const place = (element: HTMLElement, cloudy: boolean, navbar = false, dt = 0): Entry | null => {
      const rect = element.getBoundingClientRect();
      if (rect.width < (cloudy ? 30 : 130) || rect.height < 20 || rect.bottom < 0 || rect.top > innerHeight || rect.right < 0 || rect.left > innerWidth) return null;
      const css = getComputedStyle(element);
      if (css.visibility === 'hidden' || css.display === 'none' || Number(css.opacity) < .1) return null;
      if (cloudy && element.closest('.is-paused, .is-touring, .is-guiding, [data-paused="true"]')) return null;
      if (!cloudy) {
        const hit = document.elementFromPoint(Math.max(1, Math.min(innerWidth - 1, rect.left + rect.width / 2)), Math.max(1, rect.top + 3));
        if (!hit || !element.contains(hit)) return null;
      }
      const outline = cloudy ? cloudOutline(element) : null;
      const inset = cloudy ? rect.width * .24 : Math.min(28, parseFloat(css.borderTopLeftRadius) * .65 || 8);
      const x = outline?.x ?? rect.left + inset, y = outline?.y ?? rect.top + (cloudy ? rect.height * .155 : 0);
      const width = outline?.width ?? (cloudy ? rect.width * .43 : rect.width - inset * 2);
      let ledge = records.get(element);
      if (!ledge) {
        ledge = createSnowLedge(x, y, width, cloudy, cloudy && !outline ? rect.height * .15 : 0);
        if (navbar) seedNavbarSnow(ledge);
        records.set(element, ledge);
      } else if (cloudy && allowed()) snow.moveCloud(ledge, x - ledge.x, y - ledge.y, outline?.angle || 0, dt);
      ledge.x = x; ledge.y = y; ledge.width = width; ledge.contour = outline?.contour;
      owners.set(ledge, element);
      return { element, ledge };
    };
    const measure = (movementDt = 0) => {
      for (const [element, ledge] of records) if (!element.isConnected) {
        if (allowed()) snow.releaseSnow(ledge);
        records.delete(element); owners.delete(ledge);
      }
      visible = [];
      for (const element of document.querySelectorAll<HTMLElement>('[data-snow-cloudy]')) {
        const entry = place(element, true, false, movementDt); if (entry) visible.push(entry);
      }
      for (const element of document.querySelectorAll<HTMLElement>(NAVBARS)) {
        const entry = place(element, false, true); if (entry) visible.push(entry);
      }
      for (const element of document.querySelectorAll<HTMLElement>(SURFACES)) {
        if (visible.length >= SNOW_LIMITS.ledges) break;
        if (element.closest(EXCLUDED) || element.matches('button, input, textarea') || element.matches('a:not([data-snow-surface])')) continue;
        const entry = place(element, false); if (entry && !visible.some(item => item.element === element)) visible.push(entry);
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
        if (ledge.cloudy && !allowed() || !ledge.heights.some(height => height > .04)) continue;
        const points = ledge.heights.map((height, i) => ({ x: ledge.x + i / (ledge.heights.length - 1) * ledge.width, y: snowEdgeY(ledge, i / (ledge.heights.length - 1)) - height }));
        context.beginPath(); context.moveTo(points[0].x, points[0].y);
        for (let i = 1; i < points.length; i++) context.quadraticCurveTo(points[i - 1].x, points[i - 1].y, (points[i - 1].x + points[i].x) / 2, (points[i - 1].y + points[i].y) / 2);
        context.lineTo(points.at(-1)!.x, points.at(-1)!.y);
        for (let i = points.length - 1; i >= 0; i--) context.lineTo(points[i].x, snowEdgeY(ledge, i / (points.length - 1)) + .7);
        context.closePath(); context.fillStyle = '#f1f4fa'; context.shadowColor = '#7484a359'; context.shadowBlur = 1.5; context.fill(); context.shadowBlur = 0;
      }
      for (const flake of snow.flakes) {
        context.beginPath(); context.arc(flake.x, flake.y, flake.radius, 0, Math.PI * 2); context.fillStyle = `rgba(239,244,252,${flake.alpha})`; context.fill();
      }
      for (const particle of snow.dust) {
        context.beginPath(); context.ellipse(particle.x, particle.y, particle.radius, particle.radius * .8, 0, 0, Math.PI * 2); context.fillStyle = `rgba(245,248,255,${Math.min(.95, particle.life / .6)})`; context.fill();
      }
    };
    const shake = (ledge: SnowLedge) => {
      const element = owners.get(ledge);
      if (!element || animations.has(element) || typeof element.animate !== 'function') return;
      element.dataset.snowShaking = 'true';
      const animation = element.animate([
        { rotate: '0deg', translate: '0 0', scale: '1' }, { rotate: '-8deg', translate: '-3px -1px', scale: '.98 1.02' },
        { rotate: '9deg', translate: '4px 0', scale: '1.02 .98' }, { rotate: '-7deg', translate: '-3px 0' },
        { rotate: '5deg', translate: '2px 0' }, { rotate: '-2deg', translate: '-1px 0' }, { rotate: '0deg', translate: '0 0', scale: '1' },
      ], { duration: 740, easing: 'ease-in-out' });
      animations.set(element, animation);
      void animation.finished.catch(() => {}).then(() => {
        if (animations.get(element) === animation) { animations.delete(element); delete element.dataset.snowShaking; }
      });
    };
    const tick = (time: number) => {
      frame = 0; if (!alive || !allowed()) return;
      if (lastFrame && time - lastFrame < 32) { frame = requestAnimationFrame(tick); return; }
      const dt = lastFrame ? (time - lastFrame) / 1000 : 0; lastFrame = time;
      if (dirty || time - measuredAt > 500) { measure(scrolled ? 0 : dt); measuredAt = time; }
      else for (const entry of visible) if (entry.ledge.cloudy) place(entry.element, true, false, dt);
      scrolled = false;
      const ledges = visible.map(entry => entry.ledge).sort((a, b) => a.y - b.y);
      for (const ledge of snow.step(dt, ledges, speedRef.current)) shake(ledge);
      paint(); frame = requestAnimationFrame(tick);
    };
    const sync = () => {
      cancelAnimationFrame(frame); frame = 0; lastFrame = 0; dirty = true;
      const running = allowed(); node.dataset.snowRunning = String(running);
      if (running) frame = requestAnimationFrame(tick);
      else {
        for (const [element, animation] of animations) { animation.cancel(); delete element.dataset.snowShaking; }
        animations.clear(); snow.flakes = []; snow.dust = []; measure(); paint();
      }
    };
    const invalidate = () => { dirty = true; if (!allowed() && !frame && !document.hidden) frame = requestAnimationFrame(() => { frame = 0; measure(); paint(); }); };
    const onScroll = () => { scrolled = true; invalidate(); };
    const resize = () => {
      snow.width = innerWidth; snow.height = innerHeight;
      const ratio = Math.min(devicePixelRatio || 1, 1.5);
      node.width = Math.round(innerWidth * ratio); node.height = Math.round(innerHeight * ratio); context.setTransform(ratio, 0, 0, ratio, 0, 0); invalidate();
    };
    const changes = new MutationObserver(mutations => {
      invalidate(); if (mutations.some(mutation => ['data-motion-paused', 'data-public-paused', 'data-public-motion'].includes(mutation.attributeName || ''))) sync();
    });
    changes.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'hidden', 'open', 'data-motion-paused', 'data-public-paused', 'data-public-motion'] });
    resize(); sync(); refresh.current = sync;
    addEventListener('resize', resize); addEventListener('scroll', onScroll, { passive: true, capture: true });
    document.addEventListener('visibilitychange', sync); reduced.addEventListener('change', sync);
    return () => {
      alive = false; refresh.current = null; cancelAnimationFrame(frame); changes.disconnect();
      removeEventListener('resize', resize); removeEventListener('scroll', onScroll, true);
      document.removeEventListener('visibilitychange', sync); reduced.removeEventListener('change', sync);
      for (const [element, animation] of animations) { animation.cancel(); delete element.dataset.snowShaking; }
      records.clear(); owners.clear(); context.clearRect(0, 0, snow.width, snow.height);
    };
  }, []);
  return <canvas ref={canvas} className="christmas-snowfall" aria-hidden="true" data-no-translate data-snowfall />;
}
