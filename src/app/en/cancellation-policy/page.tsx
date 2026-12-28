import type { Metadata } from "next";
import CancellationPolicy from "@/components/intl/legal/CancellationPolicy";
import { SITE_URL } from "@/lib/intl/config";
import { pageMetadata } from "@/lib/intl/metadata";

export const metadata: Metadata = pageMetadata("en", "/cancellation-policy", {
  title: "Cancellation policy and refunds | SkiShare",
  description: "How to cancel a SkiShare booking and how much you get back: within 14 days, after 14 days, flexible cancellation and war cover.",
  // in Hebrew and English only
  languages: { he: `${SITE_URL}/cancellation-policy`, en: `${SITE_URL}/en/cancellation-policy` },
});

export default function Page() {
  return <CancellationPolicy />;
}
