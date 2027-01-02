"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check } from "lucide-react";
import { loadChoices } from "@/components/dashboard/pickers";
import type { Copy } from "@/lib/community-events";
import { roleColour } from "@/lib/role-panels";

/** Where somebody is in a setup. Finished steps can be opened again. */
export function SetupSteps({ names, step, onStep, t }: { names: readonly string[]; step: number; onStep: (step: number) => void; t: Copy }) {
  return <nav className="ct-steps" aria-label={t(`Schritt ${step + 1} von ${names.length}`, `Step ${step + 1} of ${names.length}`)}>
    <ol>{names.map((name, index) => <li key={name} data-done={index < step || undefined} aria-current={index === step ? "step" : undefined}>
      <button type="button" disabled={index >= step} onClick={() => onStep(index)}><i aria-hidden="true">{index < step ? <Check size={15} /> : index + 1}</i><span>{name}</span></button></li>)}</ol>
    <span className="ct-steps-bar" aria-hidden="true"><i style={{ scale: `${(step + 1) / names.length} 1` }} /></span>
  </nav>;
}

/** One step. Its heading receives the focus, so keyboard and screen reader follow. */
export function StepPane({ title, text, back, moved, children }: { title: string; text?: string; back: boolean; /** False on the first visit: nothing jumps. */ moved: boolean; children: ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (moved) heading.current?.focus({ preventScroll: true }); }, [moved]);
  return <div className="ct-step" data-back={back || undefined}><h2 ref={heading} tabIndex={-1}>{title}</h2>{text && <p>{text}</p>}{children}</div>;
}

export type GuildRole = Readonly<{ id: string; name: string; colour: string | null; permissions: string; position: number; botTop: number; managed: boolean }>;

/** Names and colours of all roles, from the same short cache as the pickers. */
export function useGuildRoles(guildId: string): ReadonlyMap<string, GuildRole> {
  const [roles, setRoles] = useState<ReadonlyMap<string, GuildRole>>(new Map());
  useEffect(() => {
    let alive = true;
    loadChoices("roles", guildId).then((found) => {
      if (alive) setRoles(new Map(found.map((role) => [String(role.id), { id: String(role.id), name: String(role.name), colour: roleColour(role.color), permissions: String(role.permissions ?? "0"), position: Number(role.position) || 0, botTop: Number(role.bot_top_position) || 0, managed: Boolean(role.managed) }])));
    }).catch(() => undefined);
    return () => { alive = false; };
  }, [guildId]);
  return roles;
}

/** The outline of a page while the bot answers. */
export function PageSkeleton({ label, rows }: { label: string; rows: number }) {
  return <div className="ct-event ct-skeleton" role="status" aria-label={label}><span /><div>{Array.from({ length: rows }, (_, index) => <span key={index} />)}</div></div>;
}
