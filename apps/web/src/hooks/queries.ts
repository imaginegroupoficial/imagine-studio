import { useEffect } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { supabase, ok } from '@/lib/supabase'
import type {
  Aprovacao, Comentario, ContaSocial, Conteudo, Demanda, LinhaEditorial, Membro,
  MetricaDia, Notificacao, Perfil, PostRede, Publicacao,
} from '@/lib/types'

/* ============================== equipe */
export const useMembros = () =>
  useQuery({
    queryKey: ['membros'],
    queryFn: async () => ok(await supabase.from('studio_membros').select('*').order('nome')) as Membro[],
    staleTime: 5 * 60_000,
  })

/* ============================== perfis */
export const usePerfis = () =>
  useQuery({
    queryKey: ['perfis'],
    queryFn: async () => ok(await supabase.from('studio_perfis').select('*').order('nome')) as Perfil[],
  })

export const usePerfil = (id?: string) =>
  useQuery({
    queryKey: ['perfil', id],
    enabled: !!id,
    queryFn: async () => ok(await supabase.from('studio_perfis').select('*').eq('id', id!).single()) as Perfil,
  })

export const usePerfilMembros = (perfilId?: string) =>
  useQuery({
    queryKey: ['perfil-membros', perfilId],
    enabled: !!perfilId,
    queryFn: async () => ok(await supabase.from('studio_perfil_membros').select('*').eq('perfil_id', perfilId!)) as { perfil_id: string; user_id: string; funcao: string | null }[],
  })

export const useLinhas = (perfilId?: string) =>
  useQuery({
    queryKey: ['linhas', perfilId ?? 'todas'],
    queryFn: async () => {
      let q = supabase.from('studio_linhas_editoriais').select('*').order('ordem')
      if (perfilId) q = q.eq('perfil_id', perfilId)
      return ok(await q) as LinhaEditorial[]
    },
  })

export const useContas = (perfilId?: string) =>
  useQuery({
    queryKey: ['contas', perfilId ?? 'todas'],
    queryFn: async () => {
      let q = supabase.from('studio_contas_sociais').select('*').order('created_at')
      if (perfilId) q = q.eq('perfil_id', perfilId)
      return ok(await q) as ContaSocial[]
    },
  })

/* ============================== conteúdos */
const SELECT_CONTEUDO = '*, studio_conteudo_midias(*), studio_conteudo_destinos(*)'

export interface FiltroConteudos { perfilId?: string; de?: string; ate?: string; incluirArquivados?: boolean }

export const useConteudos = (f: FiltroConteudos = {}) =>
  useQuery({
    queryKey: ['conteudos', f],
    queryFn: async () => {
      let q = supabase.from('studio_conteudos').select(SELECT_CONTEUDO).order('ordem_kanban').order('created_at', { ascending: false })
      if (f.perfilId) q = q.eq('perfil_id', f.perfilId)
      if (f.de) q = q.gte('data_publicacao', f.de)
      if (f.ate) q = q.lte('data_publicacao', f.ate)
      if (!f.incluirArquivados) q = q.neq('etapa', 'arquivado')
      const rows = ok(await q) as Conteudo[]
      rows.forEach((c) => c.studio_conteudo_midias?.sort((a, b) => a.ordem - b.ordem))
      return rows
    },
  })

export const useConteudo = (id?: string | null) =>
  useQuery({
    queryKey: ['conteudo', id],
    enabled: !!id,
    queryFn: async () => {
      const c = ok(await supabase.from('studio_conteudos').select(SELECT_CONTEUDO).eq('id', id!).single()) as Conteudo
      c.studio_conteudo_midias?.sort((a, b) => a.ordem - b.ordem)
      return c
    },
  })

export function useSalvarConteudo() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (c: Partial<Conteudo> & { id?: string }) => {
      const { studio_conteudo_midias, studio_conteudo_destinos, ...dados } = c
      if (dados.id) {
        return ok(await supabase.from('studio_conteudos').update(dados).eq('id', dados.id).select().single()) as Conteudo
      }
      const { data: u } = await supabase.auth.getUser()
      return ok(await supabase.from('studio_conteudos').insert({ ...dados, created_by: u.user?.id }).select().single()) as Conteudo
    },
    onSuccess: (c) => {
      qc.invalidateQueries({ queryKey: ['conteudos'] })
      qc.invalidateQueries({ queryKey: ['conteudo', c.id] })
      qc.invalidateQueries({ queryKey: ['dashboard'] })
    },
    onError: (e: Error) => toast.error(e.message),
  })
}

