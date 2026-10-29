import { TodoPanel } from "@/components/dashboard/todo-panel";
export default async function TodoPage(props: { params: Promise<{ guildId: string }> }) {
  const params = await props.params;
  return <TodoPanel key={params.guildId} guildId={params.guildId} />;
}
