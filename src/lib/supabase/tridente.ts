import { createClient } from '@supabase/supabase-js';

export function createTridenteServiceClient() {
  const supabaseUrl = process.env.TRIDENTE_SUPABASE_URL;
  const serviceRoleKey = process.env.TRIDENTE_SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    return null;
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
