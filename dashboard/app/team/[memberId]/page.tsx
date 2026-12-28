import { PublicTeamText } from "@/components/public-copy";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowUpRight, Activity, UserRound } from "lucide-react";
import { publicTeam, teamActivity, teamProfile } from "@/lib/public-team";
import { TeamPageShell } from "@/components/team-page-shell";
import { linkPreviewMetadata } from "@/lib/link-preview-metadata";
import { previewBySlug } from "@/lib/link-previews";
import { NO_INDEX } from "@/lib/seo";
export async function generateMetadata(props: { params: Promise<{ memberId: string }> }) {
  const params = await props.params;
  const member = publicTeam().find((row) => row.id === params.memberId);
  if (!member) return { title: "Team", robots: NO_INDEX };
  return linkPreviewMetadata({
    ...previewBySlug("team")!,
    path: `/team/${member.id}`,
    title: `${member.name} · CloudTIX Team`,
    description: member.description || `${member.name} gehört zum CloudTIX-Team: ${member.role}.`,
  });
}
export const dynamic = "force-dynamic";
export default async function Page(
  props: {
    params: Promise<{ memberId: string }>;
  }
) {
  const params = await props.params;
  const member = publicTeam().find((row) => row.id === params.memberId);
  if (!member) notFound();
  const [profile, activity] = await Promise.all([
    teamProfile(member.id),
    teamActivity(),
  ]);
  const name = profile?.name || member.name;
  return (
    <TeamPageShell design="profile" title={name} subtitle={member.role}>
      <Link
        href="/team"
        className="inline-flex items-center gap-2 text-sm text-slate-400"
      >
        <ArrowLeft size={16} />
        Zurück zum Team
      </Link>
      <article className="mt-7 rounded-3xl border border-white/10 bg-[#141414] p-7">
        <div className="flex items-center gap-5">
          {profile?.avatar ? (
            <img
              src={profile.avatar}
              alt=""
              width={86}
              height={86}
              className="rounded-2xl"
            />
          ) : (
            <UserRound size={60} />
          )}
          <div>
            <h2 className="text-2xl font-bold">{name}</h2>
            <p className="mt-2 text-slate-400"><PublicTeamText value={member.role} /></p>
          </div>
        </div>
        <p className="mt-7 text-sm leading-7 text-slate-400">
          <PublicTeamText value={member.description || ""} />
        </p>
        <div className="mt-7 flex items-center gap-3 rounded-xl border border-white/10 p-4">
          <Activity size={20} />
          <span>
            <strong className="block text-2xl">
              {typeof activity[member.id] === "number"
                ? activity[member.id]
                : "—"}
            </strong>
            <small className="text-slate-400">
              Erfasste Dashboard-Aktionen in 30 Tagen
            </small>
          </span>
        </div>
        <a
          href={`https://discord.com/users/${member.id}`}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-6 inline-flex items-center gap-2 rounded-xl border border-white/15 px-4 py-3 text-sm"
        >
          Discord-Profil
          <ArrowUpRight size={15} />
        </a>
      </article>
    </TeamPageShell>
  );
}
