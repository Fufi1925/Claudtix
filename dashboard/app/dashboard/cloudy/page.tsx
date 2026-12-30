"use client";
import { CloudyCloset } from "@/components/cloudy/cloudy-closet";
import { DashboardTabFrame } from "@/components/dashboard/dashboard-page-header";
import { useLanguage } from "@/lib/i18n/LanguageContext";

export default function Page() {
  const de = useLanguage().language === "de";
  return (
    <DashboardTabFrame title={de ? "Cloudys Kleiderschrank" : "Cloudy’s wardrobe"}
      description={de ? "Such aus, was Cloudy trägt. Er behält den Look im ganzen Dashboard." : "Choose what Cloudy wears. He keeps the look across the dashboard."}>
      <CloudyCloset />
    </DashboardTabFrame>
  );
}
