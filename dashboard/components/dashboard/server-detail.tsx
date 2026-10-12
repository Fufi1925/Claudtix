"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowUpRight,
  Copy,
  DoorOpen,
  Link2,
  Loader2,
  RefreshCw,
  Search,
  Shield,
  UserPlus,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import {
  serverDate,
  serverNumber,
  type AdminServer,
  type AdminServerRole,
} from "@/lib/admin-servers";

export function ServerDetail({
  server,
  busy,
  invite,
  onInvite,
  onRole,
  onLeave,
  onReload,
}: {
  server: AdminServer;
  busy: string;
  invite?: string;
  onInvite: () => void;
  onRole: () => void;
  onLeave: () => void;
  onReload: () => void;
}) {
  const [roles, setRoles] = useState<AdminServerRole[]>([]);
  const [roleQuery, setRoleQuery] = useState("");
  const [roleError, setRoleError] = useState("");
  const [rolesLoading, setRolesLoading] = useState(true);
  const [roleRevision, setRoleRevision] = useState(0);
  useEffect(() => {
    let active = true;
    setRolesLoading(true);
    setRoleError("");
    api
      .getServerRoles(server.id)
      .then((data) => {
        if (active) setRoles(data.roles || []);
      })
      .catch((error) => {
        if (active) {
          setRoles([]);
          setRoleError(
            error?.message || "Rollen konnten nicht geladen werden.",
          );
        }
      })
      .finally(() => {
        if (active) setRolesLoading(false);
      });
    return () => {
      active = false;
    };
  }, [server, roleRevision]);
  const copyId = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success("Discord-ID kopiert.");
    } catch {
      toast.error("Die ID konnte nicht kopiert werden.");
    }
  };
  const link = invite || server.cached_invite;
  const rows = (values: Array<[string, React.ReactNode]>) => (
    <dl className="ct-fleet-definition">
      {values.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
  const idButton = (id: string) => (
    <button
      type="button"
      className="ct-fleet-copy-id"
      title="ID kopieren"
      onClick={() => copyId(id)}
    >
      <code>{id}</code>
      <Copy size={13} />
    </button>
  );
  const visibleRoles = roles.filter((role) =>
    `${role.name} ${role.id}`
      .toLocaleLowerCase()
      .includes(roleQuery.trim().toLocaleLowerCase()),
  );

  return (
    <div className="ct-fleet-detail">
      <Link className="ct-fleet-back" href="/dashboard/admin#servers">
        <ArrowLeft size={16} />
        Alle Server
      </Link>
      <header className="ct-fleet-detail-heading">
        <div className="cloudtix-admin-tab-title">
          <h1 id="admin-tab-title" data-no-translate>
            {server.name}
          </h1>
        </div>
        <p>
          {server.description ||
            "Serverinformationen, Bot-Rechte und Verwaltungsaktionen an einem Ort."}
        </p>
        <div className="ct-fleet-detail-identity">
          {server.icon_url ? (
            <img src={server.icon_url} alt="" width={44} height={44} />
          ) : (
            <span className="ct-fleet-icon">
              <Shield size={22} />
            </span>
          )}
          {idButton(server.id)}
          <span>{serverNumber(server.member_count)} Mitglieder</span>
          {server.premium && <span className="ct-fleet-tag">Premium</span>}
          {server.blacklisted && (
            <span className="ct-fleet-tag" data-state="danger">
              Gesperrt
            </span>
          )}
          {server.unavailable && (
            <span className="ct-fleet-tag" data-state="warning">
              Nicht erreichbar
            </span>
          )}
        </div>
      </header>
      <div className="ct-fleet-detail-actions">
        <button
          type="button"
          className="ct-fleet-primary"
          onClick={onInvite}
          disabled={Boolean(busy)}
        >
          {busy === `invite-${server.id}` ? (
            <Loader2 size={16} className="animate-spin" />
          ) : (
            <Link2 size={16} />
          )}
          Einladung kopieren
        </button>
        <button type="button" onClick={onRole} disabled={Boolean(busy)}>
          <UserPlus size={16} />
          Rollen vergeben
        </button>
        <Link href={`/dashboard/guild/${server.id}`}>
          <ArrowUpRight size={16} />
          Server verwalten
        </Link>
        <button type="button" onClick={onReload} disabled={Boolean(busy)}>
          <RefreshCw size={16} />
          Aktualisieren
        </button>
      </div>
      {link && (
        <div className="ct-fleet-invite">
          <Link2 size={17} />
          <div>
            <span>Einladungslink</span>
            <a href={link} target="_blank" rel="noopener noreferrer">
              {link}
              <ArrowUpRight size={14} />
            </a>
          </div>
        </div>
      )}
      <div className="ct-fleet-detail-grid">
        <section className="ct-fleet-detail-section">
          <h2>Serverinformationen</h2>
          {rows([
            ["Server-ID", idButton(server.id)],
            ["Erstellt am", serverDate(server.created_at)],
            ["Bot beigetreten", serverDate(server.joined_at)],
            ["Premium", server.premium ? "Aktiv" : "Nicht aktiv"],
            ["Sperrstatus", server.blacklisted ? "Gesperrt" : "Nicht gesperrt"],
            [
              "Verfügbarkeit",
              server.unavailable ? "Nicht erreichbar" : "Im Bot geladen",
            ],
            ["Verifizierung", server.verification_level || "Unbekannt"],
            ["Shard", serverNumber(server.shard_id)],
            [
              "Vanity-Einladung",
              server.vanity_url ? `discord.gg/${server.vanity_url}` : "Keine",
            ],
          ])}
        </section>
        <section className="ct-fleet-detail-section">
          <h2>Mitglieder und Ausstattung</h2>
          {rows([
            ["Mitglieder insgesamt", serverNumber(server.member_count)],
            ["Menschen laut Bot-Daten", serverNumber(server.human_count)],
            ["Bots laut Bot-Daten", serverNumber(server.bot_count)],
            [
              "Bot-Anteil laut Bot-Daten",
              `${Math.round(server.bot_ratio * 100)} %`,
            ],
            ["Kanäle insgesamt", serverNumber(server.channel_count)],
            ["Textkanäle", serverNumber(server.text_channels)],
            ["Sprachkanäle", serverNumber(server.voice_channels)],
            ["Rollen insgesamt", serverNumber(server.role_count)],
            ["Emojis", serverNumber(server.emoji_count)],
            ["Boosts", serverNumber(server.boost_count)],
            ["Boost-Level", serverNumber(server.boost_level)],
          ])}
        </section>
        <section className="ct-fleet-detail-section">
          <h2>Besitzer</h2>
          <div className="ct-fleet-person">
            {server.owner_avatar && (
              <img src={server.owner_avatar} alt="" width={44} height={44} />
            )}
            <div>
              <strong data-no-translate>
                {server.owner_name || "Name nicht verfügbar"}
              </strong>
              {idButton(server.owner_id)}
            </div>
          </div>
          <p>
            Der Serverbesitzer hat die höchste Berechtigung auf diesem
            Discord-Server.
          </p>
        </section>
        <section className="ct-fleet-detail-section">
          <h2>Bot-Rechte</h2>
          {rows([
            [
              "Status",
              server.permissions.known ? "Erfasst" : "Noch nicht verfügbar",
            ],
            [
              "Administrator",
              server.permissions.known
                ? server.permissions.administrator
                  ? "Ja"
                  : "Nein"
                : "Unbekannt",
            ],
            [
              "Höchste Bot-Rolle",
              server.permissions.highest_role_name || "Unbekannt",
            ],
            [
              "Rollenposition",
              serverNumber(server.permissions.top_role_position),
            ],
          ])}
          {!server.permissions.known ? (
            <p>
              Die Rechte des Bots sind für diesen Server noch nicht verfügbar.
            </p>
          ) : server.permissions.missing.length ? (
            <>
              <h3>Fehlende Rechte</h3>
              <div className="ct-fleet-tags">
                {server.permissions.missing.map((permission) => (
                  <span
                    className="ct-fleet-tag"
                    data-state="warning"
                    key={permission}
                  >
                    {permission}
                  </span>
                ))}
              </div>
            </>
          ) : (
            <p>
              Für die erfassten Berechtigungen werden keine fehlenden Rechte
              gemeldet.
            </p>
          )}
        </section>
      </div>
      <section className="ct-fleet-detail-section">
        <h2>Servermerkmale</h2>
        {server.features?.length ? (
          <div className="ct-fleet-tags">
            {server.features.map((feature) => (
              <span className="ct-fleet-tag" title={feature} key={feature}>
                {feature.toLowerCase().replaceAll("_", " ")}
              </span>
            ))}
          </div>
        ) : (
          <p>Keine zusätzlichen Servermerkmale gemeldet.</p>
        )}
      </section>
      <section className="ct-fleet-detail-section">
        <header className="ct-fleet-section-heading">
          <div>
            <h2>Rollen</h2>
            <p>
              {rolesLoading
                ? "Rollen werden geladen …"
                : roleError
                  ? "Rollendaten nicht verfügbar"
                  : `${serverNumber(roles.length)} Rollen ohne @everyone · Angaben aus dem zuletzt geladenen Stand`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setRoleRevision((value) => value + 1)}
            disabled={rolesLoading}
            aria-label="Rollen aktualisieren"
          >
            <RefreshCw size={16} />
          </button>
        </header>
        <label className="ct-fleet-search">
          <Search size={17} />
          <input
            value={roleQuery}
            onChange={(event) => setRoleQuery(event.target.value)}
            placeholder="Rolle oder ID suchen …"
            aria-label="Rollen durchsuchen"
          />
        </label>
        {rolesLoading ? (
          <p role="status">Rollen werden geladen …</p>
        ) : roleError ? (
          <p role="alert">{roleError}</p>
        ) : !visibleRoles.length ? (
          <p>Keine passenden Rollen gefunden.</p>
        ) : (
          <div className="ct-fleet-table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Rolle</th>
                  <th>Position</th>
                  <th>Mitglieder</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {visibleRoles.map((role) => (
                  <tr key={role.id}>
                    <td>
                      <strong data-no-translate>{role.name}</strong>
                      <code>{role.id}</code>
                    </td>
                    <td>{role.position}</td>
                    <td>{serverNumber(role.members)}</td>
                    <td>
                      {role.managed
                        ? "Verwaltet"
                        : role.assignable
                          ? "Vergebbar"
                          : "Nicht vergebbar"}
                      {role.administrator && " · Administrator"}
                      {role.hint && <small>{role.hint}</small>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <section className="ct-fleet-detail-section">
        <h2>Erfasstes Serverteam</h2>
        <p>
          {serverNumber(server.staff_count)} erfasste Personen mit Besitzer-,
          Administrator- oder Serververwaltungsrechten.
        </p>
        {server.staff?.length ? (
          <div className="ct-fleet-staff">
            {server.staff.map((member) => (
              <article className="ct-fleet-person" key={member.user_id}>
                <img src={member.avatar} alt="" width={36} height={36} />
                <div>
                  <strong data-no-translate>{member.display_name}</strong>
                  <span>
                    {member.is_owner
                      ? "Besitzer"
                      : member.administrator
                        ? "Administrator"
                        : "Serververwaltung"}{" "}
                    · <span data-no-translate>{member.top_role}</span>
                  </span>
                  {idButton(member.user_id)}
                </div>
              </article>
            ))}
          </div>
        ) : (
          <p>Aktuell sind keine Teammitglieder erfasst.</p>
        )}
        {(server.staff_count || 0) > (server.staff?.length || 0) && (
          <p>
            Angezeigt werden die ersten {server.staff?.length || 0} erfassten
            Personen.
          </p>
        )}
      </section>
      <section className="ct-fleet-danger">
        <div>
          <h2>Server verlassen</h2>
          <p>
            Der Bot wird von diesem Server entfernt. Die Aktion erfordert
            weiterhin eine Bestätigung.
          </p>
        </div>
        <button type="button" onClick={onLeave} disabled={Boolean(busy)}>
          <DoorOpen size={16} />
          Verlassen
        </button>
      </section>
    </div>
  );
}
