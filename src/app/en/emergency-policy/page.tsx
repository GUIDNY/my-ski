import type { Metadata } from "next";
import EmergencyPolicy from "@/components/intl/legal/EmergencyPolicy";
import { SITE_URL } from "@/lib/intl/config";
import { pageMetadata } from "@/lib/intl/metadata";

export const metadata: Metadata = pageMetadata("en", "/emergency-policy", {
  title: "Emergency and war policy | SkiShare",
  description: "Closed airspace, a cancelled flight or war: what happens with your flight, apartment and ski pass, and how the war cover works.",
  // in Hebrew and English only
  languages: { he: `${SITE_URL}/emergency-policy`, en: `${SITE_URL}/en/emergency-policy` },
});

export default function Page() {
  return <EmergencyPolicy />;
}
