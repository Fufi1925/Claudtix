"use client";
import { WEBSITE_REDUCED_MOTION_QUERY } from "@/lib/website-motion";


import React from "react";
import { CloudyHatArt } from "@/components/cloudy/cloudy-hat";
import { CloudyBody } from "@/components/cloudy/cloudy-body";
import { CloudyClothingArt } from "@/components/cloudy/cloudy-clothing";
import { CloudyGlassesArt } from "@/components/cloudy/cloudy-face";
import { useCloudyPaint } from "@/components/cloudy/cloudy-materials";
import {
  CLOUDY_HOME_DESKTOP_MOTION_QUERY,
  CLOUDY_HOME_PLAY_REQUEST_EVENT,
  CLOUDY_HOME_REACTION_EVENT,
  type CloudyHomePlay,
  type CloudyHomeReaction,
} from "@/lib/cloudy-home";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import styles from "./homepage-cloudy.module.css";

const PLAYS: CloudyHomePlay[] = ["hello", "dance", "highfive", "peekaboo"];
type Scene = {
  play: CloudyHomePlay;
  phase: CloudyHomeReaction["phase"] | "idle";
};
const IDLE: Scene = { play: "hello", phase: "idle" };

/** Homepage artwork has its own motion, coordinated with the optional roaming pet. */
export function HomepageCloudy({
  id,
  className = "",
  compact = false,
}: {
  id: "hero" | "companion" | "premium" | "final";
  className?: string;
  compact?: boolean;
}) {
  const { language } = useLanguage();
  const { id: paintId, fill } = useCloudyPaint();
  const en = language === "en";
  const root = React.useRef<HTMLButtonElement>(null);
  const timeout = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const nextPlay = React.useRef(0);
  const lastInteraction = React.useRef(0);
  const sceneRef = React.useRef<Scene>(IDLE);
  const [scene, setScene] = React.useState<Scene>(IDLE);
  const [onScreen, setOnScreen] = React.useState(false);
  const [pageVisible, setPageVisible] = React.useState(true);
  const [reduced, setReduced] = React.useState(false);
  const active = onScreen && pageVisible;

  const showScene = React.useCallback((value: Scene, duration: number) => {
    if (timeout.current) clearTimeout(timeout.current);
    sceneRef.current = value;
    setScene(value);
    timeout.current = setTimeout(() => {
      sceneRef.current = IDLE;
      setScene(IDLE);
      timeout.current = null;
    }, duration);
  }, []);

  React.useEffect(() => {
    const element = root.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setOnScreen(entry.isIntersecting && entry.intersectionRatio > 0.12);
      },
      { threshold: [0, 0.12, 0.5] },
    );
    observer.observe(element);
    const media = window.matchMedia(WEBSITE_REDUCED_MOTION_QUERY);
    const desktop = window.matchMedia(CLOUDY_HOME_DESKTOP_MOTION_QUERY);
    const motion = () => setReduced(media.matches && !desktop.matches);
    const visibility = () => setPageVisible(!document.hidden);
    motion();
    visibility();
    media.addEventListener("change", motion);
    desktop.addEventListener("change", motion);
    document.addEventListener("visibilitychange", visibility);
    const react = (event: Event) => {
      const detail = (event as CustomEvent<CloudyHomeReaction>).detail;
      if (
        !detail ||
        detail.id !== id ||
        !PLAYS.includes(detail.play) ||
        !["approach", "play", "leave"].includes(detail.phase)
      )
        return;
      showScene(
        { play: detail.play, phase: detail.phase },
        detail.phase === "leave" ? 1100 : 12000,
      );
    };
    window.addEventListener(CLOUDY_HOME_REACTION_EVENT, react);
    return () => {
      observer.disconnect();
      media.removeEventListener("change", motion);
      desktop.removeEventListener("change", motion);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener(CLOUDY_HOME_REACTION_EVENT, react);
      if (timeout.current) clearTimeout(timeout.current);
    };
  }, [id, showScene]);

  const play = () => {
    // A local trick works even when the visitor has hidden the roaming Cloudy.
    const chosen = PLAYS[nextPlay.current++ % PLAYS.length];
    lastInteraction.current = Date.now();
    showScene({ play: chosen, phase: "play" }, 4500);
    window.dispatchEvent(
      new CustomEvent(CLOUDY_HOME_PLAY_REQUEST_EVENT, { detail: { id } }),
    );
  };
  const greet = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (
      event.pointerType === "touch" ||
      reduced ||
      sceneRef.current.phase !== "idle" ||
      Date.now() - lastInteraction.current < 5000
    )
      return;
    lastInteraction.current = Date.now();
    showScene({ play: "hello", phase: "play" }, 1800);
  };

  const lines = {
    hello: en ? "Hey, you!" : "Hey, du!",
    dance: en ? "A little cloud dance?" : "Ein kleiner Wolkentanz?",
    highfive: en ? "Cloud five!" : "Wolken-High-five!",
    peekaboo: en ? "Peekaboo!" : "Kuckuck!",
  };
  const speech =
    scene.phase === "approach"
      ? en
        ? "Oh, a visitor!"
        : "Oh, Besuch!"
      : scene.phase === "leave"
        ? en
          ? "See you, little cloud!"
          : "Bis bald, kleine Wolke!"
        : lines[scene.play];
  const label = en ? "Play with Cloudy" : "Mit Cloudy spielen";

  return (
    <button
      ref={root}
      type="button"
      className={`${styles.mascot} ${className}`}
      data-cloudy-home-target={id}
      data-cloudy-home-active={active && !reduced ? "true" : "false"}
      data-cloudy-home-visible={active ? "true" : "false"}
      data-scene={scene.phase === "play" ? scene.play : scene.phase}
      data-paused={!active || reduced ? "true" : "false"}
      data-compact={compact ? "true" : "false"}
      aria-label={label}
      title={label}
      onClick={play}
      onPointerEnter={greet}
    >
      <span className={styles.glow} aria-hidden="true" />
      <span className={styles.shadow} aria-hidden="true" />
      <span className={styles.floating} aria-hidden="true">
        <svg
          className={styles.face}
          viewBox="0 0 120 90"
          fill="none"
          aria-hidden="true"
        >
          <defs>
            <radialGradient id={`${paintId}-eye`} cx=".45" cy=".3" r=".75">
              <stop offset="0" stopColor="#fff" />
              <stop offset=".7" stopColor="#f1f5fb" />
              <stop offset="1" stopColor="#bccbe0" />
            </radialGradient>
            <radialGradient id={`${paintId}-pupil`} cx=".5" cy=".85" r=".9">
              <stop offset="0" stopColor="#5a7cb8" />
              <stop offset=".45" stopColor="#27365a" />
              <stop offset="1" stopColor="#111a31" />
            </radialGradient>
            <radialGradient id={`${paintId}-blush`}>
              <stop offset="0" stopColor="#ff8fb0" stopOpacity=".9" />
              <stop offset="1" stopColor="#ff8fb0" stopOpacity="0" />
            </radialGradient>
            <radialGradient id={`${paintId}-hand`} cx=".4" cy=".3" r=".78">
              <stop offset="0" stopColor="#fff" />
              <stop offset="1" stopColor="#b9cae2" />
            </radialGradient>
          </defs>
          <g className={styles.figure}>
            <CloudyBody />
            <CloudyClothingArt outfit="raincoat" />
            <g transform="translate(0 1)">
            <g className={styles.eyes}>
              <g className={styles.openEyes}>
                <ellipse cx="45" cy="47" rx="8.6" ry="9.6" fill={fill("eye")} />
                <ellipse cx="77" cy="47" rx="8.6" ry="9.6" fill={fill("eye")} />
                <g className={styles.pupils}>
                  <ellipse cx="45" cy="47.4" rx="4.9" ry="6.6" fill={fill("pupil")} />
                  <ellipse cx="77" cy="47.4" rx="4.9" ry="6.6" fill={fill("pupil")} />
                  <circle cx="46.8" cy="44.7" r="1.9" fill="#fff" />
                  <circle cx="78.8" cy="44.7" r="1.9" fill="#fff" />
                </g>
              </g>
              <g className={styles.winkEyes}>
                <path
                  d="M38.5 49.5Q45 41 51.5 49.5"
                  stroke="#232f4d"
                  strokeWidth="3.4"
                  strokeLinecap="round"
                />
                <ellipse cx="77" cy="47" rx="8.6" ry="9.6" fill={fill("eye")} />
                <ellipse cx="77" cy="47.4" rx="4.9" ry="6.6" fill={fill("pupil")} />
                <circle cx="78.8" cy="44.7" r="1.9" fill="#fff" />
              </g>
              <g className={styles.happyEyes}>
                <path
                  d="M38.5 50Q45 40.5 51.5 50M70.5 50Q77 40.5 83.5 50"
                  stroke="#232f4d"
                  strokeWidth="3.4"
                  strokeLinecap="round"
                />
              </g>
            </g>
            <ellipse className={styles.cheek} cx="31" cy="58" rx="8.5" ry="5" fill={fill("blush")} />
            <ellipse className={styles.cheek} cx="91" cy="58" rx="8.5" ry="5" fill={fill("blush")} />
            <path
              className={styles.idleMouth}
              d="M55 59.5Q61 65.5 67 59.5"
              stroke="#232f4d"
              strokeWidth="2.7"
              strokeLinecap="round"
            />
            <g className={styles.happyMouth}>
              <path d="M52.5 57.5Q61 60.5 69.5 57.5Q69 68 61 68T52.5 57.5Z" fill="#3a2440" />
              <path d="M56 64.7Q61 60.8 66 64.7Q64 67.4 61 67.4T56 64.7Z" fill="#ff8fae" />
            </g>
            </g>
            <g className={styles.crown}>
              <CloudyHatArt hat="crown" />
            </g>
            <g className={styles.glasses}>
              <g transform="translate(0 1)"><CloudyGlassesArt /></g>
            </g>
            <g className={styles.hand}>
              <ellipse cx="112" cy="54" rx="7.2" ry="6.4" fill={fill("hand")} stroke="#b4c5dd" strokeWidth=".9" />
              <ellipse cx="110" cy="51.4" rx="3" ry="1.8" fill="#fff" opacity=".7" />
            </g>
          </g>
          <g className={styles.sparkles} fill="#ffe5a3">
            <path
              className={styles.starOne}
              d="m10 23 2 5 5 2-5 2-2 5-2-5-5-2 5-2Z"
            />
            <path
              className={styles.starTwo}
              d="m108 18 1.5 4 4 1.5-4 1.5-1.5 4-1.5-4-4-1.5 4-1.5Z"
            />
            <path
              className={styles.starThree}
              d="m93 5 1 3 3 1-3 1-1 3-1-3-3-1 3-1Z"
            />
          </g>
          <g className={styles.musicNotes} fill="#ffe5a3">
            <path d="M14 42v-9l7-2v8h-2v-5l-3 1v7Z" />
            <ellipse cx="13" cy="42" rx="2.5" ry="1.6" />
            <ellipse cx="19" cy="39" rx="2.5" ry="1.6" />
            <path d="M104 38v-9l6 2v2l-4-1v6Z" />
            <ellipse cx="103" cy="38" rx="2.5" ry="1.6" />
          </g>
        </svg>
      </span>
      <span
        className={styles.bubble}
        data-show={scene.phase !== "idle" && active ? "true" : "false"}
        aria-hidden="true"
      >
        {speech}
      </span>
    </button>
  );
}
