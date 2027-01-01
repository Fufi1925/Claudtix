"use client";

import { Fragment } from "react";
import { BRAND_LOGO } from "@/lib/brand";
import type { HoneypotAction } from "@/lib/honeypot";

/** **bold** and line breaks, the two things the default warning uses. */
function Text({ value }: { value: string }) {
  return <>{value.split(/(\*\*[^*\n]+\*\*)/).map((part, index) =>
    part.startsWith("**") && part.endsWith("**") && part.length > 4 ? <strong key={index}>{part.slice(2, -2)}</strong> : <Fragment key={index}>{part}</Fragment>)}</>;
}

/** The warning as Discord shows it. Dark in both themes, like Discord itself. */
export function HoneypotNotice({ title, text, total, action, channel, t }: {
  title: string; text: string; total: number; action: HoneypotAction; channel: string; t: (de: string, en: string) => string;
}) {
  const word = action === "softban" || action === "ban" ? "Bans" : t("Erwischt", "Caught");
  return <figure className="ct-hp-discord" data-theme-fixed aria-label={t("Vorschau der Warnung in Discord", "Preview of the warning in Discord")}>
    <figcaption># {channel}</figcaption>
    <div className="ct-hp-message">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="ct-hp-avatar" src={BRAND_LOGO} alt="" width={40} height={40} />
      <div>
        <p className="ct-hp-author">CloudTIX <span>APP</span></p>
        <div className="ct-hp-embed">
          <div className="ct-hp-embed-copy">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <h3><img src="/emojis/cloudtix/mono/blocked.png" alt="" width={22} height={22} /> <Text value={title} /></h3>
            <p><Text value={text} /></p>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="ct-hp-thumb" src={BRAND_LOGO} alt="" width={64} height={64} />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <span className="ct-hp-count"><img src="/emojis/cloudtix/mono/warning.png" alt="" width={18} height={18} />{word}: {total}</span>
        </div>
      </div>
    </div>
  </figure>;
}
