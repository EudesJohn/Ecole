const path = require('node:path');
const { createClient } = require('@supabase/supabase-js');

if (process.env.NODE_ENV !== 'production') {
  require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
}

const url = process.env.SUPABASE_URL?.trim();
const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
if (!url || !key) throw new Error('Configuration serveur Supabase manquante.');

const options = {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
};
const supabase = createClient(url, key, options);
const createAuthClient = () => createClient(url, key, options);
const createUserClient = (token) =>
  createClient(url, key, {
    ...options,
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

module.exports = { supabase, createAuthClient, createUserClient };
