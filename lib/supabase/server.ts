import "server-only";

import { createClient } from "@supabase/supabase-js";
import { anonymousClientOptions, getSupabaseConfig } from "@/lib/supabase/config";

export function createServerSupabaseClient() {
  const { url, publishableKey } = getSupabaseConfig();
  return createClient(url, publishableKey, anonymousClientOptions);
}
