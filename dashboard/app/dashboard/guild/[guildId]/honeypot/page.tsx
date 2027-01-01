import { HoneypotWorkspace } from "@/components/dashboard/honeypot/honeypot-workspace";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function Page(props: { params: Promise<{ guildId: string }> }) {
  const { guildId } = await props.params;
  return <HoneypotWorkspace key={guildId} guildId={guildId} />;
}
