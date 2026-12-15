import { useMemo, useState } from 'react'
import { DndContext, DragOverlay, PointerSensor, useDraggable, useDroppable, useSensor, useSensors } from '@dnd-kit/core'
import { format, isPast, isToday } from 'date-fns'
import { CalendarClock, CheckSquare, ListChecks, Plus, Trash2, User } from 'lucide-react'
import { useDemandas, useMembros, usePerfis, useSalvarDemanda, registrarAtividade } from '@/hooks/queries'
import { usePerfilAtivo } from '@/hooks/usePerfilAtivo'
import { useAuth } from '@/hooks/useAuth'
import { supabase } from '@/lib/supabase'
import { PRIORIDADE, PRIORIDADES, STATUS_DEMANDA, TIPOS_DEMANDA } from '@/lib/constants'
import { cn, fmt } from '@/lib/utils'
import type { Demanda, StatusDemanda } from '@/lib/types'
import { Avatar, Badge, Button, Card, Dialog, EmptyState, Field, Input, PageHeader, PageLoader, Segmented, Select, Textarea } from '@/components/ui'
import { Comentarios } from '@/components/conteudo/ConteudoEditor'
import { useQueryClient } from '@tanstack/react-query'

export default function Demandas() {
  const { perfilId } = usePerfilAtivo()
  const { session } = useAuth()
  const { data, isLoading } = useDemandas(perfilId)
  const { data: perfis } = usePerfis()
  const { data: membros } = useMembros()
  const salvar = useSalvarDemanda()
  const [filtro, setFiltro] = useState<'todas' | 'minhas'>('todas')
  const [aberta, setAberta] = useState<Partial<Demanda> | null>(null)
  const [arrastando, setArrastando] = useState<Demanda | null>(null)
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))

  const lista = useMemo(() => (data ?? []).filter((d) => filtro === 'todas' || d.responsavel_id === session?.user.id), [data, filtro, session])

  return (
    <>
      <PageHeader eyebrow="Produção" title="Demandas" subtitle="Tarefas da equipe: design, edição, captação, relatórios."
        actions={<>
          <Segmented value={filtro} onChange={setFiltro} options={[{ id: 'todas', nome: 'Todas' }, { id: 'minhas', nome: 'Minhas' }]} />
          <Button onClick={() => setAberta({ perfil_id: perfilId ?? null, status: 'a_fazer', prioridade: 'media', tipo: 'geral', checklist: [], etiquetas: [] })}><Plus className="h-4 w-4" />Nova demanda</Button>
        </>} />

      {isLoading ? <PageLoader /> : !data?.length ? (
        <Card><EmptyState icon={ListChecks} title="Sem demandas" text="Crie tarefas para a equipe com prazo, responsável e checklist."
          action={<Button onClick={() => setAberta({ perfil_id: perfilId ?? null, status: 'a_fazer', prioridade: 'media', tipo: 'geral', checklist: [], etiquetas: [] })}><Plus className="h-4 w-4" />Nova demanda</Button>} /></Card>
      ) : (
        <DndContext sensors={sensors}
          onDragStart={(e) => setArrastando(lista.find((d) => d.id === e.active.id) ?? null)}
          onDragEnd={(e) => {
            setArrastando(null)
            const d = lista.find((x) => x.id === e.active.id)
            const st = e.over?.id as StatusDemanda | undefined
            if (d && st && st !== d.status) salvar.mutate({ id: d.id, status: st, concluida_em: st === 'concluida' ? new Date().toISOString() : null, ordem_kanban: Date.now() })
          }}>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {STATUS_DEMANDA.map((s) => (
              <ColunaDemanda key={s.id} id={s.id} nome={s.nome} cor={s.cor} total={lista.filter((d) => d.status === s.id).length}>
                {lista.filter((d) => d.status === s.id).map((d) => (
                  <Arrastavel key={d.id} id={d.id}>
                    <CardDemanda d={d} perfil={perfis?.find((p) => p.id === d.perfil_id)} resp={membros?.find((m) => m.user_id === d.responsavel_id)} onClick={() => setAberta(d)} />
                  </Arrastavel>
                ))}
              </ColunaDemanda>
            ))}
          </div>
          <DragOverlay>{arrastando && <CardDemanda d={arrastando} perfil={perfis?.find((p) => p.id === arrastando.perfil_id)} resp={membros?.find((m) => m.user_id === arrastando.responsavel_id)} />}</DragOverlay>
        </DndContext>
      )}
      {aberta && <DemandaDialog demanda={aberta} onClose={() => setAberta(null)} />}
    </>
  )
}

