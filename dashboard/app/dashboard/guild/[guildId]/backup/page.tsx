import { BackupPanel } from "@/components/dashboard/backup-panel";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function Page(props: { params: Promise<{ guildId: string }> }) {
  const params = await props.params;
  return <BackupPanel guildId={params.guildId} />;
}
