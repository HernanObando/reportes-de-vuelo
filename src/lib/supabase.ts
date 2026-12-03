import { createClient } from '@supabase/supabase-js'
import type { Database } from './database.types'

// Cliente de Supabase para el frontend. Solo usa la clave publicable: la clave
// secreta o service_role nunca va en el frontend ni en el repositorio.
// Los valores vienen de .env.local (ver .env.example). Los tipos de la base
// (database.types.ts) se generan con: npx supabase gen types --lang typescript --remote
const url: unknown = import.meta.env.VITE_SUPABASE_URL
const clavePublicable: unknown = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

if (typeof url !== 'string' || url === '') {
  throw new Error('Falta VITE_SUPABASE_URL en .env.local (ver .env.example).')
}
if (typeof clavePublicable !== 'string' || clavePublicable === '') {
  throw new Error('Falta VITE_SUPABASE_PUBLISHABLE_KEY en .env.local (ver .env.example).')
}

export const supabase = createClient<Database>(url, clavePublicable)
