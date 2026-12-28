"use client";

import { Printer } from "lucide-react";

export function PrintButton({ label }: { label: string }) {
  return <button type="button" className="lg-print" onClick={() => window.print()}><Printer size={17} aria-hidden />{label}</button>;
}
