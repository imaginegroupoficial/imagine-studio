import { supabase } from './supabase'
import type { Conteudo } from './types'
import { validarConteudo } from '@/redes/registry'
import { registrarAtividade } from '@/hooks/queries'

export function errosParaAgendar(c: Conteudo): string[] {
  const erros: string[] = []
  const destinos = c.studio_conteudo_destinos ?? []
  if (!c.data_publicacao) erros.push('Defina a data e o horário de publicação')
  if (!destinos.length) erros.push('Escolha ao menos uma conta para publicar')
  for (const d of destinos) {
    validarConteudo(d.rede, c.formato, c.copy ?? '', c.studio_conteudo_midias ?? [])
      .filter((v) => v.tipo === 'erro')
      .forEach((v) => erros.push(v.msg))
  }
  return Array.from(new Set(erros))
}

/** Cria/atualiza a fila de publicação para cada destino e move o conteúdo para "agendado". */
export async function agendarConteudo(c: Conteudo, agora = false) {
  const quando = agora ? new Date().toISOString() : c.data_publicacao!
  if (!agora && new Date(quando).getTime() < Date.now() - 60_000) throw new Error('A data de publicação já passou')

  const { data: existentes } = await supabase.from('studio_publicacoes').select('id, destino_id, status').eq('conteudo_id', c.id)
  for (const d of c.studio_conteudo_destinos ?? []) {
    const ex = existentes?.find((p) => p.destino_id === d.id && ['agendado', 'erro', 'cancelado', 'manual_pendente'].includes(p.status))
    const jaPublicado = existentes?.some((p) => p.destino_id === d.id && ['publicado', 'manual_feito', 'processando'].includes(p.status))
    if (jaPublicado) continue
    if (ex) {
      const { error } = await supabase.from('studio_publicacoes').update({ agendado_para: quando, status: 'agendado', erro: null, tentativas: 0 }).eq('id', ex.id)
      if (error) throw new Error(error.message)
    } else {
      const { error } = await supabase.from('studio_publicacoes').insert({ destino_id: d.id, conteudo_id: c.id, conta_id: d.conta_id, agendado_para: quando })
      if (error) throw new Error(error.message)
    }
  }
  const patch: Partial<Conteudo> = { etapa: 'agendado' }
  if (agora) patch.data_publicacao = quando
  await supabase.from('studio_conteudos').update(patch).eq('id', c.id)
  await registrarAtividade({ perfil_id: c.perfil_id, entidade: 'conteudo', entidade_id: c.id, acao: agora ? 'publicar_agora' : 'agendou', detalhes: { quando } })
}

export async function cancelarAgendamento(c: Conteudo) {
  await supabase.from('studio_publicacoes').update({ status: 'cancelado' }).eq('conteudo_id', c.id).in('status', ['agendado', 'erro', 'manual_pendente'])
  await supabase.from('studio_conteudos').update({ etapa: 'aprovado' }).eq('id', c.id)
  await registrarAtividade({ perfil_id: c.perfil_id, entidade: 'conteudo', entidade_id: c.id, acao: 'cancelou_agendamento' })
}
