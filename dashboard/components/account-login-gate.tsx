"use client";
import { CloudySettings } from "@/components/cloudy/cloudy-settings";
import { openLoginPanel } from "@/lib/login-panel";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { LogIn, UserRound } from "lucide-react";
import Link from "next/link";

export function AccountLoginGate() {
  const en = useLanguage().language === "en";
  return (
    <main className="ct-account ct-gate">
      <section>
        <span className="ct-mark"><UserRound size={36} aria-hidden /></span>
        <h1 id="account-login-title">{en ? "Your CloudTIX account" : "Dein CloudTIX-Konto"}</h1>
        <p>{en ? "Sign in to see your activity, manage Premium and review your privacy settings." : "Melde dich an, um deine Aktivität anzusehen, Premium zu verwalten und deine Privatsphäre einzustellen."}</p>
        <button type="button" onClick={() => openLoginPanel()}>
          <LogIn size={20} aria-hidden />{en ? "Sign in with Discord" : "Mit Discord anmelden"}
        </button>
        <Link href="/">{en ? "Back to home" : "Zur Startseite"}</Link>
        <div className="mt-4 text-left [&>section]:flex-col [&>section]:items-stretch"><CloudySettings /></div>
      </section>
    </main>
  );
}
