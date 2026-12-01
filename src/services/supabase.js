import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const chave = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabaseConfigurado = Boolean(url && chave);

if (!supabaseConfigurado) {
    console.error('Configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY no arquivo .env (veja .env.example).');
}

// A autenticação é própria do ERP (fn_login + token), por isso a sessão do Supabase Auth fica desligada.
export const supabase = createClient(url || 'http://localhost:54321', chave || 'chave-nao-configurada', {
    auth: { persistSession: false, autoRefreshToken: false },
});

