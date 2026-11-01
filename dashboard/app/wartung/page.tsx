import { PublicUtilityPage } from "@/components/public-utility-page";
export const dynamic = "force-dynamic";
/** Middleware retains its existing maintenance response and access rules. */
export default function MaintenancePage() { return <PublicUtilityPage kind="maintenance" />; }
