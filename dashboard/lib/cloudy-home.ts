/** Decorative, local coordination between the homepage mascots and the pet. */
export const CLOUDY_HOME_TARGET_SELECTOR = "[data-cloudy-home-target]";
export const CLOUDY_HOME_DESKTOP_MOTION_QUERY =
  "(min-width: 768px) and (pointer: fine)";
export const CLOUDY_HOME_REACTION_EVENT = "cloudtix:cloudy-home-reaction";
export const CLOUDY_HOME_PLAY_REQUEST_EVENT = "cloudtix:cloudy-home-play-request";

export type CloudyHomePlay = "hello" | "dance" | "highfive" | "peekaboo";
export type CloudyHomeReaction = {
  id: string;
  play: CloudyHomePlay;
  phase: "approach" | "play" | "leave";
};
export type CloudyHomePlayRequest = { id: string };
