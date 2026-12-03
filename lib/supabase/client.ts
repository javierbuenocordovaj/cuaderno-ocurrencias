"use client";

import { createClient } from "@supabase/supabase-js";
import { anonymousClientOptions, getSupabaseConfig } from "@/lib/supabase/config";

export function createBrowserSupabaseClient() {
  const { url, publishableKey } = getSupabaseConfig();
  return createClient(url, publishableKey, anonymousClientOptions);
}

// Separate authenticated browser client: preserve the anonymous factory's contract.
let sessionClient: ReturnType<typeof createClient> | undefined;
export function getSessionSupabaseClient() {
  if (typeof window === "undefined") throw new Error("Browser session client required.");
  if (!sessionClient) {
    const { url, publishableKey } = getSupabaseConfig();
    sessionClient = createClient(url, publishableKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
    });
  }
  return sessionClient;
}
