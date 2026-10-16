"use client";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ShiftStatistics } from "@/components/dashboard/shift-statistics";

function PersonalShifts() {
  const query = useSearchParams();
  const server = query.get("server") || "";
  return <ShiftStatistics initialGuildId={/^[1-9][0-9]{16,19}$/.test(server) ? server : ""} />;
}

export default function Page() {
  return <Suspense><PersonalShifts /></Suspense>;
}
