"use client";
import AdminGate from "@/components/AdminGate";
import QuoteBuilder from "@/components/QuoteBuilder";

export default function QuoteBuilderPage() {
  return <AdminGate><QuoteBuilder /></AdminGate>;
}
