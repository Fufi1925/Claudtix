import "@/app/globals.css";
import React from "react";
import { createRoot } from "react-dom/client";
import DashboardLayout from "@/app/dashboard/layout";
import GuildOverviewPage from "@/app/dashboard/guild/[guildId]/page";
import { MonochromeGuildHeader } from "@/components/dashboard/monochrome-guild-header";
import { GuildHeader } from "@/components/dashboard/guild-header";
import { GuildTabFrame } from "@/components/dashboard/guild-tab-frame";
import { TeamUpdatePanel } from "@/components/dashboard/teamupdate-panel";
import { MessageColorPicker } from "@/components/dashboard/design-color-picker";
import { LanguageProvider, useLanguage } from "@/lib/i18n/LanguageContext";
import { isMonochromeGuild } from "@/lib/monochrome-workspace";
import { usePathname, navigate, api } from "./monochrome-runtime";
function Content() {
  const path = usePathname();
  const guildId = path.match(/^\/dashboard\/guild\/([^/]+)/)?.[1] || "";
  const route = path.split("/").slice(4).join("/");
  const [guild, setGuild] = React.useState<any>(null);
  const [color, setColor] = React.useState("#BE1FB6");
  const [message, setMessage] = React.useState("Welcome to our server.");
  const { setLanguage } = useLanguage();
  (window as any).monoNavigate = navigate;
  (window as any).monoLanguage = setLanguage;
  React.useEffect(() => {
    setGuild(null);
    api.getGuildDetails(guildId).then(setGuild);
  }, [guildId]);
  if (!guild) return <p>Loading fixture</p>;
  return (
    <div className="cloudtix-workspace-guild-content space-y-6">
      {isMonochromeGuild(guildId) ? (
        <MonochromeGuildHeader guild={guild} isOwner />
      ) : (
        <GuildHeader guild={guild} isOwner />
      )}
      <GuildTabFrame guildId={guildId}>
        {route === "teamupdate" ? (
          <TeamUpdatePanel guildId={guildId} />
        ) : route ? (
          <section
            data-fixture-form
            className="cloudtix-workspace-card rounded-3xl border border-slate-800 p-6 space-y-5"
          >
            <h2 className="text-xl text-white">Feature settings</h2>
            <label className="block">
              Message
              <textarea
                aria-label="Message"
                className="cloudtix-workspace-field w-full p-3 mt-3"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
              />
            </label>
            <MessageColorPicker
              label="Message colour"
              value={color}
              onChange={setColor}
            />
            <button
              className="bg-blue-500 px-5 py-3 rounded-xl"
              onClick={() => {
                (window as any).monoSavedMessage = message;
              }}
            >
              Save changes
            </button>
            <div
              data-theme-fixed="dark"
              data-discord-preview
              style={{ color: "#ff42bd", background: "#2b2d31", padding: 20 }}
            >
              Discord preview: custom colour preserved
            </div>
          </section>
        ) : (
          <GuildOverviewPage params={Promise.resolve({ guildId })} />
        )}
      </GuildTabFrame>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(
  <LanguageProvider initialLanguage="en">
    <DashboardLayout>
      <Content />
    </DashboardLayout>
  </LanguageProvider>,
);
