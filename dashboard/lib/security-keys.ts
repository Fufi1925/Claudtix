/** Edge-compatible validation. Errors contain variable names, never values. */
const purposeKeys = ["DASHBOARD_API_KEY", "NEXTAUTH_SECRET", "OAUTH_TOKEN_SECRET", "CUSTOM_BOT_ENCRYPTION_KEY", "LOUCKUP_SECRET_KEY", "INTERNAL_ACTOR_SECRET", "BACKUP_SIGNING_KEY", "MAINTENANCE_CONFIRM_SECRET", "VERIFICATION_OAUTH_SECRET", "OWNER_LOUCKUP_TOTP_SECRET"];
export function requireSecurityKey(name: string): string {
  const value = process.env[name] || "";
  if (value !== value.trim() || value.length < 32 || value.length > 4096 || new Set(value).size < 12 || /change.?me|placeholder|your[_ -]|super[_ -]?secret|local-pull-confirmation/i.test(value)) {
    throw new Error(`${name} requires at least 32 unpredictable characters; no default is permitted`);
  }
  for (const other of purposeKeys) if (other !== name && process.env[other]?.trim() === value) throw new Error(`${name} and ${other} require independent secrets`);
  return value;
}
