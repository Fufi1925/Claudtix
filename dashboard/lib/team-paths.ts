export const TEAM_PATH = "/team";
export const TEAM_APPLY_PATH = "/team/apply";
/** These two pages bring their own Cloudy, so the roaming one stays away. */
export const isTeamPath = (pathname: string) =>
  [TEAM_PATH, TEAM_APPLY_PATH].includes(pathname.replace(/\/$/, ""));
