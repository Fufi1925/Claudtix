import type { SetupLanguage } from "@/lib/guild-setup";

export const FLAG_WIDTH = 72;
export const FLAG_HEIGHT = 48;

/** Drawn flags: Windows shows no flag emoji. */
export function FlagArt({ language }: { language: SetupLanguage }) {
  return language === "de" ? <>
    <path fill="#1d1d1f" d="M0 0h72v16.2H0z" /><path fill="#d8232f" d="M0 16h72v16.2H0z" /><path fill="#f6c52f" d="M0 32h72v16H0z" />
  </> : <>
    <path fill="#1f3a7d" d="M0 0h72v48H0z" />
    <path stroke="#fff" strokeWidth="9.6" d="m0 0 72 48M72 0 0 48" />
    {/* The thin red lines turn around the centre, as on the real flag. */}
    <path fill="#cf2137" d="M0 0 24 16h7L7 0H0zM72 0 48 16h-5.4L66.5 0H72zM0 48l24-16h5.4L5.5 48H0zM72 48 48 32h-7l24 16h7z" />
    <path stroke="#fff" strokeWidth="16" d="M36 0v48M0 24h72" />
    <path stroke="#cf2137" strokeWidth="9.6" d="M36 0v48M0 24h72" />
  </>;
}

export function FlagMark({ language, className }: { language: SetupLanguage; className?: string }) {
  return <svg viewBox={`0 0 ${FLAG_WIDTH} ${FLAG_HEIGHT}`} className={className} fill="none" aria-hidden="true"><FlagArt language={language} /></svg>;
}