export function useMoverConteudo() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (p: { id: string; patch: Partial<Conteudo> }) =>
      ok(await supabase.from('studio_conteudos').update(p.patch).eq('id', p.id).select().single()),
    onMutate: async (p) => {
      await qc.cancelQueries({ queryKey: ['conteudos'] })
      const snapshots = qc.getQueriesData<Conteudo[]>({ queryKey: ['conteudos'] })
      snapshots.forEach(([key, data]) => {
        if (data) qc.setQueryData(key, data.map((c) => (c.id === p.id ? { ...c, ...p.patch } : c)))
      })
      return { snapshots }
    },
    onError: (e: Error, _p, ctx) => {
      ctx?.snapshots.forEach(([k, d]) => qc.setQueryData(k, d))
      toast.error(e.message)
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['conteudos'] }),
  })
}

/* ============================== comentários */
export function useComentarios(alvo: { conteudoId?: string; demandaId?: string }) {
  const qc = useQueryClient()
  const key = ['comentarios', alvo]
  useEffect(() => {
    const col = alvo.conteudoId ? 'conteudo_id' : 'demanda_id'
    const val = alvo.conteudoId || alvo.demandaId
    if (!val) return
    const ch = supabase.channel(`com-${val}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'studio_comentarios', filter: `${col}=eq.${val}` },
        () => qc.invalidateQueries({ queryKey: key }))
      .subscribe()
    return () => { supabase.removeChannel(ch) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alvo.conteudoId, alvo.demandaId])
  return useQuery({
    queryKey: key,
    enabled: !!(alvo.conteudoId || alvo.demandaId),
    queryFn: async () => {
      let q = supabase.from('studio_comentarios').select('*').order('created_at')
      q = alvo.conteudoId ? q.eq('conteudo_id', alvo.conteudoId) : q.eq('demanda_id', alvo.demandaId!)
      return ok(await q) as Comentario[]
    },
  })
}

/* ============================== demandas */
export const useDemandas = (perfilId?: string) =>
  useQuery({
    queryKey: ['demandas', perfilId ?? 'todas'],
    queryFn: async () => {
      let q = supabase.from('studio_demandas').select('*').neq('status', 'cancelada').order('ordem_kanban').order('created_at', { ascending: false })
      if (perfilId) q = q.eq('perfil_id', perfilId)
      return ok(await q) as Demanda[]
    },
  })

export function useSalvarDemanda() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (d: Partial<Demanda> & { id?: string }) => {
      if (d.id) return ok(await supabase.from('studio_demandas').update(d).eq('id', d.id).select().single()) as Demanda
      const { data: u } = await supabase.auth.getUser()
      return ok(await supabase.from('studio_demandas').insert({ ...d, created_by: u.user?.id }).select().single()) as Demanda
    },
    onMutate: async (d) => {
      if (!d.id) return
      const snaps = qc.getQueriesData<Demanda[]>({ queryKey: ['demandas'] })
      snaps.forEach(([k, data]) => data && qc.setQueryData(k, data.map((x) => (x.id === d.id ? { ...x, ...d } : x))))
      return { snaps }
    },
    onError: (e: Error, _d, ctx) => { ctx?.snaps?.forEach(([k, v]) => qc.setQueryData(k, v)); toast.error(e.message) },
    onSettled: () => { qc.invalidateQueries({ queryKey: ['demandas'] }); qc.invalidateQueries({ queryKey: ['dashboard'] }) },
  })
}

/* ============================== publicações */
export const usePublicacoes = (perfilId?: string) =>
  useQuery({
    queryKey: ['publicacoes', perfilId ?? 'todas'],
    queryFn: async () => {
      let q = supabase.from('studio_publicacoes')
        .select('*, studio_conteudos!inner(id, titulo, formato, perfil_id, studio_conteudo_midias(url_publica, thumbnail_url, tipo, ordem)), studio_contas_sociais(username, rede, avatar_url)')
        .order('agendado_para', { ascending: false }).limit(300)
      if (perfilId) q = q.eq('studio_conteudos.perfil_id', perfilId)
      return ok(await q) as (Publicacao & {
        studio_conteudos: Pick<Conteudo, 'id' | 'titulo' | 'formato' | 'perfil_id'> & { studio_conteudo_midias: { url_publica: string; thumbnail_url: string | null; tipo: string; ordem: number }[] }
        studio_contas_sociais: { username: string; rede: string; avatar_url: string | null }
      })[]
    },
    refetchInterval: 30_000,
  })

/* ============================== aprovações */
export const useAprovacoes = () =>
  useQuery({
    queryKey: ['aprovacoes'],
    queryFn: async () => ok(await supabase.from('studio_aprovacoes').select('*, studio_aprovacao_itens(*)').order('created_at', { ascending: false })) as Aprovacao[],
  })

/* ============================== métricas */
export const useMetricasConta = (contaId?: string, dias = 30) =>
  useQuery({
    queryKey: ['metricas', contaId, dias],
    enabled: !!contaId,
    queryFn: async () => {
      const de = new Date(Date.now() - dias * 2 * 86400000).toISOString().slice(0, 10)
      return ok(await supabase.from('studio_metricas_conta_diario').select('*').eq('conta_id', contaId!).gte('data', de).order('data')) as MetricaDia[]
    },
  })

export const usePosts = (contaId?: string, dias = 30) =>
  useQuery({
    queryKey: ['posts', contaId, dias],
    enabled: !!contaId,
    queryFn: async () => {
      const de = new Date(Date.now() - dias * 86400000).toISOString()
      return ok(await supabase.from('studio_posts').select('*').eq('conta_id', contaId!).gte('publicado_em', de).order('publicado_em', { ascending: false })) as PostRede[]
    },
  })

export const usePostsGrade = (contaId?: string) =>
  useQuery({
    queryKey: ['posts-grade', contaId],
    enabled: !!contaId,
    queryFn: async () => ok(await supabase.from('studio_posts').select('*').eq('conta_id', contaId!).neq('tipo', 'STORY').order('publicado_em', { ascending: false }).limit(30)) as PostRede[],
  })

export const usePublico = (contaId?: string) =>
  useQuery({
    queryKey: ['publico', contaId],
    enabled: !!contaId,
    queryFn: async () => ok(await supabase.from('studio_publico').select('*').eq('conta_id', contaId!).order('coletado_em', { ascending: false }).limit(3)) as { dimensao: string; dados: Record<string, number> }[],
  })

/* ============================== notificações (realtime) */
export function useNotificacoes(userId?: string) {
  const qc = useQueryClient()
  useEffect(() => {
    if (!userId) return
    const ch = supabase.channel(`notif-${userId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'studio_notificacoes', filter: `user_id=eq.${userId}` },
        (p) => {
          const n = p.new as Notificacao
          toast(n.titulo, { description: n.corpo ?? undefined })
          qc.invalidateQueries({ queryKey: ['notificacoes'] })
        })
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [userId, qc])
  return useQuery({
    queryKey: ['notificacoes'],
    enabled: !!userId,
    queryFn: async () => ok(await supabase.from('studio_notificacoes').select('*').order('created_at', { ascending: false }).limit(40)) as Notificacao[],
  })
}

/* ============================== realtime de conteúdos e demandas */
export function useRealtimeBase() {
  const qc = useQueryClient()
  useEffect(() => {
    const ch = supabase.channel('studio-base')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'studio_conteudos' }, () => qc.invalidateQueries({ queryKey: ['conteudos'] }))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'studio_demandas' }, () => qc.invalidateQueries({ queryKey: ['demandas'] }))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'studio_publicacoes' }, () => qc.invalidateQueries({ queryKey: ['publicacoes'] }))
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [qc])
}

/* ============================== atividades */
export async function registrarAtividade(a: { perfil_id?: string | null; entidade: string; entidade_id: string; acao: string; detalhes?: Record<string, unknown> }) {
  const { data } = await supabase.auth.getUser()
  await supabase.from('studio_atividades').insert({ ...a, autor_id: data.user?.id })
}
