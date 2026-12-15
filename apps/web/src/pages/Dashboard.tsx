import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { addDays, format, isSameDay, isPast, startOfDay } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, ArrowRight, CalendarDays, CheckCheck, Clock, Eye, ListChecks, Send, Sparkles, Users } from 'lucide-react'
import { useAprovacoes, useConteudos, useContas, useDemandas, useMembros, usePerfis, usePublicacoes } from '@/hooks/queries'
import { usePerfilAtivo } from '@/hooks/usePerfilAtivo'
import { useAuth } from '@/hooks/useAuth'
import { useEditor } from '@/components/layout/AppLayout'
import { supabase } from '@/lib/supabase'
import { ETAPAS, ETAPA, PRIORIDADE } from '@/lib/constants'
import { cn, compacto, fmt, fmtRelativo } from '@/lib/utils'
import { Avatar, Badge, Button, Card, CardHeader, Stat } from '@/components/ui'
import { iconeFormato } from '@/components/conteudo/ConteudoCard'

export default function Dashboard() {
  const { membro, session } = useAuth()
  const { perfilId, perfil } = usePerfilAtivo()
  const { abrir } = useEditor()
  const navigate = useNavigate()
  const { data: conteudos } = useConteudos({ perfilId })
  const { data: demandas } = useDemandas(perfilId)
  const { data: pubs } = usePublicacoes(perfilId)
  const { data: aprovacoes } = useAprovacoes()
  const { data: perfis } = usePerfis()
  const { data: contas } = useContas(perfilId)
  const { data: membros } = useMembros()

  const { data: atividades } = useQuery({
    queryKey: ['dashboard', 'atividades', perfilId],
    queryFn: async () => {
      let q = supabase.from('studio_atividades').select('*').order('created_at', { ascending: false }).limit(12)
      if (perfilId) q = q.eq('perfil_id', perfilId)
      return (await q).data ?? []
    },
  })

  const hoje = startOfDay(new Date())
  const semana = Array.from({ length: 7 }, (_, i) => addDays(hoje, i))
  const proximos = useMemo(() => (conteudos ?? []).filter((c) => c.data_publicacao && new Date(c.data_publicacao) >= hoje && new Date(c.data_publicacao) < addDays(hoje, 7) && c.etapa !== 'arquivado'), [conteudos])
  const atrasados = (conteudos ?? []).filter((c) => c.data_publicacao && isPast(new Date(c.data_publicacao)) && !['publicado', 'agendado', 'arquivado'].includes(c.etapa))
  const minhas = (demandas ?? []).filter((d) => d.responsavel_id === session?.user.id && d.status !== 'concluida').sort((a, b) => (a.prazo ?? 'z').localeCompare(b.prazo ?? 'z'))
  const errosPub = (pubs ?? []).filter((p) => p.status === 'erro' || p.status === 'manual_pendente')
  const pendAprov = (aprovacoes ?? []).filter((a) => (!perfilId || a.perfil_id === perfilId)).flatMap((a) => a.studio_aprovacao_itens ?? []).filter((i) => i.status === 'pendente').length
  const seguidores = (contas ?? []).reduce((s, c) => s + (c.seguidores ?? 0), 0)
  const porEtapa = ETAPAS.map((e) => ({ ...e, n: (conteudos ?? []).filter((c) => c.etapa === e.id).length }))
  const totalFluxo = porEtapa.reduce((s, e) => s + e.n, 0) || 1

  const hora = new Date().getHours()
  const saud = hora < 12 ? 'Bom dia' : hora < 18 ? 'Boa tarde' : 'Boa noite'

  return (
    <>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="mb-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-brand">{format(new Date(), "EEEE, dd 'de' MMMM", { locale: ptBR })}</div>
          <h1 className="text-3xl font-semibold">{saud}, {membro?.nome.split(' ')[0]} <span className="inline-block animate-fade-up">✦</span></h1>
          <p className="mt-1 text-sm text-ink-muted">{perfil ? `Visão de ${perfil.nome}` : `${perfis?.length ?? 0} perfis em gestão`} · {proximos.length} posts nos próximos 7 dias</p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => navigate('/cronograma')}><Sparkles className="h-4 w-4" />Gerar cronograma</Button>
          <Button onClick={() => navigate('/calendario')}><CalendarDays className="h-4 w-4" />Calendário</Button>
        </div>
      </div>

      {(atrasados.length > 0 || errosPub.length > 0) && (
        <div className="mb-6 grid gap-3 md:grid-cols-2">
          {atrasados.length > 0 && (
            <button onClick={() => navigate('/conteudos')} className="flex items-center gap-3 rounded-xl border border-red-500/30 bg-red-500/[0.07] px-4 py-3 text-left text-sm">
              <AlertTriangle className="h-5 w-5 shrink-0 text-red-400" /><span className="flex-1"><b>{atrasados.length} conteúdo(s)</b> com data vencida e ainda não agendados</span><ArrowRight className="h-4 w-4 text-ink-muted" />
            </button>
          )}
          {errosPub.length > 0 && (
            <button onClick={() => navigate('/publicacoes')} className="flex items-center gap-3 rounded-xl border border-yellow-500/30 bg-yellow-500/[0.07] px-4 py-3 text-left text-sm">
              <Send className="h-5 w-5 shrink-0 text-yellow-300" /><span className="flex-1"><b>{errosPub.length} publicação(ões)</b> precisam de atenção (erro ou postagem manual)</span><ArrowRight className="h-4 w-4 text-ink-muted" />
            </button>
          )}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Seguidores" value={compacto(seguidores)} icon={Users} hint={perfil ? 'Instagram' : 'soma dos perfis'} />
        <Stat label="Próximos 7 dias" value={proximos.length} icon={CalendarDays} hint={`${proximos.filter((c) => c.etapa === 'agendado').length} já agendados`} />
        <Stat label="Aguardando cliente" value={pendAprov} icon={CheckCheck} hint="itens em aprovação" />
        <Stat label="Minhas demandas" value={minhas.length} icon={ListChecks} hint={`${minhas.filter((d) => d.prazo && isPast(new Date(d.prazo))).length} atrasadas`} />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Card>
          <CardHeader title="Semana" subtitle="O que vai ao ar nos próximos 7 dias" action={<Button variant="ghost" size="sm" onClick={() => navigate('/calendario')}>Abrir calendário<ArrowRight className="h-3.5 w-3.5" /></Button>} />
          <div className="grid grid-cols-7 gap-px bg-line">
            {semana.map((d) => {
              const itens = proximos.filter((c) => isSameDay(new Date(c.data_publicacao!), d))
              return (
                <div key={d.toISOString()} className="min-h-[220px] bg-surface p-2">
                  <div className={cn('mb-2 text-center', isSameDay(d, hoje) && 'text-azul-brand')}>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-ink-faint">{format(d, 'EEE', { locale: ptBR })}</div>
                    <div className="font-display text-lg font-semibold">{format(d, 'dd')}</div>
                  </div>
                  <div className="space-y-1.5">
                    {itens.map((c) => {
                      const t = c.studio_conteudo_midias?.[0]
                      const p = perfis?.find((x) => x.id === c.perfil_id)
                      return (
                        <button key={c.id} onClick={() => abrir(c.id)} className="block w-full overflow-hidden rounded-lg border border-line bg-surface-2 text-left transition hover:border-line-strong">
                          <div className="relative aspect-[4/5] bg-surface-3">
                            {t && <img src={t.thumbnail_url ?? t.url_publica} className="h-full w-full object-cover" alt="" />}
                            <span className="absolute left-1 top-1 h-2 w-2 rounded-full ring-2 ring-black/40" style={{ background: ETAPA[c.etapa].cor }} />
                            {!perfilId && p && <span className="absolute bottom-1 right-1"><Avatar src={p.avatar_url} nome={p.nome} cor={p.cor} size={16} /></span>}
                          </div>
                          <div className="px-1.5 py-1 text-[10px]">
                            <div className="font-semibold text-ink-muted">{format(new Date(c.data_publicacao!), 'HH:mm')}</div>
                            <div className="line-clamp-2 leading-tight">{c.titulo}</div>
                          </div>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )
            })}
          </div>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Fluxo de produção" />
            <div className="p-5">
              <div className="mb-4 flex h-2.5 overflow-hidden rounded-full bg-surface-3">
                {porEtapa.filter((e) => e.n).map((e) => <div key={e.id} style={{ width: `${(e.n / totalFluxo) * 100}%`, background: e.cor }} title={`${e.nome}: ${e.n}`} />)}
              </div>
              <div className="grid grid-cols-3 gap-2">
                {porEtapa.map((e) => (
                  <button key={e.id} onClick={() => navigate('/conteudos')} className="rounded-lg bg-surface-2 px-2.5 py-2 text-left hover:bg-surface-3">
                    <div className="font-display text-lg font-semibold">{e.n}</div>
                    <div className="flex items-center gap-1.5 text-[11px] text-ink-muted"><span className="h-1.5 w-1.5 rounded-full" style={{ background: e.cor }} />{e.nome}</div>
                  </button>
                ))}
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader title="Minhas demandas" action={<Button variant="ghost" size="sm" onClick={() => navigate('/demandas')}>Ver todas</Button>} />
            <div className="divide-y divide-line">
              {!minhas.length && <p className="px-5 py-8 text-center text-sm text-ink-muted">Tudo em dia por aqui. 🙌</p>}
              {minhas.slice(0, 5).map((d) => (
                <div key={d.id} className="flex items-center gap-3 px-5 py-3">
                  <span className="h-2 w-2 rounded-full" style={{ background: PRIORIDADE[d.prioridade].cor }} />
                  <span className="flex-1 truncate text-sm">{d.titulo}</span>
                  {d.prazo && <span className={cn('flex items-center gap-1 text-xs', isPast(new Date(d.prazo)) ? 'text-red-400' : 'text-ink-muted')}><Clock className="h-3 w-3" />{fmt(d.prazo, 'dd/MM')}</span>}
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>

      <Card className="mt-6">
        <CardHeader title="Atividade recente" />
        <div className="divide-y divide-line">
          {!atividades?.length && <p className="px-5 py-8 text-center text-sm text-ink-muted">Sem atividade ainda.</p>}
          {atividades?.map((a) => {
            const autor = membros?.find((m) => m.user_id === a.autor_id)
            const c = conteudos?.find((x) => x.id === a.entidade_id)
            const I = c ? iconeFormato[c.formato] : Eye
            const textos: Record<string, string> = {
              criou: 'criou', agendou: 'agendou', publicar_agora: 'mandou publicar agora', cancelou_agendamento: 'cancelou o agendamento de',
              enviou_aprovacao: 'enviou para aprovação', aprovou: 'aprovou', pediu_ajustes: 'pediu ajustes em', publicou: 'publicou', erro: 'teve erro ao publicar',
            }
            return (
              <button key={a.id} onClick={() => c && abrir(c.id)} className="flex w-full items-center gap-3 px-5 py-3 text-left text-sm hover:bg-surface-2">
                <Avatar src={autor?.avatar_url} nome={autor?.nome ?? a.autor_externo ?? 'Studio'} size={28} cor={a.autor_externo ? '#FACC15' : undefined} />
                <span className="min-w-0 flex-1 truncate">
                  <b>{autor?.nome ?? a.autor_externo ?? 'Studio'}</b> <span className="text-ink-muted">{textos[a.acao] ?? a.acao}</span> {c && <><I className="mx-1 inline h-3.5 w-3.5 text-ink-faint" /><b>{c.titulo}</b></>}
                </span>
                {a.acao === 'pediu_ajustes' && <Badge cor="#F87171">ajustes</Badge>}
                {a.acao === 'aprovou' && <Badge cor="#34D399">aprovado</Badge>}
                <span className="whitespace-nowrap text-xs text-ink-faint">{fmtRelativo(a.created_at)}</span>
              </button>
            )
          })}
        </div>
      </Card>
    </>
  )
}
