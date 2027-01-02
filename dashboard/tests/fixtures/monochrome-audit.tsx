import "@/app/globals.css";
import React from "react";
import { createRoot } from "react-dom/client";
import { Toaster } from "sonner";
import DashboardLayout from "@/app/dashboard/layout";
import { GuildSetupBoundary } from "@/components/dashboard/setup/setup-boundary";
import { GuildModuleStatus } from "@/components/dashboard/guild-module-status";
import { GuildTabFrame } from "@/components/dashboard/guild-tab-frame";
import { MonochromeGuildHeader } from "@/components/dashboard/monochrome-guild-header";
import { GuildHeader } from "@/components/dashboard/guild-header";
import { LanguageProvider, useLanguage } from "@/lib/i18n/LanguageContext";
import { translateWebsiteText } from "@/lib/i18n/dom-translations";
import { isMonochromeGuild } from "@/lib/monochrome-workspace";
import { auditRoutes } from "./monochrome-audit-routes";
import { api, usePathname } from "./monochrome-audit-runtime";
import { navigate } from "./monochrome-runtime";
class Boundary extends React.Component<
  { children: React.ReactNode },
  { error: string }
> {
  state = { error: "" };
  static getDerivedStateFromError(error: Error) {
    return { error: error.message };
  }
  componentDidCatch(error: Error, info: any) {
    (window as any).auditError = {
      message: error.message,
      stack: info.componentStack,
    };
  }
  render() {
    return this.state.error ? (
      <p data-audit-error>{this.state.error}</p>
    ) : (
      this.props.children
    );
  }
}
function Content() {
  const pathname = usePathname(),
    guildId = pathname.split("/")[3],
    route = pathname.split("/").slice(4).join("/");
  const { language, setLanguage } = useLanguage();
  const [node, setNode] = React.useState<React.ReactNode>(null),
    [guild, setGuild] = React.useState<any>(null);
  (window as any).auditTranslate = (text: string) =>
    translateWebsiteText(text, language);
  (window as any).monoNavigate = navigate;
  (window as any).monoLanguage = setLanguage;
  (window as any).auditRoutes = Object.keys(auditRoutes);
  React.useEffect(() => {
    let alive = true;
    setNode(null);
    setGuild(null);
    (window as any).auditError = null;
    (window as any).auditMissing = [];
    (window as any).auditCalls = [];
    (window as any).auditRedirect = null;
    const entry = (auditRoutes as any)[route];
    Promise.all([
      api.getGuildDetails(guildId),
      entry
        .load()
        .then(async (m: any) =>
          entry.async || m.default.constructor.name === "AsyncFunction"
            ? await m.default({ params: { guildId } })
            : React.createElement(m.default, { params: { guildId } }),
        ),
    ])
      .then(([g, n]) => {
        if (alive) {
          setGuild(g);
          setNode(n);
        }
      })
      .catch((e) => {
        if (alive) {
          (window as any).auditError = { message: e.message, stack: e.stack };
          setNode(<p data-audit-error>{e.message}</p>);
        }
      });
    return () => {
      alive = false;
    };
  }, [guildId, route]);
  if (!guild || !node)
    return <div data-audit-loading>{node || "Loading actual route"}</div>;
  return (
    <GuildSetupBoundary
      guildId={guildId}
      canEdit
      initial={{ guild_id: guildId, language, prefix: ">", seen: true }}
    >
      <div className="cloudtix-workspace-guild-content space-y-6">
        {isMonochromeGuild(guildId) ? (
          <MonochromeGuildHeader guild={guild} isOwner />
        ) : (
          <GuildHeader guild={guild} isOwner />
        )}
        <GuildModuleStatus guildId={guildId}>
          <GuildTabFrame guildId={guildId}>
            <Boundary key={pathname}>
              <div data-audit-route={route}>{node}</div>
            </Boundary>
          </GuildTabFrame>
        </GuildModuleStatus>
      </div>
    </GuildSetupBoundary>
  );
}
createRoot(document.getElementById("root")!).render(
  <LanguageProvider initialLanguage="en">
    <Toaster />
    <DashboardLayout>
      <Content />
    </DashboardLayout>
  </LanguageProvider>,
);
