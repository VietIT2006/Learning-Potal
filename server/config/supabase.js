import { createClient } from '@supabase/supabase-js';
import './env.js';

const SUPABASE_URL = process.env.VITE_SUPABASE_URL || '';
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';
if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
  console.warn('SUPABASE_SERVICE_ROLE_KEY is unset; privileged database updates may fail under RLS.');
}
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

export default supabase;
