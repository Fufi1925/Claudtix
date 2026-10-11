import { TodoPanel } from "@/components/dashboard/todo-panel";
export default function TodoPage({ params }: { params: { guildId: string } }) {
  return <TodoPanel key={params.guildId} guildId={params.guildId} />;
}
