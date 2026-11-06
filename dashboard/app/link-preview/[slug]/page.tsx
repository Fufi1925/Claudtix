import { notFound } from "next/navigation";
import { previewBySlug } from "@/lib/link-previews";
import { linkPreviewMetadata } from "@/lib/link-preview-metadata";
import { websiteOrigin } from "@/lib/website";
import { websiteLanguage } from "@/lib/i18n/server-language";
import { publicPageCopy } from "@/lib/public-seo";

export const dynamic = "force-dynamic";

/** Public marketing HTML only; never import authenticated pages or APIs here. */
export async function generateMetadata(props: { params: Promise<{ slug: string }> }) {
  const params = await props.params;
  const page = previewBySlug(params.slug);
  if (!page) notFound();
  return {
    ...linkPreviewMetadata(page, await websiteLanguage()),
    robots: { index: false, follow: true },
  };
}

export default async function LinkPreviewPage(
  props: {
    params: Promise<{ slug: string }>;
  }
) {
  const params = await props.params;
  const page = previewBySlug(params.slug);
  if (!page) notFound();
  const copy = publicPageCopy(page, await websiteLanguage());
  return (
    <main className="mx-auto max-w-3xl px-6 py-20">
      <h1 className="text-3xl font-semibold">{copy.title}</h1>
      <p className="mt-5 text-slate-400">{copy.description}</p>
      <a
        className="mt-8 inline-block rounded-xl bg-zinc-300 px-5 py-3 font-semibold text-black"
        href={new URL(page.buttons[0].destination, websiteOrigin()).href}
      >
        {page.buttons[0].label}
      </a>
    </main>
  );
}
