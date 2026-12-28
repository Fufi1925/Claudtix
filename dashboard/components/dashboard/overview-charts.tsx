"use client";

/**
 * Verlauf über alle Server. „Reichweite“ ist die Summe der Mitgliederzahlen:
 * Wer auf drei Servern ist, zählt dreimal. Deshalb heißt sie nicht Mitglieder.
 */

import React, { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { day } from "@/lib/admin-format";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import { AdminLineChart } from "./admin-chart";
import { Empty, LoadError, Section, Segmented, Skeleton, Split } from "./admin-ui";

interface Verlauf {
  days: string[];
  members: Array<number | null>;
  joins: Array<number | null>;
  leaves: Array<number | null>;
  commands: Array<number | null>;
  guild_count: number;
  has_data: boolean;
}

export function OverviewCharts() {
  useWebsiteLocale();
  const [days, setDays] = useState<"7" | "30" | "90">("30");
  const [data, setData] = useState<Verlauf | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let abgebrochen = false;
    setFailed(false);
    api.getAdminHistory(Number(days))
      .then((antwort) => {
        // Nach einem schnellen Wechsel kann die alte Antwort zuletzt eintreffen.
        if (!abgebrochen) setData(antwort);
      })
      .catch(() => { if (!abgebrochen) { setData(null); setFailed(true); } });
    return () => {
      abgebrochen = true;
    };
  }, [days, attempt]);
  const labels = (data?.days || []).map(day);
  return (
    <Section title="Verlauf" hint="Alle Server zusammen. Eine Lücke bedeutet: an dem Tag wurde nicht gemessen." surface={false}
      actions={<Segmented label="Zeitraum" value={days} onChange={setDays} options={[{ value: "7", label: "7 Tage" }, { value: "30", label: "30 Tage" }, { value: "90", label: "90 Tage" }]} />}>
      {failed ? <LoadError message="Der Bot antwortet gerade nicht." onRetry={() => setAttempt((value) => value + 1)} />
        : !data ? <Skeleton rows={4} />
          : !data.has_data ? <div className="adm-surface"><Empty title="Noch keine Messungen">Der Bot misst alle 30 Minuten. Ein Verlauf braucht mindestens zwei Tage.</Empty></div>
            : <div className="adm-stack" style={{ gap: 16 }}>
              <div className="adm-surface"><h3 className="adm-small adm-muted">Reichweite</h3><AdminLineChart label="Reichweite" labels={labels} series={[{ key: "members", name: "Nutzer auf allen Servern", values: data.members }]} height={230} /></div>
              <Split className="adm-split-tight">
                <div className="adm-surface"><h3 className="adm-small adm-muted">Befehle pro Tag</h3><AdminLineChart label="Befehle pro Tag" labels={labels} series={[{ key: "commands", name: "Aufrufe", values: data.commands }]} height={190} /></div>
                <div className="adm-surface"><h3 className="adm-small adm-muted">Kommen und Gehen</h3><AdminLineChart label="Kommen und Gehen" labels={labels} series={[{ key: "joins", name: "Beitritte", values: data.joins }, { key: "leaves", name: "Austritte", values: data.leaves }]} height={190} /></div>
              </Split>
            </div>}
    </Section>
  );
}
