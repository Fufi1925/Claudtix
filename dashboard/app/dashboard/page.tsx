import { redirect } from "next/navigation";

/** A normal login lands directly on the user's server selection. */
export default function DashboardPage() {
  redirect("/dashboard/guilds");
}
