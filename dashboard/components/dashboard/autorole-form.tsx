"use client";

/**
 * Auto Role.
 *
 * What this replaces: an English form with a plain <Select> per list, a
 * save button at the bottom of the left column, and no way to tell that
 * a role would never be handed out. The two things that actually break
 * this feature -- the bot's own role sitting below the one you picked,
 * and a role with dangerous permissions -- were not mentioned anywhere.
 *
 * Same shape as the other rebuilt tabs: one save bar for the whole page,
 * and leaving with an unsaved change is refused.
 */

import React from "react";
import {
  AlertTriangle, Bot, Info, ShieldAlert, User, UserPlus, type LucideIcon,
} from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { api } from "@/lib/api";
import { AutoRoleConfig, DiscordRole } from "@/types/api";
import { MultiRolePicker } from "@/components/dashboard/pickers";
import {
  StickySaveBar, useDraft, useSaveGuard,
} from "@/components/dashboard/save-bar";

/** Permissions that make handing a role to everyone a bad idea. */
const DANGEROUS: Array<[bigint, string]> = [
  [BigInt(0x8), "Administrator"],
  [BigInt(0x20), "Server verwalten"],
  [BigInt(0x10000000), "Rollen verwalten"],
  [BigInt(0x10), "Kanäle verwalten"],
  [BigInt(0x4), "Bannen"],
  [BigInt(0x2), "Kicken"],
  [BigInt(0x2000), "Nachrichten verwalten"],
];

function dangersOf(role: any): string[] {
  if (!role?.permissions) return [];
  let bits: bigint;
  try {
    bits = BigInt(role.permissions);
  } catch {
    return [];
  }
  return DANGEROUS.filter(([bit]) => (bits & bit) === bit).map(([, name]) => name);
}

function Card({ icon: Icon, title, subtitle, children }: any) {
  return (
    <div className="cloudtix-workspace-card bg-[#151515] border border-slate-800 rounded-3xl p-4 sm:p-6 space-y-5">
      <div className="flex gap-3 min-w-0">
        <div className="h-10 w-10 rounded-2xl bg-primary/15 grid place-items-center shrink-0">
          <Icon className="h-5 w-5 text-primary" />
        </div>
        <div className="min-w-0">
          <p className="font-black text-white">{title}</p>
          {subtitle && (
            <p className="text-[12px] text-slate-400 mt-1 leading-relaxed">
              {subtitle}
            </p>
          )}
        </div>
      </div>
      {children}
    </div>
  );
}

function Warn({ children }: any) {
  return (
    <div className="rounded-xl bg-amber-500/[0.06] border border-amber-500/20 p-3.5 flex gap-2.5">
      <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
      <div className="text-[12px] text-amber-200/80 leading-relaxed">{children}</div>
    </div>
  );
}

// Keep the picker mounted as the draft changes. Recreating the component for
// each render would drop the active search and keyboard focus after one choice.
function JoinRoleList({ guildId, title, hint, prompt, icon: Icon, ids, issues, onChange }: {
  guildId: string;
  title: string;
  hint: string;
  prompt: string;
  icon: LucideIcon;
  ids: string[];
  issues: string[];
  onChange: (ids: string[]) => void;
}) {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <div className="p-2.5 rounded-xl bg-primary/10 text-primary">
          <Icon className="h-5 w-5" aria-hidden />
        </div>
        <div className="min-w-0">
          <h2 className="font-bold text-white text-sm">{title}</h2>
          <p className="text-sm text-slate-500">{hint}</p>
        </div>
        <span className="ml-auto text-sm font-medium tabular-nums text-slate-500 shrink-0" aria-live="polite">
          {ids.length} / 10
        </span>
      </div>
      <MultiRolePicker guildId={guildId} placeholder={prompt} maxSelected={10} value={ids} onChange={onChange} />
      {issues.length > 0 && <Warn>
        <ul className="list-disc pl-4 space-y-1">
          {issues.map((problem, i) => <li key={i}>{problem}</li>)}
        </ul>
      </Warn>}
    </div>
  );
}

