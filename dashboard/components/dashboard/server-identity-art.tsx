import { BRAND_LOGO } from "@/lib/brand";

/** A small server access card: branding only, never fake credentials or metrics. */
export function ServerIdentityArt({ name }: { name: string }) {
  return <div className="ct-server-identity-art" aria-hidden="true">
    <div className="ct-server-identity-back" />
    <div className="ct-server-identity-card">
      <img src={BRAND_LOGO} alt="" width={28} height={28} />
      <span>CloudTIX</span>
      <strong data-no-translate>{name}</strong>
      <div className="ct-server-identity-lines"><i /><i /><i /></div>
    </div>
  </div>;
}
