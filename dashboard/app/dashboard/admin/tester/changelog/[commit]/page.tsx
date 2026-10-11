import { notFound } from "next/navigation";
import { TesterChangeDetail } from "@/components/dashboard/tester-change-archive";

export default function Page({ params }: { params: { commit: string } }) {
  if (!/^[0-9a-f]{7,40}$/i.test(params.commit)) notFound();
  return <TesterChangeDetail commit={params.commit} />;
}
