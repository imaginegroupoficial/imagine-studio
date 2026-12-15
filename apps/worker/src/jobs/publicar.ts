import { pool, sb, notificar, equipeDoPerfil, atividade } from '../db.js'
import { tokensDa, marcarErroConta } from '../contas.js'
import { conector } from '../conectores/index.js'
import { ErroRede } from '../conectores/tipos.js'

const MAX_TENTATIVAS = 3
let rodando = false

/**
 * Pega publicações vencidas de forma atômica (FOR UPDATE SKIP LOCKED),
 * marca como "processando" e publica uma a uma.
 */
export async function processarFila() {
  if (rodando) return
  rodando = true
  try {
    const { rows } = await pool.query<{ id: string }>(`
      update studio_publicacoes set status = 'processando', tentativas = tentativas + 1, updated_at = now()
      where id in (
        select id from studio_publicacoes
        where status = 'agendado' and agendado_para <= now()
        order by agendado_para
        for update skip locked
        limit 5
      )
      returning id`)
    for (const r of rows) await publicarUma(r.id)
  } catch (e) {
    console.error('[fila]', (e as Error).message)
  } finally {
    rodando = false
  }
}

async function publicarUma(pubId: string) {
  const { data: pub } = await sb.from('studio_publicacoes')
    .select('*, studio_conteudo_destinos(*), studio_contas_sociais(*), studio_conteudos(*, studio_conteudo_midias(*))')
    .eq('id', pubId).single()
  if (!pub) return
  const c = pub.studio_conteudos
  const conta = pub.studio_contas_sociais
  const destino = pub.studio_conteudo_destinos
  const equipe = await equipeDoPerfil(c.perfil_id)
  const responsaveis = Array.from(new Set([...(c.responsavel_id ? [c.responsavel_id] : []), ...equipe]))

  // publicação manual: só avisa a equipe
  if (c.publicacao_manual) {
    await sb.from('studio_publicacoes').update({ status: 'manual_pendente', tentativas: 0 }).eq('id', pubId)
    await notificar(responsaveis, 'Hora de postar manualmente', `${c.titulo} · @${conta.username}`, '/publicacoes')
    return
  }

  try {
    const tokens = await tokensDa(conta.id)
    const midias = [...(c.studio_conteudo_midias ?? [])].sort((a: any, b: any) => a.ordem - b.ordem)
      .map((m: any) => ({ tipo: m.tipo, url: m.url_publica }))
    const r = await conector(conta.rede).publicar(tokens, conta.external_id, {
      formato: destino.formato ?? c.formato,
      legenda: c.copy ?? '',
      midias,
      primeiro_comentario: c.primeiro_comentario,
      opcoes: destino.opcoes ?? {},
    })
    await sb.from('studio_publicacoes').update({
      status: 'publicado', external_id: r.external_id, permalink: r.permalink ?? null, publicado_em: new Date().toISOString(), erro: r.aviso ?? null,
    }).eq('id', pubId)

    // conteúdo vira "publicado" quando todos os destinos terminaram
    const { data: pend } = await sb.from('studio_publicacoes').select('id').eq('conteudo_id', c.id).in('status', ['agendado', 'processando', 'erro'])
    if (!pend?.length) await sb.from('studio_conteudos').update({ etapa: 'publicado' }).eq('id', c.id)

    // já liga o post publicado ao conteúdo para métricas por linha editorial
    await sb.from('studio_posts').upsert({
      conta_id: conta.id, external_id: r.external_id, publicacao_id: pubId, conteudo_id: c.id,
      tipo: c.formato === 'reels' ? 'REELS' : c.formato === 'carrossel' ? 'CAROUSEL_ALBUM' : c.formato === 'story' ? 'STORY' : 'IMAGE',
      legenda: c.copy, permalink: r.permalink, publicado_em: new Date().toISOString(),
      media_url: midias[0]?.url, thumbnail_url: c.studio_conteudo_midias?.[0]?.thumbnail_url,
    }, { onConflict: 'conta_id,external_id' })

    await atividade({ perfil_id: c.perfil_id, entidade: 'conteudo', entidade_id: c.id, acao: 'publicou', detalhes: { permalink: r.permalink } })
    await notificar(responsaveis, 'Publicado no Instagram ✓', `${c.titulo} · @${conta.username}`, `/conteudos/${c.id}`)
    console.log(`[publicar] ok ${pubId} → ${r.permalink}`)
  } catch (e) {
    const err = e as ErroRede
    const tentar = err.temporario && pub.tentativas < MAX_TENTATIVAS
    await sb.from('studio_publicacoes').update({
      status: tentar ? 'agendado' : 'erro',
      agendado_para: tentar ? new Date(Date.now() + pub.tentativas * 5 * 60_000).toISOString() : pub.agendado_para,
      erro: err.message,
    }).eq('id', pubId)
    if (err.tokenInvalido) await marcarErroConta(conta.id, err)
    if (!tentar) {
      await atividade({ perfil_id: c.perfil_id, entidade: 'conteudo', entidade_id: c.id, acao: 'erro', detalhes: { erro: err.message } })
      await notificar(responsaveis, 'Erro ao publicar', `${c.titulo}: ${err.message}`, '/publicacoes')
    }
    console.error(`[publicar] erro ${pubId}`, err.message)
  }
}
