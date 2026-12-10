"use client";
import QuoteBuilder from "@/components/QuoteBuilder";

// the admin's group quote builder, for the sellers too (Idan, 9.12.2026). Same engine; nothing goes to the customer.
export default function SellerQuoteBuilder() {
  return <div className="p-4 md:p-8 max-w-6xl"><QuoteBuilder api="/api/seller/quote-builder" seller /></div>;
}
