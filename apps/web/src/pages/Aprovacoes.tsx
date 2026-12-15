import { useMemo, useState } from 'react'
import { addDays, isPast } from 'date-fns'
import { toast } from 'sonner'
import { useQueryClient } from '@tanstack/react-query'
import { CheckCheck, Copy, ExternalLink, MessageCircle, Plus, Send } from 'lucide-react'
import { useAprovacoes, useConteudos, usePerfis, registrarAtividade } from '@/hooks/queries'
import { usePerfilAtivo } from '@/hooks/usePerfilAtivo'
import { useEditor } from '@/components/layout/AppLayout'
import { useAuth } from '@/hooks/useAuth'
import { supabase } from '@/lib/supabase'
import { ETAPA } from '@/lib/constants'
import { cn, fmt, fmtDiaHora, fmtRelativo } from '@/lib/utils'
import type { Aprovacao } from '@/lib/types'
import { Avatar, Badge, Button, Card, Dialog, EmptyState, Field, Input, PageHeader, PageLoader, ProgressBar, Select, Textarea } from '@/components/ui'
import { iconeFormato } from '@/components/conteudo/ConteudoCard'

const linkDe = (token: string) => `${location.origin}/aprovar/${token}`

export default function Aprovacoes() {
  const { data, isLoading } = useAprovacoes()
  const { data: perfis } = usePerfis()
  const { data: conteudos } = useConteudos()
  const { perfilId } = usePerfilAtivo()
  const { abrir } = useEditor()
  const [criando, setCriando] = useState(false)
  const lista = (data ?? []).filter((a) => !perfilId || a.perfil_id === perfilId)

  return (
    <>
      <PageHeader eyebrow="Entrega" title="Aprovações" subtitle="Envie um link para o cliente aprovar ou pedir ajustes, sem precisar de login."
        actions={<Button onClick={() => setCriando(true)}><Plus className="h-4 w-4" />Novo link de aprovação</Button>} />
      {isLoading ? <PageLoader /> : !lista.length ? (
        <Card><EmptyState icon={CheckCheck} title="Nenhum link de aprovação" text="Selecione os conteúdos prontos de um perfil e gere um link para enviar ao cliente pelo WhatsApp."
          action={<Button onClick={() => setCriando(true)}><Plus className="h-4 w-4" />Criar link</Button>} /></Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {lista.map((a) => {
            const p = perfis?.find((x) => x.id === a.perfil_id)
            const itens = a.studio_aprovacao_itens ?? []
            const resp = itens.filter((i) => i.status !== 'pendente').length
            const expirado = isPast(new Date(a.expira_em))
            return (
              <Card key={a.id} className="p-5">
                <div className="flex items-start gap-3">
                  {p && <Avatar src={p.avatar_url} nome={p.nome} cor={p.cor} size={40} />}
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold">{a.titulo || 'Aprovação'}</div>
                    <div className="text-xs text-ink-muted">{p?.nome} · criado {fmtRelativo(a.created_at)}</div>
                  </div>
                  {expirado ? <Badge cor="#5A6078">Expirado</Badge> : resp === itens.length ? <Badge cor="#34D399">Respondido</Badge> : <Badge cor="#FACC15">Aguardando</Badge>}
                </div>
                <div className="mt-4 flex items-center gap-3 text-xs text-ink-muted">
                  <ProgressBar value={itens.length ? (resp / itens.length) * 100 : 0} />
                  <span className="whitespace-nowrap">{resp}/{itens.length}</span>
                </div>
                <div className="mt-4 space-y-1.5">
                  {itens.map((i) => {
                    const c = conteudos?.find((x) => x.id === i.conteudo_id)
                    if (!c) return null
                    const I = iconeFormato[c.formato]
                    return (
                      <button key={i.id} onClick={() => abrir(c.id)} className="flex w-full items-center gap-2.5 rounded-lg bg-surface-2 px-3 py-2 text-left text-sm hover:bg-surface-3">
                        <I className="h-3.5 w-3.5 text-ink-faint" />
                        <span className="flex-1 truncate">{c.titulo}</span>
                        {i.comentario && <MessageCircle className="h-3.5 w-3.5 text-yellow-300" />}
                        <Badge cor={i.status === 'aprovado' ? '#34D399' : i.status === 'ajustes' ? '#F87171' : '#8B91A8'}>
                          {i.status === 'aprovado' ? 'Aprovado' : i.status === 'ajustes' ? 'Ajustes' : 'Pendente'}
                        </Badge>
                      </button>
                    )
                  })}
                </div>
                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4">
                  <Button size="sm" variant="secondary" onClick={() => { navigator.clipboard.writeText(linkDe(a.token)); toast.success('Link copiado') }}><Copy className="h-3.5 w-3.5" />Copiar link</Button>
                  <Button size="sm" variant="secondary" onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(`${a.mensagem || 'Oi! Seguem os conteúdos para aprovação:'}\n${linkDe(a.token)}`)}`, '_blank')}><Send className="h-3.5 w-3.5" />WhatsApp</Button>
                  <Button size="sm" variant="ghost" onClick={() => window.open(linkDe(a.token), '_blank')}><ExternalLink className="h-3.5 w-3.5" />Abrir</Button>
                  <span className="ml-auto text-[11px] text-ink-faint">expira {fmt(a.expira_em, 'dd/MM')}</span>
                </div>
              </Card>
            )
          })}
        </div>
      )}
      {criando && <NovaAprovacao onClose={() => setCriando(false)} />}
    </>
  )
}

function NovaAprovacao({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient()
  const { session } = useAuth()
  const { perfilId: ativo } = usePerfilAtivo()
  const { data: perfis } = usePerfis()
  const [perfilId, setPerfilId] = useState(ativo ?? '')
  const { data: conteudos } = useConteudos({ perfilId: perfilId || undefined })
  const elegiveis = useMemo(() => (conteudos ?? []).filter((c) => ['edicao', 'aprovacao', 'ajustes', 'aprovado'].includes(c.etapa) && (c.studio_conteudo_midias?.length ?? 0) > 0), [conteudos])
  const [sel, setSel] = useState<string[]>([])
  const [titulo, setTitulo] = useState('')
  const [mensagem, setMensagem] = useState('Oi! Seguem os conteúdos para sua aprovação. É só abrir o link, ver cada post e aprovar ou pedir ajuste. 💙')
  const [dias, setDias] = useState(7)
  const [salvando, setSalvando] = useState(false)
  const [link, setLink] = useState<string | null>(null)

  async function criar() {
    if (!perfilId || !sel.length) return
    setSalvando(true)
    try {
      const { data: a, error } = await supabase.from('studio_aprovacoes').insert({
        perfil_id: perfilId, titulo: titulo || `Conteúdos de ${fmt(new Date(), "dd 'de' MMM")}`, mensagem,
        expira_em: addDays(new Date(), dias).toISOString(), criado_por: session?.user.id,
      }).select().single()
      if (error) throw error
      for (const id of sel) {
        const c = conteudos!.find((x) => x.id === id)!
        const { count } = await supabase.from('studio_conteudo_versoes').select('*', { count: 'exact', head: true }).eq('conteudo_id', id)
        const numero = (count ?? 0) + 1
        await supabase.from('studio_conteudo_versoes').insert({
          conteudo_id: id, numero, autor_id: session?.user.id,
          snapshot: { copy: c.copy, hashtags: c.hashtags, midias: c.studio_conteudo_midias?.map((m) => m.url_publica) },
        })
        await supabase.from('studio_aprovacao_itens').insert({ aprovacao_id: a.id, conteudo_id: id, versao_numero: numero })
        await supabase.from('studio_conteudos').update({ etapa: 'aprovacao' }).eq('id', id)
        await registrarAtividade({ perfil_id: perfilId, entidade: 'conteudo', entidade_id: id, acao: 'enviou_aprovacao' })
      }
      qc.invalidateQueries({ queryKey: ['aprovacoes'] }); qc.invalidateQueries({ queryKey: ['conteudos'] })
      setLink(linkDe(a.token))
    } catch (e) { toast.error((e as Error).message) } finally { setSalvando(false) }
  }

  if (link) {
    return (
      <Dialog open onOpenChange={(v) => !v && onClose()} title="Link criado 🎉" description="Envie para o cliente. As respostas aparecem aqui e notificam a equipe do perfil.">
        <div className="flex gap-2">
          <Input readOnly value={link} onFocus={(e) => e.target.select()} />
          <Button variant="secondary" onClick={() => { navigator.clipboard.writeText(link); toast.success('Copiado') }}><Copy className="h-4 w-4" /></Button>
        </div>
        <Button className="mt-4 w-full" onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(`${mensagem}\n${link}`)}`, '_blank')}><Send className="h-4 w-4" />Enviar pelo WhatsApp</Button>
      </Dialog>
    )
  }

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()} size="lg" title="Novo link de aprovação"
      footer={<><Button variant="ghost" onClick={onClose}>Cancelar</Button><Button onClick={criar} loading={salvando} disabled={!sel.length}>Gerar link ({sel.length})</Button></>}>
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Perfil">
            <Select value={perfilId} onChange={(e) => { setPerfilId(e.target.value); setSel([]) }}>
              <option value="">Selecione…</option>
              {perfis?.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
            </Select>
          </Field>
          <Field label="Validade"><Select value={dias} onChange={(e) => setDias(Number(e.target.value))}>{[3, 7, 14, 30].map((d) => <option key={d} value={d}>{d} dias</option>)}</Select></Field>
        </div>
        <Field label="Título"><Input value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Ex.: Conteúdos da semana 12 a 18/01" /></Field>
        <Field label="Mensagem para o cliente"><Textarea rows={3} value={mensagem} onChange={(e) => setMensagem(e.target.value)} /></Field>
        <div>
          <span className="label">Conteúdos ({elegiveis.length} com mídia em edição, ajustes ou aprovação)</span>
          <div className="max-h-72 space-y-1.5 overflow-y-auto">
            {perfilId && !elegiveis.length && <p className="py-6 text-center text-sm text-ink-muted">Nenhum conteúdo com mídia pronto para aprovação.</p>}
            {elegiveis.map((c) => {
              const t = c.studio_conteudo_midias?.[0]
              return (
                <label key={c.id} className={cn('flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 transition', sel.includes(c.id) ? 'border-azul-brand/50 bg-azul-brand/5' : 'border-line bg-surface-2')}>
                  <input type="checkbox" className="accent-[#3B9FFE]" checked={sel.includes(c.id)} onChange={(e) => setSel(e.target.checked ? [...sel, c.id] : sel.filter((x) => x !== c.id))} />
                  <div className="h-12 w-9 shrink-0 overflow-hidden rounded bg-surface-3">{t && <img src={t.thumbnail_url ?? t.url_publica} className="h-full w-full object-cover" alt="" />}</div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold">{c.titulo}</div>
                    <div className="text-xs text-ink-muted">{fmtDiaHora(c.data_publicacao)}</div>
                  </div>
                  <Badge cor={ETAPA[c.etapa].cor}>{ETAPA[c.etapa].nome}</Badge>
                </label>
              )
            })}
          </div>
        </div>
      </div>
    </Dialog>
  )
}

export type { Aprovacao }
