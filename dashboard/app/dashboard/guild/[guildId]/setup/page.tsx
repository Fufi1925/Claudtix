import { SetupWorkspace } from "@/components/dashboard/setup/setup-workspace";

export default async function SetupPage({ params }: { params: Promise<{ guildId: string }> }) {
  return <SetupWorkspace guildId={(await params).guildId} />;
}
