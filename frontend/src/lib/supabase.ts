import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

/** True when frontend/.env has been filled in. The login pages show a helpful message if not. */
export const supabaseConfigured = Boolean(url && anonKey)

// Placeholders keep the app from crashing on start-up when .env is still empty.
export const supabase = createClient(url || 'http://localhost:54321', anonKey || 'missing-anon-key', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
})
