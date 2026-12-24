import type { Metadata } from "next";
import ResidencesPage, { residencesMetadata } from "@/components/intl/ResidencesPage";

// live prices, regenerated in the background at most every hour (an ASCII address, so that is safe)
export const revalidate = 3600;

export const generateMetadata = (): Promise<Metadata> => residencesMetadata("en");

export default function Page() {
  return <ResidencesPage lang="en" />;
}
