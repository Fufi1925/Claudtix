/** Role projections contain no complete configuration or credentials. */
export function roleProjection(value: any): any {
  if (Array.isArray(value)) return value.map(roleProjection);
  if (!value || typeof value !== "object") return undefined;
  const projected: Record<string, any> = {};
  for (const [key, child] of Object.entries(value)) {
    if (/role/i.test(key)) projected[key] = child;
    else if (child && typeof child === "object") {
      const nested = roleProjection(child);
      if (nested && Object.keys(nested).length) projected[key] = nested;
    }
  }
  return projected;
}
export function changedRoleIds(before: any, after: any): string[] {
  const ids = new Set<string>();
  function collect(value: any) {
    if (Array.isArray(value)) value.forEach(collect);
    else if (value && typeof value === "object") Object.values(value).forEach(collect);
    else if (/^[1-9][0-9]{16,19}$/.test(String(value))) ids.add(String(value));
  }
  function walk(old: any, next: any, roleField = false) {
    if (JSON.stringify(old) === JSON.stringify(next)) return;
    if (roleField) { collect(old); collect(next); return; }
    if (old && typeof old === "object" || next && typeof next === "object") {
      // Only submitted fields are changes; PATCH omissions leave settings alone.
      for (const key of Object.keys(next || {})) walk(old?.[key],next?.[key],/role/i.test(key));
    }
  }
  walk(before,after);
  return [...ids].slice(0,25);
}
let reviewer: ((guild: string, ids: string[]) => Promise<boolean>) | null = null;
export function registerRoleReviewer(handler: (guild: string, ids: string[]) => Promise<boolean>) {
  reviewer = handler;
  return () => { if (reviewer === handler) reviewer = null; };
}
export async function reviewRoleSelection(guild: string, ids: string[]) {
  return !ids.length || !reviewer ? true : reviewer(guild,ids);
}
