"use client";
import { CloudyCloset } from "@/components/cloudy/cloudy-closet";
import { DashboardTabFrame } from "@/components/dashboard/dashboard-page-header";
import { useLanguage } from "@/lib/i18n/LanguageContext";

export default function Page() {
  const de = useLanguage().language === "de";
  return (
    <DashboardTabFrame eyebrow={null} title={de ? "Cloudys Kleiderschrank" : "Cloudy’s wardrobe"}
      description={de ? "Probiere Kleidung an, speichere Outfits und teile deine Favoriten." : "Try on clothes, save outfits and share your favourites."}>
      <CloudyCloset />
    </DashboardTabFrame>
  );
}
