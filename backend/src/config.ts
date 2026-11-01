import { createClient } from '@supabase/supabase-js';

// Values come from .env (loaded by `node --env-file=.env`).
export const FRONTEND_URL = process.env.FRONTEND_URL ?? 'http://localhost:3000';

// Returns a fresh Supabase client. We don't share one client because logging a user
// in stores their session on the client, and the next request would run as that user.
export function supabase() {
  return createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!,
    { auth: { persistSession: false } },
  );
}
