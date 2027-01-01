"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { publicPageDesign } from "@/lib/public-page-design";
import { SYSTEM_REDUCED_MOTION_QUERY, WEBSITE_REDUCED_MOTION_QUERY } from "@/lib/website-motion";
import "./public-website-surface.css";
import "./public-pages.css";

/** One public backdrop. Dashboard routes keep their existing layout and palette. */
export function PublicWebsiteSurface({ children, maintenance = false }: { children: React.ReactNode; maintenance?: boolean }) {
  const pathname = usePathname();
  const publicPage = maintenance || pathname !== "/dashboard" && !pathname.startsWith("/dashboard/") && !pathname.startsWith("/api/");
  const highlight = useRef<HTMLDivElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  const design = maintenance ? "maintenance" : publicPageDesign(pathname);

  useEffect(() => {
    const root = surface.current;
    if (!root || !design || design === "home") return;
    if (!("IntersectionObserver" in window)) { root.dataset.publicMotion = "off"; return; }
    const media = window.matchMedia(design === "honeypot" ? SYSTEM_REDUCED_MOTION_QUERY : WEBSITE_REDUCED_MOTION_QUERY);
    const pending = new Set<Element>();
    const seen = new WeakSet<Element>();
    const delays = new WeakMap<Element, number>();
    const animations = new Set<Animation>();
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) if (entry.isIntersecting) {
        const element = entry.target;
        pending.delete(element); observer.unobserve(element);
        if (media.matches || document.hidden || element.contains(document.activeElement) || !("animate" in element)) continue;
        const variant = element.getAttribute("data-public-reveal");
        const transform = variant === "drift" ? "translate3d(30px,16px,0) rotate(2deg)" : variant === "line" ? "scaleX(.86)" : "translate3d(0,26px,0)";
        // Web Animations do not mutate SSR attributes or styles. A streamed
        // child can therefore hydrate without our observer changing its HTML.
        const animation = element.animate([
          { opacity: 0, transform, transformOrigin: "left" },
          { opacity: 1, transform: "none", transformOrigin: "left" },
        ], { duration: 750, delay: delays.get(element) || 0, easing: "cubic-bezier(.2,.7,.2,1)", fill: "backwards" });
        animations.add(animation);
        animation.onfinish = animation.oncancel = () => { animations.delete(animation); };
      }
    }, { threshold: 0, rootMargin: "0px 0px -28px 0px" });
    const collect = () => {
      if (document.hidden) return;
      root.querySelectorAll<HTMLElement>("[data-public-reveal]").forEach((element, index) => {
        if (seen.has(element)) return;
        seen.add(element);
        const box = element.getBoundingClientRect();
        if (!media.matches && (box.top >= innerHeight - 28 || box.bottom <= 0)) { delays.set(element, (index % 4) * 55); pending.add(element); observer.observe(element); }
      });
    };
    const state = () => {
      root.dataset.publicMotion = media.matches ? "off" : "on";
      root.dataset.publicPaused = String(document.hidden);
      if (document.hidden || media.matches) { observer.disconnect(); for (const animation of animations) animation.cancel(); }
      else for (const element of pending) observer.observe(element);
      collect();
    };
    const changes = new MutationObserver(records => { if (records.some(r => [...r.addedNodes].some(n => n.nodeType === 1))) collect(); });
    state(); changes.observe(root, { childList: true, subtree: true });
    document.addEventListener("visibilitychange", state); media.addEventListener("change", state);
    return () => { observer.disconnect(); for (const animation of animations) animation.cancel(); changes.disconnect(); document.removeEventListener("visibilitychange", state); media.removeEventListener("change", state); };
  }, [design, pathname]);

  useEffect(() => {
    if (!publicPage) return;
    const layer = highlight.current;
    if (!layer) return;
    const mouse = window.matchMedia("(hover: hover) and (pointer: fine)");
    let frame = 0;
    let x = 0;
    let y = 0;

    const clear = () => {
      window.cancelAnimationFrame(frame);
      frame = 0;
      layer.style.opacity = "0";
    };
    const move = (event: PointerEvent) => {
      if (!mouse.matches || event.pointerType === "touch") return;
      x = event.clientX;
      y = event.clientY;
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        layer.style.setProperty("--dot-pointer-x", `${x}px`);
        layer.style.setProperty("--dot-pointer-y", `${y}px`);
        layer.style.opacity = "1";
        frame = 0;
      });
    };
    const visibility = () => { if (document.hidden) clear(); };
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("blur", clear);
    document.documentElement.addEventListener("pointerleave", clear);
    document.addEventListener("visibilitychange", visibility);
    mouse.addEventListener("change", clear);
    return () => {
      clear();
      window.removeEventListener("pointermove", move);
      window.removeEventListener("blur", clear);
      document.documentElement.removeEventListener("pointerleave", clear);
      document.removeEventListener("visibilitychange", visibility);
      mouse.removeEventListener("change", clear);
    };
  }, [publicPage, pathname]);

  if (!publicPage) return <>{children}</>;

  return (
    <div ref={surface} className="cloudtix-public-site" data-public-design={design}>
      {design && design !== "home" && <div className="public-cloud-sky" aria-hidden="true"><i /><i /><i /></div>}
      <div className="cloudtix-dot-backdrop" aria-hidden="true">
        <div className="cloudtix-dot-grid" />
        <div ref={highlight} className="cloudtix-dot-grid cloudtix-dot-highlight" />
      </div>
      {children}
    </div>
  );
}
