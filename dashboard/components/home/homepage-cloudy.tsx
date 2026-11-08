"use client";
import { WEBSITE_REDUCED_MOTION_QUERY } from "@/lib/website-motion";


import React from "react";
import { CloudyHatArt } from "@/components/cloudy/cloudy-hat";
import { CloudyClothingArt } from "@/components/cloudy/cloudy-clothing";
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
      <span className={styles.floating} aria-hidden="true" data-snow-cloudy="">
        <svg
          className={styles.face}
          viewBox="0 0 120 90"
          fill="none"
          aria-hidden="true"
        >
          <g className={styles.figure}>
            <path
              data-snow-shape="cloud"
              d="M29 77C15 77 6 68 6 57c0-10 7-19 18-21 2-13 12-22 25-22 11 0 20 6 25 15 3-2 7-3 11-3 12 0 22 10 22 22v1c6 2 10 7 10 13 0 9-8 15-19 15H29Z"
              fill="#fff"
              stroke="#dce6ef"
              strokeWidth="1.6"
            />
            <path
              d="M29 39c1-10 9-17 18-17"
              stroke="#fff"
              strokeWidth="4"
              strokeLinecap="round"
              opacity=".85"
            />
            <path
              d="M18 64c3 6 7 8 14 8h65c7 0 12-2 15-6"
              stroke="#eef3f9"
              strokeWidth="3"
              strokeLinecap="round"
            />
            <CloudyClothingArt outfit="raincoat" />
            <g className={styles.eyes}>
              <g className={styles.openEyes}>
                <ellipse cx="44" cy="51" rx="8.2" ry="9" fill="#edf3f9" />
                <ellipse cx="77" cy="51" rx="8.2" ry="9" fill="#edf3f9" />
                <g className={styles.pupils}>
                  <ellipse cx="44" cy="51" rx="3.8" ry="5.7" fill="#283449" />
                  <ellipse cx="77" cy="51" rx="3.8" ry="5.7" fill="#283449" />
                  <circle cx="45.3" cy="49.8" r="1.4" fill="#fff" />
                  <circle cx="78.3" cy="49.8" r="1.4" fill="#fff" />
                </g>
              </g>
              <g className={styles.winkEyes}>
                <path
                  d="M39 51q5 5 10 0"
                  stroke="#283449"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
                <ellipse cx="77" cy="51" rx="3.8" ry="5.7" fill="#283449" />
                <circle cx="78.3" cy="49.8" r="1.4" fill="#fff" />
              </g>
              <g className={styles.happyEyes}>
                <path
                  d="M39 53q5-8 10 0M72 53q5-8 10 0"
                  stroke="#283449"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                />
              </g>
            </g>
            <ellipse
              className={styles.cheek}
              cx="32"
              cy="62"
              rx="7"
              ry="3.2"
              fill="#ffbecf"
            />
            <ellipse
              className={styles.cheek}
              cx="89"
              cy="62"
              rx="7"
              ry="3.2"
              fill="#ffbecf"
            />
            <path
              className={styles.idleMouth}
              d="M56 63q5 5 10 0"
              stroke="#283449"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <g className={styles.happyMouth}>
              <path d="M53 61q8 14 16 0Z" fill="#283449" />
              <path d="M57 66q4-3 8 0-4 5-8 0Z" fill="#ff9cba" />
            </g>
            <g className={styles.crown}>
              <CloudyHatArt hat="crown" />
            </g>
            <g className={styles.glasses} stroke="#283449" strokeWidth="2.4">
              <path
                d="M32 44h21v13q-10 8-20-1Zm35 0h22v12q-11 9-21 1Z"
                fill="#34465d"
              />
              <path d="M54 47q6-4 13 0M27 45h6m56 0h5" />
              <path d="m37 48 8-1m28 1 8-1" stroke="#a9cfff" opacity=".7" />
            </g>
            <g className={styles.hand}>
              <path
                d="M105 60q8 2 9-4l2-9q1-3 3-1l-1 9q4 8-3 12l-8 2"
                fill="#fff"
                stroke="#dce6ef"
                strokeWidth="1.4"
                strokeLinecap="round"
              />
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
