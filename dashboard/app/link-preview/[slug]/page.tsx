import { notFound } from "next/navigation";
import { previewBySlug } from "@/lib/link-previews";
import { linkPreviewMetadata } from "@/lib/link-preview-metadata";
import { websiteOrigin } from "@/lib/website";

export const dynamic = "force-dynamic";

/** Public marketing HTML only; never import authenticated pages or APIs here. */
export async function generateMetadata(props: { params: Promise<{ slug: string }> }) {
  const params = await props.params;
  const page = previewBySlug(params.slug);
  if (!page) notFound();
  return {
    ...linkPreviewMetadata(page),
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
  return (
    <main className="mx-auto max-w-3xl px-6 py-20">
      <h1 className="text-3xl font-semibold">{page.title}</h1>
      <p className="mt-5 text-slate-400">{page.description}</p>
      <a
        className="mt-8 inline-block rounded-xl bg-zinc-300 px-5 py-3 font-semibold text-black"
        href={new URL(page.buttons[0].destination, websiteOrigin()).href}
      >
        {page.buttons[0].label}
      </a>
    </main>
  );
}
