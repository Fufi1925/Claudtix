import React from "react";
import { SiteNav } from "@/components/site-nav";
import { PublicPageArt, PublicPageHeading } from "@/components/public-page-art";

/** Shared frame for the team overview and the individual profiles. */
export function TeamPageShell({ title, subtitle, design, children }: {
  title: string;
  subtitle?: string;
  design: "team" | "profile";
  children: React.ReactNode;
}) {
  const profile = design === "profile";
  return (
    <div className="min-h-screen overflow-x-clip bg-transparent text-slate-200 font-sans">
      <SiteNav />
      <main className={`public-container ${profile ? "profile-story" : ""}`} data-page-layout={design}>
        <header className={profile ? "" : "team-hero"}>
          <div><PublicPageHeading kind={design} title={title} subtitle={subtitle} /></div>
          {!profile && <PublicPageArt kind="team" />}
        </header>
        <div className={profile ? "profile-content" : ""}>{children}</div>
      </main>
    </div>
  );
}
