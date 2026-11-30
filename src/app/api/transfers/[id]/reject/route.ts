import { createServerClient } from "@/lib/supabase-server";
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-auth";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = await requireAdmin(req);
  if (denied) return denied;
  const { id } = await params;
  const db = createServerClient();
  const { data, error } = await db.from("transfers").update({ status: "rejected" })
    .eq("id", id).is("winteride_ref", null).or("status.is.null,status.eq.pending").select().maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "הבקשה כבר הוזמנה או בתהליך" }, { status: 409 });
  return NextResponse.json(data);
}
