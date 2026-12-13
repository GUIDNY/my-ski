import type { Metadata } from "next";
import AboutPage from "@/components/intl/AboutPage";
import { pageMetadata } from "@/lib/intl/metadata";

export const metadata: Metadata = pageMetadata("en", "/about", {
  title: "About SkiShare: an Israeli company renting apartments in Val Thorens",
  description: "SkiShare (Ski Share Ltd.) is an Israeli company that rents apartments in Val Thorens, France: its own apartments and weekly ones, booked and paid by card on the site.",
});

export default function Page() {
  return <AboutPage lang="en" />;
}
