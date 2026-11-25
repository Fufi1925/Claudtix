"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";

export function OutsideDesignPreview({ children }: { children: ReactNode }) {
  return usePathname() === "/new-homepage1173" ? null : children;
}
