import { notFound } from "next/navigation";
import { TeamProfile } from "@/components/team/team-profile";
import { linkPreviewMetadata } from "@/lib/link-preview-metadata";
import { previewBySlug } from "@/lib/link-previews";
import { publicTeam, teamActivity, teamProfiles } from "@/lib/public-team";
import { NO_INDEX } from "@/lib/seo";

type Props = { params: Promise<{ memberId: string }> };

export async function generateMetadata({ params }: Props) {
  const { memberId } = await params;
  const member = publicTeam().find((row) => row.id === memberId);
  if (!member) return { title: "Team", robots: NO_INDEX };
  return linkPreviewMetadata({
    ...previewBySlug("team")!,
    path: `/team/${member.id}`,
    title: `${member.name} · CloudTIX Team`,
    description: member.description || `${member.name} gehört zum CloudTIX-Team: ${member.role}.`,
  });
}

export const dynamic = "force-dynamic";

export default async function TeamMemberPage({ params }: Props) {
  const { memberId } = await params;
  const team = publicTeam();
  const index = team.findIndex((row) => row.id === memberId);
  if (index < 0) notFound();
  const member = team[index];
  const next = team.length > 1 ? team[(index + 1) % team.length] : null;
  return (
    <TeamProfile
      member={member}
      next={next}
      profiles={teamProfiles(next ? [member.id, next.id] : [member.id])}
      activity={teamActivity()}
    />
  );
}
