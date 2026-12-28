"use client";

/**
 * Rahmen aller Admin-Seiten. Das Dashboard-Layout liefert Konto, Rolle und
 * Hinweise einmal; Seitenleiste und Kopfzeile lesen sie von hier, statt sie
 * ein zweites Mal abzufragen.
 */

import React, { createContext, useContext } from "react";
import { TooltipHost } from "./admin-ui";

export type AdminAccess = {
  user_id?: string;
  is_owner: boolean;
  is_configured_owner?: boolean;
  owner_privileges?: Record<string, boolean>;
  permissions: string[];
  highest_rank: number;
  /** null: Rolle ohne Serverbegrenzung */
  accessible_guilds: string[] | null;
  roles: Array<{ key: string; label: string; color?: string; rank?: number }>;
};

export type AdminChrome = {
  access: AdminAccess | null;
  accessError: boolean;
  reloadAccess: () => void;
  notification: string | null;
  dismissNotification: () => void;
  maintenance: boolean;
  premium: string | null;
  supportInvite: string;
};

const Context = createContext<AdminChrome | null>(null);

export function useAdminChrome(): AdminChrome {
  const value = useContext(Context);
  if (!value) throw new Error("AdminShell fehlt.");
  return value;
}

export function AdminShell({ chrome, children }: { chrome: AdminChrome; children: React.ReactNode }) {
  return (
    <Context.Provider value={chrome}>
      <div className="adm" data-admin-dashboard="true">
        {children}
        <TooltipHost />
      </div>
    </Context.Provider>
  );
}
