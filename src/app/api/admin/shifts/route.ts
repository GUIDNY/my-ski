import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-auth";
import { createServerClient } from "@/lib/supabase-server";
import { readShifts, saveShiftWeek, cleanWeek, isWeekKey } from "@/lib/shifts";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const denied = await requireAdmin(req);
  if (denied) return denied;
  return NextResponse.json({ weeks: await readShifts(createServerClient()) });
}

// POST { week: "YYYY-MM-DD" (a Sunday), data: ShiftWeek } — saves that one week
export async function POST(req: NextRequest) {
  const denied = await requireAdmin(req);
  if (denied) return denied;
  const b = await req.json().catch(() => ({}));
  if (!isWeekKey(b.week)) return NextResponse.json({ error: "שבוע לא תקין" }, { status: 400 });
  const weeks = await saveShiftWeek(createServerClient(), b.week, cleanWeek(b.data));
  return NextResponse.json({ ok: true, weeks });
}