function ColunaDemanda({ id, nome, cor, total, children }: { id: string; nome: string; cor: string; total: number; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id })
  return (
    <div ref={setNodeRef} className={cn('min-h-[60vh] rounded-2xl border bg-surface/50 p-2.5 transition', isOver ? 'border-azul-brand/50' : 'border-line')}>
      <div className="mb-2 flex items-center gap-2 px-1.5 pt-1">
        <span className="h-2.5 w-2.5 rounded-full" style={{ background: cor }} />
        <span className="text-sm font-semibold">{nome}</span>
        <span className="rounded-full bg-surface-3 px-2 text-[11px] font-semibold text-ink-muted">{total}</span>
      </div>
      <div className="space-y-2.5">{children}</div>
    </div>
  )
}
function Arrastavel({ id, children }: { id: string; children: React.ReactNode }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id })
  return <div ref={setNodeRef} {...attributes} {...listeners} className={cn(isDragging && 'opacity-30')}>{children}</div>
}

function CardDemanda({ d, perfil, resp, onClick }: { d: Demanda; perfil?: { nome: string; cor: string; avatar_url: string | null }; resp?: { nome: string; avatar_url: string | null }; onClick?: () => void }) {
  const prazo = d.prazo ? new Date(d.prazo) : null
  const atrasada = prazo && isPast(prazo) && !isToday(prazo) && d.status !== 'concluida'
  const feitos = d.checklist.filter((c) => c.feito).length
  return (
    <div onClick={onClick} className="cursor-pointer rounded-xl border border-line bg-surface-2 p-3 transition hover:border-line-strong hover:bg-surface-3">
      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        <Badge cor={PRIORIDADE[d.prioridade].cor}>{PRIORIDADE[d.prioridade].nome}</Badge>
        <span className="rounded-md bg-surface px-1.5 py-0.5 text-[10px] font-semibold text-ink-muted">{TIPOS_DEMANDA.find((t) => t.id === d.tipo)?.nome}</span>
      </div>
      <div className={cn('text-[13px] font-semibold leading-snug', d.status === 'concluida' && 'text-ink-muted line-through')}>{d.titulo}</div>
      {perfil && <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-ink-muted"><Avatar nome={perfil.nome} src={perfil.avatar_url} cor={perfil.cor} size={14} />{perfil.nome}</div>}
      <div className="mt-2.5 flex items-center gap-3 text-[11px] text-ink-muted">
        {prazo && <span className={cn('flex items-center gap-1', atrasada && 'font-semibold text-red-400')}><CalendarClock className="h-3 w-3" />{fmt(prazo, 'dd/MM HH:mm')}</span>}
        {d.checklist.length > 0 && <span className="flex items-center gap-1"><CheckSquare className="h-3 w-3" />{feitos}/{d.checklist.length}</span>}
        <span className="flex-1" />
        {resp ? <Avatar nome={resp.nome} src={resp.avatar_url} size={20} /> : <User className="h-3.5 w-3.5 text-ink-faint" />}
      </div>
    </div>
  )
}

function DemandaDialog({ demanda, onClose }: { demanda: Partial<Demanda>; onClose: () => void }) {
  const salvar = useSalvarDemanda()
  const qc = useQueryClient()
  const { data: perfis } = usePerfis()
  const { data: membros } = useMembros()
  const [d, setD] = useState<Partial<Demanda>>(demanda)
  const [item, setItem] = useState('')
  const set = <K extends keyof Demanda>(k: K, v: Demanda[K]) => setD((x) => ({ ...x, [k]: v }))

  async function gravar() {
    if (!d.titulo?.trim()) return
    const r = await salvar.mutateAsync({
      ...d, concluida_em: d.status === 'concluida' ? d.concluida_em ?? new Date().toISOString() : null,
    })
    if (!demanda.id) {
      await registrarAtividade({ perfil_id: r.perfil_id, entidade: 'demanda', entidade_id: r.id, acao: 'criou' })
      if (r.responsavel_id) await supabase.from('studio_notificacoes').insert({ user_id: r.responsavel_id, titulo: 'Nova demanda para você', corpo: r.titulo, link: '/demandas' })
    }
    onClose()
  }

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()} size="lg" title={demanda.id ? 'Demanda' : 'Nova demanda'}
      footer={<>
        {demanda.id && <Button variant="danger" className="mr-auto" onClick={async () => { await supabase.from('studio_demandas').update({ status: 'cancelada' }).eq('id', demanda.id!); qc.invalidateQueries({ queryKey: ['demandas'] }); onClose() }}><Trash2 className="h-4 w-4" />Excluir</Button>}
        <Button variant="ghost" onClick={onClose}>Cancelar</Button>
        <Button onClick={gravar} loading={salvar.isPending}>Salvar</Button>
      </>}>
      <div className="space-y-4">
        <Input autoFocus value={d.titulo ?? ''} onChange={(e) => set('titulo', e.target.value)} placeholder="Título da demanda" className="h-12 text-base font-semibold" />
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Perfil">
            <Select value={d.perfil_id ?? ''} onChange={(e) => set('perfil_id', e.target.value || null)}>
              <option value="">Interno</option>
              {perfis?.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
            </Select>
          </Field>
          <Field label="Tipo">
            <Select value={d.tipo} onChange={(e) => set('tipo', e.target.value)}>{TIPOS_DEMANDA.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}</Select>
          </Field>
          <Field label="Prioridade">
            <Select value={d.prioridade} onChange={(e) => set('prioridade', e.target.value as Demanda['prioridade'])}>{PRIORIDADES.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</Select>
          </Field>
          <Field label="Responsável">
            <Select value={d.responsavel_id ?? ''} onChange={(e) => set('responsavel_id', e.target.value || null)}>
              <option value="">Ninguém</option>
              {membros?.filter((m) => m.ativo).map((m) => <option key={m.user_id} value={m.user_id}>{m.nome}</option>)}
            </Select>
          </Field>
          <Field label="Prazo">
            <Input type="datetime-local" value={d.prazo ? format(new Date(d.prazo), "yyyy-MM-dd'T'HH:mm") : ''} onChange={(e) => set('prazo', e.target.value ? new Date(e.target.value).toISOString() : null)} />
          </Field>
          <Field label="Status">
            <Select value={d.status} onChange={(e) => set('status', e.target.value as StatusDemanda)}>{STATUS_DEMANDA.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}</Select>
          </Field>
        </div>
        <Field label="Descrição / briefing"><Textarea rows={5} value={d.descricao ?? ''} onChange={(e) => set('descricao', e.target.value)} /></Field>
        <div>
          <span className="label">Checklist</span>
          <div className="space-y-1.5">
            {(d.checklist ?? []).map((c, i) => (
              <div key={i} className="group flex items-center gap-2.5 rounded-lg bg-surface-2 px-3 py-2">
                <input type="checkbox" checked={c.feito} className="accent-[#3B9FFE]" onChange={(e) => set('checklist', d.checklist!.map((x, j) => (j === i ? { ...x, feito: e.target.checked } : x)))} />
                <span className={cn('flex-1 text-sm', c.feito && 'text-ink-muted line-through')}>{c.texto}</span>
                <button onClick={() => set('checklist', d.checklist!.filter((_, j) => j !== i))} className="opacity-0 group-hover:opacity-100"><Trash2 className="h-3.5 w-3.5 text-ink-faint" /></button>
              </div>
            ))}
            <form onSubmit={(e) => { e.preventDefault(); if (item.trim()) { set('checklist', [...(d.checklist ?? []), { texto: item.trim(), feito: false }]); setItem('') } }}>
              <Input value={item} onChange={(e) => setItem(e.target.value)} placeholder="Adicionar item e Enter" className="h-9" />
            </form>
          </div>
        </div>
        {demanda.id && (
          <div className="border-t border-line pt-4">
            <span className="label">Comentários</span>
            <Comentarios demandaId={demanda.id} />
          </div>
        )}
      </div>
    </Dialog>
  )
}
