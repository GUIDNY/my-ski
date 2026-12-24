import type { Metadata } from "next";
import ResidencePage, { residenceMetadata, residenceParams } from "@/components/intl/ResidencePage";

type Props = { params: Promise<{ slug: string }> };

// only the residences of lib/intl/residence-pages (any other address is a 404); live prices,
// regenerated in the background at most every hour (ASCII addresses, so that is safe)
export const dynamicParams = false;
export const revalidate = 3600;

export const generateStaticParams = residenceParams;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return residenceMetadata("fr", (await params).slug);
}

export default async function Page({ params }: Props) {
  return <ResidencePage lang="fr" slug={(await params).slug} />;
}
