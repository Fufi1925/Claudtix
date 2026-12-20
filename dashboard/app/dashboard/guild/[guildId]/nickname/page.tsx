"use client";
import { DashboardHeadingContent } from "@/components/dashboard/dashboard-page-header";

import React, { useEffect, useMemo, useRef, useState, use } from "react";
import { Badge, Plus, Trash2, RefreshCcw } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { WebsiteSelect } from "@/components/ui/website-select";
import { Switch } from "@/components/ui/switch";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import { useWebsiteText } from "@/lib/i18n/use-website-text";
import { StickySaveBar, useSaveGuard } from "@/components/dashboard/save-bar";

type Rule = { role_id: string; prefix: string; suffix: string; enabled: boolean };

export default function NicknamePage(props: { params: Promise<{ guildId: string }> }) {
  const params = use(props.params);
  const t = useWebsiteText();
  const en = useWebsiteLocale() === "en-GB";
  const guildRef = useRef(params.guildId);
  guildRef.current = params.guildId;
  const mutation = useRef(false);
  const alive = useRef(true);
  const writeRevision = useRef(0);
  const controllers = useRef(new Set<AbortController>());
  const [application, setApplication] = useState<any>({ state: "idle" });
  const [permissions, setPermissions] = useState<any>(null);
  const [pollError, setPollError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [roles, setRoles] = useState<any[]>([]);
  const [rules, setRules] = useState<Rule[]>([]);
  // What the server last confirmed, so "unsaved" is answerable and
  // "Verwerfen" has something to go back to.
  const [saved, setSaved] = useState<Rule[]>([]);
  const [selectedRole, setSelectedRole] = useState("");
  const [prefix, setPrefix] = useState("");
  const [suffix, setSuffix] = useState("");

  async function timedRequest<T>(call: (signal: AbortSignal) => Promise<T>): Promise<T> {
    const controller = new AbortController();
    controllers.current.add(controller);
    const timeout = setTimeout(() => controller.abort(), 20000);
    try { return await call(controller.signal); }
    finally { clearTimeout(timeout); controllers.current.delete(controller); }
  }
  const errorMessage = (error: any, fallback: string) => t(error?.name === "AbortError"
    ? "Die Anfrage hat zu lange gedauert. Bitte erneut versuchen; gespeicherte Regeln bleiben erhalten."
    : error?.message || fallback);
  useEffect(() => {
    alive.current = true;
    const pendingRequests = controllers.current;
    return () => {
      alive.current = false;
      pendingRequests.forEach(controller => controller.abort());
      pendingRequests.clear();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setSaving(false);
    setApplication({ state: "idle" });
    setPermissions(null);
    setPollError("");
    setLoadError("");
    setSelectedRole(""); setPrefix(""); setSuffix("");
    setRules([]); setSaved([]);
    async function load() {
      try {
        setLoading(true);
        const [cfg, roleData] = await timedRequest(signal => Promise.all([
          api.getNicknameRules(params.guildId, signal),
          api.getRoles(params.guildId, signal),
        ]));
        if (cancelled) return;
        setApplication(cfg.application || { state: "idle" });
        setPermissions(cfg.permissions);
        setRules(cfg.rules || []);
        setSaved(cfg.rules || []);
        setRoles(roleData || []);
      } catch (err: any) {
        if (!cancelled) setLoadError(errorMessage(err, "Nickname-Regeln konnten nicht geladen werden."));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
    // A language switch must not replace an unsaved draft.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.guildId, revision]);

  useEffect(() => {
    if (application.state !== "running") return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const beforeWrite = writeRevision.current;
        const response = await timedRequest(signal => api.getNicknameRules(params.guildId, signal));
        if (cancelled) return;
        if (beforeWrite !== writeRevision.current || mutation.current) {
          timer = setTimeout(poll, 1000);
          return;
        }
        setApplication(response.application || { state: "idle" });
        setPermissions(response.permissions);
        setPollError("");
        if (response.application?.state !== "running") return;
      } catch {
        if (cancelled) return;
        setPollError(t("Der Übernahmestatus konnte nicht aktualisiert werden. Er wird erneut abgefragt."));
      }
      if (!cancelled) timer = setTimeout(poll, 2000);
    };
    timer = setTimeout(poll, 1000);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [params.guildId, application.state, t]);
  const busy = saving;
  const applying = application.state === "running";


  const roleOptions = useMemo(() => roles.map((r) => ({ value: String(r.id), label: r.name })), [roles]);
  const roleName = (id: string) => roles.find((r) => String(r.id) === String(id))?.name || id;

  const addRule = () => {
    if (busy) return;
    if (!selectedRole) return toast.error(t("Bitte eine Rolle auswählen."));
    if (!prefix && !suffix) return toast.error(t("Bitte Prefix oder Suffix eintragen."));
    const next = rules.filter((r) => r.role_id !== selectedRole);
    setRules([...next, { role_id: selectedRole, prefix, suffix, enabled: true }]);
    setSelectedRole(""); setPrefix(""); setSuffix("");
  };

  // Every edit above only touches local state, so without this the
  // whole page could be left behind with nothing saved and no hint.
  const hasDraft = Boolean(selectedRole || prefix || suffix);
  const dirty = hasDraft || JSON.stringify(rules) !== JSON.stringify(saved) ? 1 : 0;
  const guard = useSaveGuard(dirty, "nickname-save-bar");

  const save = async () => {
    if (mutation.current) return;
    // Include the entry in the editor even when "Add rule" was not pressed.
    // Previously saving applied only the list below and silently ignored it.
    let nextRules = rules;
    if (hasDraft) {
      if (!selectedRole) return toast.error(t("Bitte eine Rolle auswählen."));
      if (!prefix && !suffix) return toast.error(t("Bitte Prefix oder Suffix eintragen."));
      nextRules = [...rules.filter(rule => rule.role_id !== selectedRole), { role_id: selectedRole, prefix, suffix, enabled: true }];
    }
    const requestGuild = params.guildId;
    mutation.current = true; writeRevision.current += 1;
    setSaving(true);
    try {
      const response = await timedRequest(signal => api.updateNicknameRules(requestGuild, { rules: nextRules }, signal));
      if (!alive.current || guildRef.current !== requestGuild) return;
      setRules(response.rules); setSaved(response.rules);
      setSelectedRole(""); setPrefix(""); setSuffix("");
      setApplication(response.application); setPermissions(response.permissions);
      toast.success(t("Regeln gespeichert. Die Übernahme läuft im Hintergrund."));
    } catch (err: any) {
      if (alive.current && guildRef.current === requestGuild) toast.error(errorMessage(err, "Nickname-Regeln konnten nicht gespeichert werden."));
    } finally {
      mutation.current = false;
      if (alive.current && guildRef.current === requestGuild) setSaving(false);
    }
  };


  const reapply = async () => {
    if (mutation.current || applying || dirty) return;
    const requestGuild = params.guildId;
    mutation.current = true; writeRevision.current += 1;
    setSaving(true);
    try {
      const response = await timedRequest(signal => api.applyNicknameRules(requestGuild, signal));
      if (alive.current && guildRef.current === requestGuild) setApplication(response.application);
    } catch (error: any) {
      if (alive.current && guildRef.current === requestGuild) toast.error(errorMessage(error, "Die Nicknames konnten nicht angewendet werden."));
    } finally {
      mutation.current = false;
      if (alive.current && guildRef.current === requestGuild) setSaving(false);
    }
  };

  const stop = async () => {
    if (mutation.current) return;
    const requestGuild = params.guildId;
    mutation.current = true; writeRevision.current += 1; setSaving(true);
    try {
      const response = await timedRequest(signal => api.cancelNicknameRules(requestGuild, signal));
      if (alive.current && guildRef.current === requestGuild) setApplication(response.application);
    } catch (error: any) {
      if (alive.current && guildRef.current === requestGuild) toast.error(errorMessage(error, "Die Übernahme konnte nicht gestoppt werden."));
    } finally {
      mutation.current = false;
      if (alive.current && guildRef.current === requestGuild) setSaving(false);
    }
  };

  if (loading) return <div className="min-h-[300px] flex items-center justify-center"><RefreshCcw className="h-8 w-8 animate-spin text-primary" /></div>;
  if (loadError) return <div className="space-y-4"><p role="alert" className="text-amber-300">{loadError}</p><Button onClick={() => setRevision(value => value + 1)}>{t("Erneut versuchen")}</Button></div>;

  return (
    <div className="max-w-5xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-500">
      <DashboardHeadingContent><div>
        <h2 className="text-2xl font-bold text-white flex items-center gap-2"><Badge className="h-6 w-6 text-primary" />Nickname</h2>
        <p className="text-slate-400 mt-1">Lege fest, was vor oder nach dem Namen stehen soll, wenn ein User eine bestimmte Rolle hat.</p>
      </div></DashboardHeadingContent>

      <section className="cloudtix-workspace-card border border-slate-800 rounded-2xl p-5 space-y-3" aria-live="polite">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-bold text-white">{t("Übernahme in Discord")}</h2>
          <Button variant="outline" size="sm" disabled={busy || applying || Boolean(dirty) || permissions?.can_manage === false} onClick={reapply} className="gap-2"><RefreshCcw className={`h-4 w-4 ${applying ? "animate-spin" : ""}`} />{t("Erneut anwenden")}</Button>
        </div>
        {applying && <Button variant="outline" size="sm" disabled={saving} onClick={stop}>{t("Übernahme stoppen")}</Button>}
        <p className="text-sm text-slate-400">{t("Die höchste passende Rolle bestimmt Prefix und Suffix. Administratoren können ebenfalls geändert werden, wenn ihre Rolle unter der Bot-Rolle steht.")}</p>
        {permissions?.can_manage === false && <p className="text-sm text-amber-300">{t("Dem Bot fehlt die Berechtigung Nicknames verwalten.")}</p>}
        {permissions?.module_enabled === false && <p className="text-sm text-amber-300">{t("Das Nickname-Modul ist deaktiviert.")}</p>}
        {applying && <div className="text-sm text-slate-300 space-y-2">
          <p>{t(application.phase === "loading" ? "Mitglieder werden über Discord geladen …" : "Nicknames werden in Discord übernommen …")}</p>
          <p>{application.loaded || 0} {t("Mitglieder geladen")} · {application.checked || 0} {t("geprüft")}</p>
          <p className="text-slate-400">{t("Deine Regeln sind gespeichert. Du kannst sie weiter bearbeiten; erneutes Speichern ersetzt den laufenden Auftrag.")}</p>
        </div>}
        {application.state !== "idle" && <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-300">
          <span>{t("Geändert:")} {application.changed}</span><span>{t("Unverändert:")} {application.unchanged}</span><span>{t("Blockiert:")} {application.blocked}</span><span>{t("Fehlgeschlagen:")} {application.failed}</span>
        </div>}
        {application.state !== "idle" && <div className="space-y-2 text-sm text-slate-400">
          <p>{t("Name bereits korrekt:")} {application.reasons?.already_correct || 0} · {t("Keine passende Regel:")} {application.reasons?.no_rule || 0}</p>
          {application.reasons?.no_rule > 0 && <p>{t("Diese Mitglieder besitzen keine Rolle mit einer aktiven, ausgefüllten Regel. Wähle ihre Rolle oder @everyone für einen allgemeinen Standard.")}</p>}
          {Object.entries(application.rule_matches || {}).map(([id, count]) => <p key={id}>{roleName(id)}: {String(count)} {t("passende Mitglieder")}</p>)}
        </div>}
        <p className="text-xs text-slate-500">{t("Der Server-Inhaber bleibt durch Discord geschützt, auch wenn der Bot Administratorrechte hat.")}</p>
        {application.state === "idle" && <p className="text-sm text-slate-400">{t("Speichere deine Regeln, um vorhandene Mitglieder direkt zu aktualisieren.")}</p>}
        {application.detail && <p className="text-sm text-amber-300">{t(application.detail)}</p>}
        {application.reasons?.owner > 0 && <p className="text-sm text-amber-300">{t("Server-Inhaber geschützt:")} {application.reasons.owner}. {t("Discord erlaubt Bots nicht, den Nickname des Server-Inhabers zu ändern. Dieser muss seinen Namen selbst ändern.")}</p>}
        {application.reasons?.hierarchy > 0 && <p className="text-sm text-amber-300">{t("Bot-Rolle zu niedrig:")} {application.reasons.hierarchy}. {t("Verschiebe die Bot-Rolle über die betroffenen Mitglieder und wende die Regeln erneut an.")}</p>}
        {application.reasons?.discord > 0 && <p className="text-sm text-amber-300">{t("Discord hat einzelne Anfragen abgelehnt. Prüfe die Bot-Rechte und versuche es erneut.")}</p>}
        {application.reasons?.timeout > 0 && <p className="text-sm text-amber-300">{t("Einzelne Discord-Anfragen haben zu lange gedauert. Andere Mitglieder wurden weiter geprüft.")}</p>}
        {application.failed > 0 && <p className="text-sm text-amber-300">{t("Einige Änderungen konnten von Discord nicht bestätigt werden. Bitte erneut anwenden.")}</p>}
        {pollError && <p className="text-sm text-amber-300">{pollError}</p>}
      </section>
      <fieldset disabled={busy} className="space-y-8 disabled:opacity-60">
      <section className="cloudtix-workspace-card bg-[#151515] border border-slate-800 rounded-3xl p-8 space-y-6 shadow-xl">
        <p className="text-sm text-slate-400">{t("@everyone gilt als Standard für alle Mitglieder. Eine höhere Rolle mit ausgefüllter Regel hat Vorrang.")}</p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <WebsiteSelect value={selectedRole} onChange={event => setSelectedRole(event.target.value)} aria-label={t("Rolle auswählen")} searchable>
            <option value="" disabled hidden>{t("Rolle auswählen")}</option>
            {roleOptions.map(role => <option key={role.value} value={role.value} translate="no">{role.label}</option>)}
          </WebsiteSelect>
          <Input aria-label={en ? "Before the name" : "Vor dem Namen"} value={prefix} onChange={(e) => setPrefix(e.target.value)} placeholder="Vor dem Namen, z.B. [VIP] " maxLength={16} />
          <Input aria-label={en ? "After the name" : "Nach dem Namen"} value={suffix} onChange={(e) => setSuffix(e.target.value)} placeholder="Nach dem Namen, z.B. ✦" maxLength={16} />
        </div>
        <Button onClick={addRule} className="gap-2"><Plus className="h-4 w-4" />Regel hinzufügen</Button>
      </section>

      <section className="cloudtix-workspace-card bg-[#151515] border border-slate-800 rounded-3xl overflow-hidden shadow-xl">
        <div className="p-6 border-b border-slate-800"><h2 className="font-black text-white">Aktive Regeln</h2></div>
        <div className="divide-y divide-slate-800">
          {rules.length === 0 ? <p className="p-6 text-slate-500">Keine Nickname-Regeln konfiguriert.</p> : rules.map((rule) => (
            <div key={rule.role_id} className="p-5 grid grid-cols-1 md:grid-cols-5 gap-4 items-center">
              <div className="md:col-span-2"><p className="text-xs text-slate-500 uppercase font-bold">Rolle</p><p className="text-white font-bold">{roleName(rule.role_id)}</p>
                {roles.some(role => String(role.id) === rule.role_id && Number(role.position) >= Number(role.bot_top_position)) && <p className="text-xs text-amber-300 mt-2">{t("Diese Rolle steht auf oder über der Bot-Rolle. Verschiebe die Bot-Rolle nach oben.")}</p>}
                {!roles.some(role => String(role.id) === rule.role_id) && <p className="text-xs text-amber-300 mt-2">{t("Diese Rolle wurde gelöscht. Entferne diese Regel vor dem Speichern.")}</p>}
              </div>
              <Input value={rule.prefix} onChange={(e) => setRules(rules.map((r) => r.role_id === rule.role_id ? { ...r, prefix: e.target.value } : r))} placeholder="Prefix" maxLength={16} />
              <Input value={rule.suffix} onChange={(e) => setRules(rules.map((r) => r.role_id === rule.role_id ? { ...r, suffix: e.target.value } : r))} placeholder="Suffix" maxLength={16} />
              <div className="flex items-center justify-end gap-3">
                <Switch checked={rule.enabled} onCheckedChange={(checked) => setRules(rules.map((r) => r.role_id === rule.role_id ? { ...r, enabled: checked } : r))} />
                <Button variant="ghost" size="sm" onClick={() => setRules(rules.filter((r) => r.role_id !== rule.role_id))} className="text-blue-400 hover:bg-blue-500/10"><Trash2 className="h-4 w-4" /></Button>
              </div>
            </div>
          ))}
        </div>
      </section>

      </fieldset>
      <StickySaveBar
        id="nickname-save-bar"
        count={dirty}
        busy={busy}
        blocked={permissions?.can_manage === false ? t("Dem Bot fehlt die Berechtigung Nicknames verwalten.") : null}
        shake={guard.shake}
        onDiscard={() => { setRules(saved); setSelectedRole(""); setPrefix(""); setSuffix(""); }}
        onSave={save}
      />
    </div>
  );
}
