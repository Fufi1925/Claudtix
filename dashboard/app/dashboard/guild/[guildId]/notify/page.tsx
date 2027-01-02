import { SocialWorkspace } from "@/components/dashboard/social/social-workspace";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function Page(props: { params: Promise<{ guildId: string }> }) {
  const { guildId } = await props.params;
  return <SocialWorkspace key={guildId} guildId={guildId} />;
}
