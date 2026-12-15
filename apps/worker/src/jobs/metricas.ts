import { sb } from '../db.js'
import { tokensDa, marcarErroConta, type Conta } from '../contas.js'
import { conector } from '../conectores/index.js'

/** Sincroniza perfil, métricas diárias, posts recentes e público de uma conta. */
export async function sincronizarConta(contaId: string, opcoes: { dias?: number; publico?: boolean } = {}) {
  const { data: conta } = await sb.from('studio_contas_sociais').select('*').eq('id', contaId).single<Conta>()
  if (!conta) throw new Error('Conta não encontrada')
  const dias = opcoes.dias ?? 30
  const c = conector(conta.rede)
  try {
    const t = await tokensDa(conta.id)

    const perfil = await c.perfil(t, conta.external_id)
    await sb.from('studio_contas_sociais').update({
      username: perfil.username, nome_exibicao: perfil.nome_exibicao, avatar_url: perfil.avatar_url,
      tipo_conta: perfil.tipo_conta, seguidores: perfil.seguidores, status: 'conectada', ultimo_erro: null,
    }).eq('id', conta.id)

    const serie = await c.metricasConta(t, conta.external_id, dias)
    const hoje = new Date().toISOString().slice(0, 10)
    // seguidores: o valor atual é gravado em hoje; os dias anteriores são reconstruídos com os novos seguidores
    let acumulado = perfil.seguidores ?? null
    const ordenada = serie.sort((a, b) => b.data.localeCompare(a.data))
    const linhas = ordenada.map((d) => {
      const linha = { conta_id: conta.id, ...d, seguidores: acumulado }
      if (acumulado != null && d.novos_seguidores != null) acumulado -= d.novos_seguidores
      return linha
    })
    if (!linhas.some((l) => l.data === hoje)) linhas.push({ conta_id: conta.id, data: hoje, seguidores: perfil.seguidores } as never)
    if (linhas.length) {
      const { error } = await sb.from('studio_metricas_conta_diario').upsert(linhas, { onConflict: 'conta_id,data' })
      if (error) console.error('[metricas] upsert', error.message)
    }

    const posts = await c.posts(t, conta.external_id, new Date(Date.now() - Math.max(dias, 30) * 86400000))
    if (posts.length) {
      const { error } = await sb.from('studio_posts').upsert(
        posts.map((p) => ({ conta_id: conta.id, ...p, metricas_em: new Date().toISOString() })),
        { onConflict: 'conta_id,external_id', ignoreDuplicates: false },
      )
      if (error) console.error('[posts] upsert', error.message)
    }

    if (opcoes.publico && c.publico) {
      const pub = await c.publico(t, conta.external_id)
      if (pub.length) await sb.from('studio_publico').upsert(pub.map((p) => ({ conta_id: conta.id, coletado_em: hoje, ...p })))
    }

    await sb.from('studio_contas_sociais').update({ ultima_sync_em: new Date().toISOString() }).eq('id', conta.id)
    console.log(`[sync] @${perfil.username}: ${serie.length} dias, ${posts.length} posts`)
  } catch (e) {
    await marcarErroConta(conta.id, e)
    throw e
  }
}

export async function sincronizarTodas(opcoes: { dias?: number; publico?: boolean } = {}) {
  const { data } = await sb.from('studio_contas_sociais').select('id').in('status', ['conectada', 'erro'])
  for (const c of data ?? []) {
    try { await sincronizarConta(c.id, opcoes) } catch (e) { console.error('[sync]', c.id, (e as Error).message) }
  }
}
