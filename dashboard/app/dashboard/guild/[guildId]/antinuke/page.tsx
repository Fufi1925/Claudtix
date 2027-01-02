import { AntinukeWorkspace } from "@/components/dashboard/antinuke/antinuke-workspace";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function Page(props: { params: Promise<{ guildId: string }> }) {
  const { guildId } = await props.params;
  return <AntinukeWorkspace key={guildId} guildId={guildId} />;
}
