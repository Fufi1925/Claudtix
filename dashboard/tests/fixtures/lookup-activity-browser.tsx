import "@/app/globals.css";
import React from "react";
import { createRoot } from "react-dom/client";
import { notifyLocaleChange } from "@/lib/i18n/locale";
import { OwnerLookupResults } from "@/components/dashboard/owner-lookup-results";

const guild = "1530378233579704370",
  at = 1790848800;
const activity: any = {
  events: Array.from({ length: 45 }, (_, index) => ({
    id: `verification:${index}`,
    kind: index % 2 ? "dashboard_sign_in" : "verification_success",
    source: index % 2 ? "dashboard" : "verification",
    table: index % 2 ? "account_sessions" : "verification_logs",
    at: at - index,
    guild_id: index % 2 ? "" : guild,
    method: "oauth",
    outcome: "success",
    ...(index % 2
      ? {
          device_class: "mobile",
          device: "Chrome auf Android",
          entry_path: "/dashboard",
        }
      : {}),
  })),
  verifications: [
    {
      guild_id: guild,
      latest_success_at: at,
      method: "oauth",
      current_status: "not_verified",
      role_ids: [],
      verification_count: 23,
    },
  ],
  login: {
    first_seen: at - 1000,
    last_seen: at,
    login_count: 120,
    last_path: "/dashboard",
  },
  sources: [
    {
      id: "verifications",
      table: "verification.db / verification_logs",
      status: "available",
      retained_count: 23,
    },
    {
      id: "sessions",
      table: "account_security.db / account_sessions",
      status: "available",
      retained_count: 22,
    },
  ],
  retention_days: 90,
  per_source_limit: 200,
  activity_limit: 1000,
  retrieved_at: at,
};
const result: any = {
  profile: {
    user_id: "1303627964734246944",
    username: "Synthetic User",
    display_name: "Synthetic User",
    found: true,
    avatar: null,
    banner: null,
    accent_color: null,
    global_name: null,
    discriminator: "0",
    primary_guild: null,
    avatar_decoration: null,
    avatar_decoration_sku_id: null,
    is_bot: false,
    created_at: at - 100000,
    snowflake_created_at: at - 100000,
    public_badges: [],
    public_flags: 0,
    is_system: false,
    fetched_from_discord: true,
  },
  bot: {
    guilds: [],
    guilds_checked: 2,
    members_intent: true,
    cached_member_data: true,
    ban: null,
  },
  dashboard: activity.login,
  oauth: {
    source: "dashboard",
    captured_at: at,
    expires_at: at + 86400,
    scopes: ["identify", "guilds", "email"],
    complete: true,
    profile: {
      id: "1303627964734246944",
      email: "person@example.test",
      email_verified: true,
    },
    guilds: [
      {
        id: guild,
        name: "Synthetic Server",
        owner: false,
        permissions: "0",
        icon: null,
      },
    ],
  },
  public_sources: [],
  retrieved_at: at,
  activity,
};
export default function Image({ src, alt, ...props }: any) {
  return <img src={src} alt={alt} style={{ maxWidth: "100%" }} />;
}
function App() {
  const [key, setKey] = React.useState(0);
  return (
    <main className="mx-auto max-w-6xl p-4 text-white">
      <div className="mb-5 flex gap-4">
        {["en", "de"].map((lang) => (
          <button
            key={lang}
            data-language={lang}
            onClick={() => {
              document.documentElement.lang = lang;
              notifyLocaleChange();
              setKey(key + 1);
            }}
          >
            {lang}
          </button>
        ))}
        <button
          data-no-email
          onClick={() => {
            result.oauth.scopes = ["identify", "guilds"];
            result.oauth.profile = {};
            setKey(key + 1);
          }}
        >
          No email
        </button>
      </div>
      <OwnerLookupResults
        key={key}
        result={result}
        busy={false}
        onRefresh={() => {}}
      />
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
