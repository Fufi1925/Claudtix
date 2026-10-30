"use client";

import React, { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import { openLoginPanel } from "@/lib/login-panel";
import { SUPPORT_INVITE } from "@/lib/legal";

const ERROR_MESSAGES: Record<string, { title: string; desc: string }> = {
  ConsentDeclined: {
    title: "Anmeldung abgebrochen",
    desc: "Du hast die Discord-Autorisierung abgelehnt. Du kannst die Anmeldung jederzeit erneut versuchen.",
  },
  Configuration: {
    title: "Server-Konfigurationsfehler",
    desc: "Die Anmeldung ist gerade nicht verfügbar. Bitte versuche es später erneut oder wende dich an den Support.",
  },
  AccessDenied: {
    title: "Zugriff verweigert",
    desc: "Du hast keine Berechtigung dich anzumelden.",
  },
  Verification: {
    title: "Verifizierung fehlgeschlagen",
    desc: "Der Verifizierungslink ist abgelaufen oder wurde bereits verwendet.",
  },
  Default: {
    title: "Authentifizierungsfehler",
    desc: "Ein unbekannter Fehler ist aufgetreten.",
  },
  OAuthSignin: {
    title: "OAuth-Anmeldung fehlgeschlagen",
    desc: "Fehler beim Starten des Discord-Anmeldevorgangs.",
  },
  OAuthCallback: {
    title: "OAuth-Callback fehlgeschlagen",
    desc: "Die Discord-Antwort konnte nicht bestätigt werden. Bitte starte die Anmeldung erneut.",
  },
  OAuthAccountNotLinked: {
    title: "Konto nicht verknüpft",
    desc: "Dieses Konto ist bereits mit einer anderen Anmeldemethode verknüpft.",
  },
  CredentialsSignin: {
    title: "Anmeldung fehlgeschlagen",
    desc: "Ungültige Anmeldedaten.",
  },
  SessionRequired: {
    title: "Sitzung erforderlich",
    desc: "Bitte melde dich an um fortzufahren.",
  },
};

function ErrorContent() {
  const searchParams = useSearchParams();
  const error = searchParams.get("error") || "Default";
  const declined = error === "ConsentDeclined";
  const locale = useWebsiteLocale();
  const errorInfo = declined && !locale.startsWith("de")
    ? { title: "Sign-in cancelled", desc: "You declined Discord authorization. You can try signing in again at any time." }
    : ERROR_MESSAGES[error] || ERROR_MESSAGES.Default;

  return (
    <div className="min-h-screen bg-transparent flex items-center justify-center p-6">
      <div className="max-w-md w-full text-center">
        <div className="h-20 w-20 bg-blue-500/10 rounded-3xl flex items-center justify-center mx-auto mb-6">
          {declined ? <RefreshCw className="h-10 w-10 text-blue-500" /> : <AlertTriangle className="h-10 w-10 text-blue-500" />}
        </div>
        
        <h1 className="text-3xl font-bold text-white mb-3">{errorInfo.title}</h1>
        <p className="text-slate-400 mb-2">{errorInfo.desc}</p>
        {!declined && <p className="text-xs text-slate-600 mb-8 font-mono">Fehler-Code: {error}</p>}

        <div className="flex flex-col gap-3">
          <Link href="/">
            <Button className="w-full gap-2 h-12 font-bold bg-blue-600 hover:bg-blue-500">
              <ArrowLeft className="h-4 w-4" />
              Zurück zur Startseite
            </Button>
          </Link>
          <Button 
            variant="outline" 
            className="w-full gap-2 h-12 font-bold border-slate-800"
            onClick={() => openLoginPanel(searchParams.get("next") || searchParams.get("callbackUrl") || "/dashboard")}
          >
            <RefreshCw className="h-4 w-4" />
            Erneut versuchen
          </Button>
        </div>

        {!declined && <div className="mt-8 p-4 bg-slate-900/50 rounded-xl border border-slate-800 text-left">
          <p data-no-translate className="text-sm text-slate-400">{locale.startsWith("de") ? "Falls die Anmeldung erneut scheitert, prüfe den Status oder melde den angezeigten Fehlercode im Support. Sende keine Passwörter oder Zugangsdaten." : "If signing in fails again, check the status or report the displayed error code to support. Never send passwords or credentials."}</p>
          <div className="mt-3 flex gap-4 text-sm"><Link href="/status" className="underline">Status</Link><a href={SUPPORT_INVITE} target="_blank" rel="noopener noreferrer" className="underline">Support</a></div>
        </div>}
      </div>
    </div>
  );
}

export default function AuthErrorPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-transparent flex items-center justify-center text-white">Laden...</div>}>
      <ErrorContent />
    </Suspense>
  );
}
