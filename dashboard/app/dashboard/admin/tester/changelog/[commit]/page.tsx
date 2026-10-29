import { notFound } from "next/navigation";
import { TesterChangeDetail } from "@/components/dashboard/tester-change-archive";

export default async function Page(props: { params: Promise<{ commit: string }> }) {
  const params = await props.params;
  if (!/^[0-9a-f]{7,40}$/i.test(params.commit)) notFound();
  return <TesterChangeDetail commit={params.commit} />;
}
