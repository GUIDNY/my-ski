"use client";
import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase-client";
import { isAdminEmail } from "@/lib/admins";

/** Whether to show an admin's tools. Only for display: the API checks the admin itself. */
export function useIsAdmin(): boolean {
  const [admin, setAdmin] = useState(false);
  useEffect(() => {
    const read = (u?: User | null) => setAdmin(isAdminEmail(u?.email) || u?.app_metadata?.role === "admin");
    supabase.auth.getSession().then(({ data: { session } }) => read(session?.user)).catch(() => {});
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_e, s) => read(s?.user));
    return () => subscription.unsubscribe();
  }, []);
  return admin;
}
