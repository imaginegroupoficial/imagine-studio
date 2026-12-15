import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, CheckCircle2, Download, ExternalLink, RotateCcw, Send, XCircle } from 'lucide-react'
import { usePublicacoes } from '@/hooks/queries'
import { usePerfilAtivo } from '@/hooks/usePerfilAtivo'
import { useEditor } from '@/components/layout/AppLayout'
import { supabase } from '@/lib/supabase'
import { STATUS_PUBLICACAO } from '@/lib/constants'
import { fmtDiaHora } from '@/lib/utils'
import type { StatusPublicacao } from '@/lib/types'
import { Avatar, Badge, Button, Card, EmptyState, PageHeader, PageLoader, Segmented } from '@/components/ui'

type Filtro = 'fila' | 'manual' | 'erro' | 'publicado' | 'todas'

export default function Publicacoes() {
  const { perfilId } = usePerfilAtivo()
  const { abrir } = useEditor()
  const { data, isLoading } = usePublicacoes(perfilId)
  const qc = useQueryClient()
  const [filtro, setFiltro] = useState<Filtro>('fila')

  const contagem = useMemo(() => {
    const c: Record<string, number> = {}
    data?.forEach((p) => (c[p.status] = (c[p.status] ?? 0) + 1))
    return c
  }, [data])

  const lista = useMemo(() => {
    const m: Record<Filtro, StatusPublicacao[]> = {
      fila: ['agendado', 'processando'], manual: ['manual_pendente'], erro: ['erro'], publicado: ['publicado', 'manual_feito'],
      todas: ['agendado', 'processando', 'publicado', 'erro', 'cancelado', 'manual_pendente', 'manual_feito'],
    }
    const out = (data ?? []).filter((p) => m[filtro].includes(p.status))
    return filtro === 'fila' ? out.sort((a, b) => a.agendado_para.localeCompare(b.agendado_para)) : out
  }, [data, filtro])

  async function acao(id: string, patch: Record<string, unknown>, msg: string) {
    const { error } = await supabase.from('studio_publicacoes').update(patch).eq('id', id)
    if (error) return toast.error(error.message)
    toast.success(msg)
    qc.invalidateQueries({ queryKey: ['publicacoes'] })
  }

  return (
    <>
      <PageHeader eyebrow="Entrega" title="Publicações" subtitle="Fila de publicação automática no Instagram. Atualiza sozinha a cada 30 segundos." />
      <div className="mb-5 grid gap-3 sm:grid-cols-4">
        {[
          { l: 'Na fila', v: (contagem.agendado ?? 0) + (contagem.processando ?? 0), c: '#3B9FFE', i: Send },
          { l: 'Postar manualmente', v: contagem.manual_pendente ?? 0, c: '#FACC15', i: AlertTriangle },
          { l: 'Com erro', v: contagem.erro ?? 0, c: '#F87171', i: XCircle },
          { l: 'Publicados', v: (contagem.publicado ?? 0) + (contagem.manual_feito ?? 0), c: '#34D399', i: CheckCircle2 },
        ].map((s) => (
          <Card key={s.l} className="flex items-center gap-4 p-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl" style={{ background: `${s.c}1A` }}><s.i className="h-5 w-5" style={{ color: s.c }} /></div>
            <div><div className="font-display text-2xl font-semibold">{s.v}</div><div className="text-xs text-ink-muted">{s.l}</div></div>
          </Card>
        ))}
      </div>
      <Segmented value={filtro} onChange={setFiltro} className="mb-4" options={[
        { id: 'fila', nome: 'Fila' }, { id: 'manual', nome: 'Manuais' }, { id: 'erro', nome: 'Erros' }, { id: 'publicado', nome: 'Publicados' }, { id: 'todas', nome: 'Todas' },
      ]} />
      {isLoading ? <PageLoader /> : !lista.length ? (
        <Card><EmptyState icon={Send} title="Nada aqui" text="Os conteúdos agendados aparecem nesta fila." /></Card>
      ) : (
        <Card className="divide-y divide-line">
          {lista.map((p) => {
            const m = [...(p.studio_conteudos.studio_conteudo_midias ?? [])].sort((a, b) => a.ordem - b.ordem)[0]
            const st = STATUS_PUBLICACAO[p.status]
            return (
              <div key={p.id} className="flex flex-wrap items-center gap-4 px-5 py-3.5">
                <button onClick={() => abrir(p.conteudo_id)} className="h-14 w-11 shrink-0 overflow-hidden rounded-md bg-surface-3">
                  {m && <img src={m.thumbnail_url ?? m.url_publica} alt="" className="h-full w-full object-cover" />}
                </button>
                <div className="min-w-[200px] flex-1">
                  <button onClick={() => abrir(p.conteudo_id)} className="text-left text-sm font-semibold hover:underline">{p.studio_conteudos.titulo}</button>
                  <div className="mt-1 flex items-center gap-2 text-xs text-ink-muted">
                    <Avatar src={p.studio_contas_sociais?.avatar_url} nome={p.studio_contas_sociais?.username} size={16} />
                    @{p.studio_contas_sociais?.username} · {fmtDiaHora(p.publicado_em ?? p.agendado_para)}
                    {p.tentativas > 0 && p.status !== 'publicado' && <span>· {p.tentativas} tentativa(s)</span>}
                  </div>
                  {p.erro && <div className="mt-1.5 rounded-md bg-red-500/10 px-2 py-1 text-xs text-red-300">{p.erro}</div>}
                </div>
                <Badge cor={st.cor}>{st.nome}</Badge>
                <div className="flex gap-1.5">
                  {p.status === 'erro' && <Button size="sm" variant="secondary" onClick={() => acao(p.id, { status: 'agendado', agendado_para: new Date().toISOString(), erro: null, tentativas: 0 }, 'Reenviado para a fila')}><RotateCcw className="h-3.5 w-3.5" />Tentar de novo</Button>}
                  {p.status === 'agendado' && <Button size="sm" variant="secondary" onClick={() => acao(p.id, { agendado_para: new Date().toISOString() }, 'Publicando em instantes')}><Send className="h-3.5 w-3.5" />Publicar agora</Button>}
                  {p.status === 'manual_pendente' && (
                    <>
                      <Button size="sm" variant="secondary" onClick={() => abrir(p.conteudo_id)}><Download className="h-3.5 w-3.5" />Mídia e copy</Button>
                      <Button size="sm" onClick={() => acao(p.id, { status: 'manual_feito', publicado_em: new Date().toISOString() }, 'Marcado como publicado')}><CheckCircle2 className="h-3.5 w-3.5" />Já postei</Button>
                    </>
                  )}
                  {['agendado', 'erro', 'manual_pendente'].includes(p.status) && <Button size="sm" variant="ghost" onClick={() => acao(p.id, { status: 'cancelado' }, 'Cancelado')}>Cancelar</Button>}
                  {p.permalink && <Button size="sm" variant="ghost" onClick={() => window.open(p.permalink!, '_blank')}><ExternalLink className="h-3.5 w-3.5" />Ver</Button>}
                </div>
              </div>
            )
          })}
        </Card>
      )}
    </>
  )
}
