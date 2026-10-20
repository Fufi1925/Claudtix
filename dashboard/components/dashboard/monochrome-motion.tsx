"use client";
import { useEffect, useState } from "react";
import { motion, useMotionValue, useSpring, useTransform } from "motion/react";
import { WEBSITE_REDUCED_MOTION_QUERY } from "@/lib/website-motion";

export function useStudioMotion() {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    const media = matchMedia(WEBSITE_REDUCED_MOTION_QUERY);
    const update = () => setEnabled(!document.hidden && !media.matches);
    update();
    media.addEventListener("change", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      media.removeEventListener("change", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);
  return enabled;
}

/** An original CSS 3D sculpture. Springs update transforms without React render loops. */
export function MonochromeSculpture() {
  const enabled = useStudioMotion(),
    x = useMotionValue(0),
    y = useMotionValue(0);
  const rotateX = useSpring(useTransform(y, [-0.5, 0.5], [12, -12]), {
    stiffness: 110,
    damping: 24,
  });
  const rotateY = useSpring(useTransform(x, [-0.5, 0.5], [-18, 18]), {
    stiffness: 110,
    damping: 24,
  });
  useEffect(() => {
    if (!enabled) {
      x.set(0);
      y.set(0);
      rotateX.jump(0);
      rotateY.jump(0);
    }
  }, [enabled, x, y, rotateX, rotateY]);
  return (
    <div
      className="mono-sculpture mono-orbit"
      aria-hidden="true"
      onPointerMove={(event) => {
        if (!enabled || event.pointerType === "touch") return;
        const box = event.currentTarget.getBoundingClientRect();
        x.set((event.clientX - box.left) / box.width - 0.5);
        y.set((event.clientY - box.top) / box.height - 0.5);
      }}
      onPointerLeave={() => {
        x.set(0);
        y.set(0);
      }}
    >
      <div className="mono-sculpture-halo" />
      <div className="mono-sculpture-floor" />
      <motion.div
        className="mono-sculpture-camera"
        style={{ rotateX, rotateY }}
      >
        <div className="mono-sculpture-assembly">
          <div className="mono-sculpture-ring mono-sculpture-ring-a" />
          <div className="mono-sculpture-ring mono-sculpture-ring-b" />
          <div className="mono-sculpture-ring mono-sculpture-ring-c" />
          <div className="mono-sculpture-pearl mono-orbit-core" />
          <span className="mono-sculpture-dot" />
        </div>
      </motion.div>
      <span className="mono-sculpture-coordinate">C / 01</span>
      <span className="mono-sculpture-caption">CLOUDTIX — STUDIO</span>
    </div>
  );
}
