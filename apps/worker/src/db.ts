import pg from 'pg'
import { createClient } from '@supabase/supabase-js'
import { env } from './env.js'

/** Cliente com service role: ignora RLS. Usado só no servidor. */
export const sb = createClient(env.supabaseUrl, env.serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })

/** Conexão direta ao Postgres para operações atômicas da fila (FOR UPDATE SKIP LOCKED). */
export const pool = new pg.Pool({ connectionString: env.databaseUrl, max: 5 })

export async function notificar(userIds: string[], titulo: string, corpo: string | null, link: string | null) {
  if (!userIds.length) return
  await sb.from('studio_notificacoes').insert(userIds.map((user_id) => ({ user_id, titulo, corpo, link })))
}

export async function equipeDoPerfil(perfilId: string): Promise<string[]> {
  const { data } = await sb.from('studio_perfil_membros').select('user_id').eq('perfil_id', perfilId)
  return (data ?? []).map((r) => r.user_id as string)
}

export async function atividade(a: { perfil_id: string | null; entidade: string; entidade_id: string; acao: string; detalhes?: unknown }) {
  await sb.from('studio_atividades').insert({ ...a, detalhes: a.detalhes ?? {}, autor_externo: 'Imagine Studio' })
}
