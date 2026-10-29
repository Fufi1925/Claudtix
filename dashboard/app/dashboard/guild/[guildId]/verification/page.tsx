import { VerifyPanel } from "@/components/dashboard/verify-panel";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function Page(props: { params: Promise<{ guildId: string }> }) {
  const params = await props.params;
  return <div className="mx-auto max-w-6xl"><VerifyPanel guildId={params.guildId} /></div>;
}
