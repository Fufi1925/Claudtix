import {IdeaDetail} from "@/components/ideas-system";
export const dynamic="force-dynamic";
export default async function Page(props:{params: Promise<{ideaId:string}>}) {
  const params = await props.params;
  return <IdeaDetail id={params.ideaId}/>
}
