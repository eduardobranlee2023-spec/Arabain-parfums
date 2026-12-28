import { createClient } from '@supabase/supabase-js';

export function createTridenteServiceClient() {
  const supabaseUrl = process.env.TRIDENTE_SUPABASE_URL;
  const secretKey =
    process.env.TRIDENTE_SUPABASE_SECRET_KEY
    || process.env.TRIDENTE_SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !secretKey) {
    return null;
  }

  return createClient(supabaseUrl, secretKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