export function AutoRoleForm({
  initialConfig,
  roles,
  guildId,
}: {
  initialConfig: AutoRoleConfig;
  roles: DiscordRole[];
  guildId: string;
}) {
  const en = useLanguage().language === "en";
  const d = useDraft<{ humans: string[]; bots: string[] }>({
    humans: initialConfig.humans || [],
    bots: initialConfig.bots || [],
  });
  const guard = useSaveGuard(d.dirty, "autorole-save-bar");

  const byId = (id: string) => roles.find((r) => String(r.id) === String(id));

  // The bot can only hand out roles below its own highest one. Discord
  // refuses silently otherwise, which is the single most common reason
  // this feature "does nothing". The API reports the bot's own top
  // position on every role; guessing it from "managed" roles would also
  // match every other bot's role.
  const botTop = roles[0]?.bot_top_position ?? 0;

  const problems = (ids: string[]) => {
    const out: string[] = [];
    for (const id of ids) {
      const role = byId(id);
      if (!role) {
        out.push(`Eine gewählte Rolle (${id}) gibt es nicht mehr.`);
        continue;
      }
      if (botTop > 0 && (role.position || 0) >= botTop) {
        out.push(
          `„${role.name}“ steht über der Bot-Rolle — Discord lässt den Bot ` +
            "sie nicht vergeben."
        );
      }
      const danger = dangersOf(role);
      if (danger.length) {
        out.push(
          `„${role.name}“ gibt jedem neuen Mitglied: ${danger.join(", ")}.`
        );
      }
    }
    return out;
  };

  const save = d.commit(async (values) => {
    if (values.humans.length > 10 || values.bots.length > 10) {
      throw new Error("Höchstens 10 Rollen je Liste.");
    }
    await api.updateAutoRole(guildId, {
      humans: values.humans,
      bots: values.bots,
    });
  });


  return (
    <section className="space-y-5">
      <Card
        icon={UserPlus}
        title={en ? "Roles on join" : "Rollen beim Beitritt"}
        subtitle={en ? "Choose up to 10 roles each for members and bots." : "Wähle für Mitglieder und Bots jeweils bis zu 10 Rollen."}
      >
        <JoinRoleList
          guildId={guildId}
          title={en ? "Members" : "Für Mitglieder"}
          hint={en ? "Assigned when a person joins." : "Diese Rollen erhalten neue Mitglieder beim Beitritt."}
          prompt={en ? "Choose member roles" : "Mitgliederrollen auswählen"}
          icon={User} ids={d.value("humans")} issues={problems(d.value("humans"))}
          onChange={next => d.set("humans", next)}
        />
        <div className="border-t border-slate-800 pt-5">
          <JoinRoleList
            guildId={guildId}
            title={en ? "Bots" : "Für Bots"}
            hint={en ? "Assigned when a bot joins." : "Diese Rollen erhalten neu hinzugefügte Bots."}
            prompt={en ? "Choose bot roles" : "Bot-Rollen auswählen"}
            icon={Bot} ids={d.value("bots")} issues={problems(d.value("bots"))}
            onChange={next => d.set("bots", next)}
          />
        </div>
      </Card>

      <Card
        icon={Info}
        title={en ? "Before you save" : "Vor dem Speichern"}
        subtitle={en ? "Check role order and permissions on your server." : "Prüfe die Rollenreihenfolge und die Berechtigungen auf deinem Server."}
      >
        <div className="space-y-3 text-[12px] text-slate-400 leading-relaxed">
          <p className="flex gap-2.5">
            <ShieldAlert className="h-4 w-4 text-slate-600 shrink-0 mt-0.5" />
            <span>
              <b className="text-slate-200">Reihenfolge:</b> Die Bot-Rolle muss
              in den Server-Einstellungen <i>über</i> jeder Rolle stehen, die
              hier gewählt ist. Sonst lehnt Discord ab, ohne eine Meldung.
            </span>
          </p>
          <p className="flex gap-2.5">
            <ShieldAlert className="h-4 w-4 text-slate-600 shrink-0 mt-0.5" />
            <span>
              <b className="text-slate-200">Recht:</b> Der Bot braucht „Rollen
              verwalten“.
            </span>
          </p>
          <p className="flex gap-2.5">
            <ShieldAlert className="h-4 w-4 text-slate-600 shrink-0 mt-0.5" />
            <span>
              <b className="text-slate-200">Verifizierung:</b> Wenn dein Server
              eine Regel-Zustimmung verlangt, bekommt ein Mitglied Rollen erst,
              wenn es zugestimmt hat.
            </span>
          </p>
        </div>
      </Card>

      <StickySaveBar
        id="autorole-save-bar"
        count={d.dirty}
        busy={d.busy}
        shake={guard.shake}
        onDiscard={d.discard}
        onSave={save}
      />
    </section>
  );
}
