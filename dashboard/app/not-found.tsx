import { NotFoundPage } from "@/components/not-found-page";

export const metadata = {
  title: "Seite nicht gefunden",
  robots: { index: false, follow: false },
};

export default function NotFound() {
  return <NotFoundPage />;
}
