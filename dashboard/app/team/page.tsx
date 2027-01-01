import { TeamDirectory } from "@/components/team/team-directory";
import { previewBySlug } from "@/lib/link-previews";
import { publicPageMetadata } from "@/lib/public-page-metadata";
import { openTeamRoles, publicTeam, teamActivity, teamProfiles } from "@/lib/public-team";

export async function generateMetadata() { return publicPageMetadata(previewBySlug("team")!); }

// Avatars and open roles come from the running bot, never from the build.
export const dynamic = "force-dynamic";

/** The page is sent at once; each answer of the bot fills its own place later. */
export default function TeamPage() {
  const team = publicTeam();
  return (
    <TeamDirectory
      team={team}
      profiles={teamProfiles(team.map((member) => member.id))}
      roles={openTeamRoles()}
      activity={teamActivity()}
    />
  );
}
