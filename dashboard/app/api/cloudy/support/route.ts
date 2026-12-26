import { device } from "@/lib/ai-device";
import { publicTeam } from "@/lib/public-team";

export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const topic = params.get("topic");
  const en = params.get("lang") === "en";
  const t = (de: string, eng: string) => (en ? eng : de);
  const answer = (text: string) =>
    Response.json(
      { text, links: [], sources: [], mode: "chat", expression: "idle" },
      { headers: { "Cache-Control": "no-store" } },
    );
  if (topic === "team")
    return answer(
      publicTeam()
        .map((m) => m.name + " · " + m.role)
        .join("\n"),
    );
  if (!topic || !["changes", "giveaway", "incident", "news"].includes(topic))
    return new Response(null, { status: 400 });
  try {
    const res = await device("public-cloudy-read-only", "public_info", {
      topic,
    });
    if (!res.ok) throw Error();
    const data = (await res.json()) as {
      online: boolean;
      posts: { at: string; text: string; url: string }[];
    };
    const status =
      topic === "incident"
        ? (data.online
            ? t(
                "Der Bot ist mit Discord verbunden.",
                "The bot is connected to Discord.",
              )
            : t(
                "Der Bot meldet keine aktive Discord-Verbindung.",
                "The bot reports no active Discord connection.",
              )) + "\n"
        : "";
    return answer(
      status +
        (data.posts
          .map(
            (p) =>
              new Date(p.at).toLocaleString(en ? "en-GB" : "de-DE", {
                timeZone: "Europe/Berlin",
              }) +
              " (Berlin)\n" +
              p.text +
              "\n" +
              p.url,
          )
          .join("\n\n") ||
          t(
            "Keine passenden öffentlichen Mitteilungen gefunden.",
            "No matching public announcements found.",
          )),
    );
  } catch {
    return answer(
      t(
        "Ich erreiche den Bot gerade nicht. Der aktuelle Discord-Status ist unbekannt. Prüfe /status.",
        "I can't reach the bot right now. Discord status is unknown. Check /status.",
      ),
    );
  }
}
