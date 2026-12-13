import type { Metadata } from "next";
import AboutPage from "@/components/intl/AboutPage";
import { pageMetadata } from "@/lib/intl/metadata";

export const metadata: Metadata = pageMetadata("fr", "/about", {
  title: "À propos de SkiShare : location d'appartements à Val Thorens",
  description: "SkiShare (Ski Share Ltd.) est une société israélienne qui loue des appartements à Val Thorens : ses propres appartements et des locations à la semaine, réservés et payés par carte sur le site.",
});

export default function Page() {
  return <AboutPage lang="fr" />;
}
