"use server";

import {
  loadPendingOrders,
  type PendingOrdersResult,
} from "@/lib/admin";
import {
  createServerSupabaseClient,
  createServiceSupabaseClient,
} from "@/lib/supabase/server";

export async function refreshPendingOrdersAction(): Promise<PendingOrdersResult> {
  const supabase = await createServerSupabaseClient();
  return loadPendingOrders(supabase, createServiceSupabaseClient);
}
