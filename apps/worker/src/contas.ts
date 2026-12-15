import { sb } from './db.js'
import { cifrar, decifrar } from './crypto.js'
import { conector } from './conectores/index.js'
import { ErroRede, type Tokens } from './conectores/tipos.js'

export interface Conta { id: string; perfil_id: string; rede: string; external_id: string; username: string | null; status: string }

export async function salvarTokens(contaId: string, t: Tokens) {
  const { error } = await sb.from('studio_contas_tokens').upsert({
    conta_id: contaId,
    access_token_enc: cifrar(t.access_token),
    refresh_token_enc: t.refresh_token ? cifrar(t.refresh_token) : null,
    expira_em: t.expira_em?.toISOString() ?? null,
    escopos: t.escopos ?? [],
    updated_at: new Date().toISOString(),
  })
  if (error) throw new Error(error.message)
}

export async function tokensDa(contaId: string): Promise<Tokens> {
  const { data, error } = await sb.from('studio_contas_tokens').select('*').eq('conta_id', contaId).single()
  if (error || !data) throw new ErroRede('Conta sem token. Reconecte o Instagram.', true)
  return {
    access_token: decifrar(data.access_token_enc),
    refresh_token: data.refresh_token_enc ? decifrar(data.refresh_token_enc) : null,
    expira_em: data.expira_em ? new Date(data.expira_em) : null,
    escopos: data.escopos,
  }
}

export async function marcarErroConta(contaId: string, e: unknown) {
  const err = e as ErroRede
  await sb.from('studio_contas_sociais').update({
    status: err.tokenInvalido ? 'expirada' : 'erro', ultimo_erro: err.message,
  }).eq('id', contaId)
}

/** Renova tokens que vencem em menos de 10 dias. */
export async function renovarTokensProximos() {
  const limite = new Date(Date.now() + 10 * 86400000).toISOString()
  const { data } = await sb.from('studio_contas_tokens').select('conta_id, expira_em, studio_contas_sociais!inner(id, rede, status)').lt('expira_em', limite)
  for (const row of data ?? []) {
    const conta = (row as any).studio_contas_sociais
    if (conta.status === 'desconectada') continue
    try {
      const t = await tokensDa(row.conta_id)
      const novo = await conector(conta.rede).renovarToken(t)
      await salvarTokens(row.conta_id, novo)
      await sb.from('studio_contas_sociais').update({ status: 'conectada', ultimo_erro: null }).eq('id', row.conta_id)
      console.log(`[tokens] renovado ${row.conta_id}`)
    } catch (e) {
      console.error(`[tokens] falha ${row.conta_id}`, (e as Error).message)
      await marcarErroConta(row.conta_id, e)
    }
  }
}
