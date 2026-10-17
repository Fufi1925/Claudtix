import { normalisiereMarke } from "@/lib/brand";
/**
 * The maintenance notice.
 *
 * Shown for every path while WARTUNG=true. The middleware rewrites to
 * this page rather than redirecting, so the address bar keeps whatever
 * the visitor typed and a refresh takes them back to where they were
 * once maintenance ends.
 *
 * It answers with 200, not 503: start.sh waits for `curl /` to succeed
 * before it starts the bot, and a 503 there would abort the whole
 * container -- taking the Discord bot down with it, which is the one
 * thing this notice promises is still running.
 */

export const dynamic = "force-dynamic";

const BRAND = normalisiereMarke(process.env.NEXT_PUBLIC_BRAND_NAME);

export default function MaintenancePage() {
  return (
    <div
      style={{
        margin: 0,
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "transparent",
        color: "var(--theme-ink, #e5e5e5)",
        fontFamily:
          'ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif',
        padding: "24px",
      }}
    >
      <main
        style={{
          maxWidth: "620px",
          width: "100%",
          background: "var(--cloudtix-card)",
          border: "1px solid var(--theme-line, rgba(255,255,255,.10))",
          borderRadius: "1.75rem",
          padding: "40px 36px",
          boxShadow: "0 24px 60px var(--theme-shadow, rgba(0,0,0,.45))",
        }}
      >
        <p
          style={{
            margin: "0 0 10px",
            fontSize: "11px",
            fontWeight: 900,
            letterSpacing: ".22em",
            textTransform: "uppercase",
            color: "var(--theme-ink, #d4d4d4)",
          }}
        >
          {BRAND}
        </p>

        <h1
          style={{
            margin: "0 0 18px",
            fontSize: "27px",
            lineHeight: 1.25,
            fontWeight: 800,
            color: "var(--theme-ink, #fff)",
          }}
        >
          Website und Dashboard sind gerade in Wartung
        </h1>

        <p style={{ margin: "0 0 16px", fontSize: "15px", lineHeight: 1.7, color: "var(--theme-secondary, #a3a3a3)" }}>
Wir upgraden gerade unser Dashboard von{" "}
<strong style={{ color: "var(--theme-ink, #fff)" }}>Node.js 16 auf Node.js 24 LTS</strong>.
Aufgrund der umfangreichen Aktualisierungen wird das Dashboard
voraussichtlich in <strong style={{ color: "var(--theme-ink, #fff)" }}>2 Wochen</strong>{" "}
wieder für euch erreichbar sein.
</p>

        <p style={{ margin: "0 0 22px", fontSize: "15px", lineHeight: 1.7, color: "var(--theme-secondary, #a3a3a3)" }}>
          Unser Entwickler <strong style={{ color: "var(--theme-ink, #fff)" }}>Fufi</strong>{" "}
          kümmert sich darum.
        </p>

        {/* The one thing people actually want to know. */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "12px",
            background: "var(--theme-panel, #151515)",
            border: "1px solid var(--theme-line, #303030)",
            borderRadius: "1rem",
            padding: "16px 18px",
          }}
        >
          <span
            style={{
              width: "9px",
              height: "9px",
              borderRadius: "50%",
              background: "var(--theme-success, #34d399)",
              flex: "0 0 9px",
            }}
          />
          <p style={{ margin: 0, fontSize: "14.5px", lineHeight: 1.6, color: "var(--theme-success, #a7f3d0)" }}>
            <strong style={{ color: "var(--theme-success, #6ee7b7)" }}>Der Discord-Bot läuft normal weiter.</strong>{" "}
            Alle Befehle funktionieren wie gewohnt — nur Website und
            Dashboard sind vorübergehend nicht erreichbar.
          </p>
        </div>

        <p
          style={{
            margin: "24px 0 0",
            fontSize: "12.5px",
            color: "var(--theme-muted, #63666f)",
            lineHeight: 1.6,
          }}
        >
          Danke für deine Geduld.
        </p>
      </main>
    </div>
  );
}
