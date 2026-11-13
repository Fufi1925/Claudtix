"use client";

import { cssColor } from "@/lib/message-color";
import { ADVERTISING_BANNER_URL } from "@/lib/advertising-banner";
import React from 'react';
import { DiscordEmojiText } from './discord-emoji';

/** Only source placeholders are replaced; braces inside a reason stay literal. */
export function fillTeamTemplate(template: string, values: Record<string, string>) {
  return String(template || '').replace(/\{([a-z_]+)\}/g, (token, key) => Object.hasOwn(values, key) ? String(values[key]) : token);
}
function Inline({ text, language }: { text: string; language: 'en' | 'de' }) {
  const dated = text.replace(/<t:(\d+):[tTdDfFR]>/g, (_, epoch) => {
    const date = new Date(Number(epoch) * 1000);
    return Number.isNaN(date.valueOf()) ? '—' : date.toLocaleString(language === 'de' ? 'de-DE' : 'en-GB', { dateStyle:'medium', timeStyle:'short' });
  });
  return <>{dated.split(/(`[^`]+`|\*\*[^*]+\*\*)/g).map((part, index) => part.startsWith('`') && part.endsWith('`') ? <code key={index} className="rounded bg-white/[.05] px-1 text-[.92em] text-[#949ba4]">{part.slice(1,-1)}</code> : part.startsWith('**') && part.endsWith('**') ? <strong key={index}><DiscordEmojiText text={part.slice(2,-2)} /></strong> : <DiscordEmojiText key={index} text={part} />)}</>;
}

/** A separate website renderer for the native Discord card, with live drafts. */
export function TeamUpdateMessagePreview({ title, body, colour, language, showBanner = true, thumbnail, image }: {
  title: string; body: string; colour: number; language: 'en' | 'de'; showBanner?: boolean; thumbnail?: string; image?: string;
}) {
  const accent = cssColor(colour);
  return <article data-team-update-card data-no-translate data-discord-preview data-theme-fixed="dark" className="relative overflow-hidden rounded-xl border border-white/[.08] bg-[#111214] px-5 py-5 shadow-lg sm:px-6" style={{ borderLeft:`4px solid ${accent}` }}>
    <div className="flex items-start justify-between gap-4"><h4 className="min-w-0 break-words text-lg font-bold leading-7 text-[#dbdee1]"><Inline text={title} language={language} /></h4>{thumbnail && <img src={thumbnail} alt="" referrerPolicy="no-referrer" className="h-14 w-14 shrink-0 rounded-lg object-contain" />}</div>
    <div className="mt-5 space-y-4 text-[13px] leading-6 text-[#b5bac1]">{body.split(/\n\s*\n/).filter(Boolean).map((block,index) => {
      const row = block.match(/^(<a?:[A-Za-z0-9_]+:\d+>)\s+\*\*(.+?):\*\*\s*([\s\S]*)$/);
      if (!row) return <p key={index} className="whitespace-pre-wrap break-words"><Inline text={block} language={language} /></p>;
      const role = /rolle|role/i.test(row[2]);
      const mention = row[3].startsWith('@');
      return <div key={index} className="flex items-start gap-2.5"><span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white/[.045]"><DiscordEmojiText text={row[1]} /></span><p className="min-w-0 whitespace-pre-wrap break-words"><strong className="font-semibold text-[#dbdee1]">{row[2]}:</strong>{' '}<span className={mention ? (role ? 'rounded bg-emerald-500/10 px-1 text-emerald-400' : 'rounded bg-indigo-500/10 px-1 text-indigo-300') : ''}><Inline text={row[3]} language={language} /></span></p></div>;
    })}</div>
    {image && <img src={image} alt="" referrerPolicy="no-referrer" className="mt-5 max-h-64 w-full rounded-lg object-contain" />}
    {showBanner && <div className="mt-5 border-t border-white/[.09] pt-3"><img data-team-branding src={ADVERTISING_BANNER_URL} alt="CloudTIX" className="h-auto w-full" /></div>}
  </article>;
}
