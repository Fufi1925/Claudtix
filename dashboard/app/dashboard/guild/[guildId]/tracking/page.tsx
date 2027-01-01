import { InviteLogWorkspace } from "@/components/dashboard/invite-log-workspace";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function Page(props: { params: Promise<{ guildId: string }> }) {
  const { guildId } = await props.params;
  return <InviteLogWorkspace key={guildId} guildId={guildId} />;
}
