import { useMemo, useState } from 'react'
import {
  addDays, addMonths, addWeeks, endOfMonth, endOfWeek, format, isSameDay, isSameMonth, isToday, startOfMonth, startOfWeek, subMonths, subWeeks,
} from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { DndContext, PointerSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { useConteudos, useMoverConteudo, usePerfis } from '@/hooks/queries'
import { usePerfilAtivo } from '@/hooks/usePerfilAtivo'
import { useEditor } from '@/components/layout/AppLayout'
import { ETAPA, ETAPAS } from '@/lib/constants'
import { cn } from '@/lib/utils'
import type { Conteudo } from '@/lib/types'
import { Avatar, Button, Card, PageHeader, Segmented } from '@/components/ui'
import { iconeFormato } from '@/components/conteudo/ConteudoCard'

export default function Calendario() {
  const { perfilId } = usePerfilAtivo()
  const { abrir } = useEditor()
  const [ref, setRef] = useState(new Date())
  const [visao, setVisao] = useState<'mes' | 'semana'>('mes')
  const inicio = visao === 'mes' ? startOfWeek(startOfMonth(ref), { weekStartsOn: 0 }) : startOfWeek(ref, { weekStartsOn: 0 })
  const fim = visao === 'mes' ? endOfWeek(endOfMonth(ref), { weekStartsOn: 0 }) : endOfWeek(ref, { weekStartsOn: 0 })
  const { data } = useConteudos({ perfilId, de: inicio.toISOString(), ate: fim.toISOString() })
  const { data: perfis } = usePerfis()
  const mover = useMoverConteudo()
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))

  const dias = useMemo(() => {
    const out: Date[] = []
    for (let d = inicio; d <= fim; d = addDays(d, 1)) out.push(d)
    return out
  }, [inicio.getTime(), fim.getTime()])

  const porDia = useMemo(() => {
    const m = new Map<string, Conteudo[]>()
    ;(data ?? []).forEach((c) => {
      if (!c.data_publicacao) return
      const k = format(new Date(c.data_publicacao), 'yyyy-MM-dd')
      m.set(k, [...(m.get(k) ?? []), c].sort((a, b) => a.data_publicacao!.localeCompare(b.data_publicacao!)))
    })
    return m
  }, [data])

  function onDragEnd(e: DragEndEvent) {
    const c = data?.find((x) => x.id === e.active.id)
    if (!c || !e.over || !c.data_publicacao) return
    const [y, m, d] = (e.over.id as string).split('-').map(Number)
    const nova = new Date(c.data_publicacao)
    nova.setFullYear(y!, m! - 1, d!)
    if (isSameDay(nova, new Date(c.data_publicacao))) return
    if (c.etapa === 'publicado') return
    mover.mutate({ id: c.id, patch: { data_publicacao: nova.toISOString() } })
  }

  const novoNoDia = (d: Date) => {
    const dt = new Date(d); dt.setHours(12, 0, 0, 0)
    abrir(null, { perfil_id: perfilId, data_publicacao: dt.toISOString() })
  }
  const titulo = visao === 'mes'
    ? format(ref, "MMMM 'de' yyyy", { locale: ptBR })
    : `${format(inicio, 'dd MMM', { locale: ptBR })} – ${format(fim, "dd MMM yyyy", { locale: ptBR })}`

  return (
    <>
      <PageHeader eyebrow="Produção" title="Calendário editorial" subtitle="Arraste um post para outro dia para remarcar. O horário é mantido."
        actions={<Segmented value={visao} onChange={setVisao} options={[{ id: 'mes', nome: 'Mês' }, { id: 'semana', nome: 'Semana' }]} />} />

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-3">
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon" onClick={() => setRef(visao === 'mes' ? subMonths(ref, 1) : subWeeks(ref, 1))}><ChevronLeft className="h-4 w-4" /></Button>
            <Button variant="ghost" size="icon" onClick={() => setRef(visao === 'mes' ? addMonths(ref, 1) : addWeeks(ref, 1))}><ChevronRight className="h-4 w-4" /></Button>
          </div>
          <h2 className="text-lg font-semibold capitalize">{titulo}</h2>
          <Button variant="outline" size="sm" onClick={() => setRef(new Date())}>Hoje</Button>
          <div className="ml-auto hidden flex-wrap gap-3 xl:flex">
            {ETAPAS.filter((e) => ['ideia', 'edicao', 'aprovacao', 'aprovado', 'agendado', 'publicado'].includes(e.id)).map((e) => (
              <span key={e.id} className="flex items-center gap-1.5 text-[11px] text-ink-muted"><span className="h-2 w-2 rounded-full" style={{ background: e.cor }} />{e.nome}</span>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-7 border-b border-line text-center text-[11px] font-semibold uppercase tracking-wider text-ink-faint">
          {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map((d) => <div key={d} className="py-2.5">{d}</div>)}
        </div>
        <DndContext sensors={sensors} onDragEnd={onDragEnd}>
          <div className="grid grid-cols-7">
            {dias.map((d) => {
              const k = format(d, 'yyyy-MM-dd')
              const itens = porDia.get(k) ?? []
              return (
                <Dia key={k} id={k} data={d} fora={visao === 'mes' && !isSameMonth(d, ref)} alto={visao === 'semana'} onNovo={() => novoNoDia(d)}>
                  {itens.map((c) => {
                    const p = perfis?.find((x) => x.id === c.perfil_id)
                    return <Item key={c.id} c={c} perfilCor={p?.cor} perfilNome={p?.nome} perfilAvatar={p?.avatar_url} detalhado={visao === 'semana'} onClick={() => abrir(c.id)} />
                  })}
                </Dia>
              )
            })}
          </div>
        </DndContext>
      </Card>
    </>
  )
}

function Dia({ id, data, fora, alto, children, onNovo }: { id: string; data: Date; fora: boolean; alto: boolean; children: React.ReactNode; onNovo: () => void }) {
  const { setNodeRef, isOver } = useDroppable({ id })
  return (
    <div ref={setNodeRef} className={cn('group relative border-b border-r border-line p-1.5 transition [&:nth-child(7n)]:border-r-0',
      alto ? 'min-h-[520px]' : 'min-h-[128px]', fora && 'bg-black/20', isOver && 'bg-azul-brand/[0.06]')}>
      <div className="mb-1 flex items-center justify-between px-1">
        <span className={cn('flex h-6 min-w-6 items-center justify-center rounded-full text-xs font-semibold',
          isToday(data) ? 'bg-brand px-1.5 text-white' : fora ? 'text-ink-faint' : 'text-ink-muted')}>{format(data, 'd')}</span>
        <button onClick={onNovo} className="rounded p-0.5 text-ink-faint opacity-0 transition hover:bg-surface-3 hover:text-ink group-hover:opacity-100"><Plus className="h-3.5 w-3.5" /></button>
      </div>
      <div className="space-y-1">{children}</div>
    </div>
  )
}

function Item({ c, perfilCor, perfilNome, perfilAvatar, detalhado, onClick }: { c: Conteudo; perfilCor?: string; perfilNome?: string; perfilAvatar?: string | null; detalhado: boolean; onClick: () => void }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: c.id, disabled: c.etapa === 'publicado' })
  const I = iconeFormato[c.formato]
  const e = ETAPA[c.etapa]
  const thumb = c.studio_conteudo_midias?.[0]?.thumbnail_url ?? c.studio_conteudo_midias?.[0]?.url_publica
  const style = transform ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`, zIndex: 30 } : undefined
  return (
    <div ref={setNodeRef} style={style} {...attributes} {...listeners} onClick={onClick}
      className={cn('cursor-pointer overflow-hidden rounded-lg border border-line bg-surface-2 text-[11px] transition hover:border-line-strong',
        isDragging && 'shadow-glow')}>
      <div className="flex items-center gap-1.5 px-1.5 py-1" style={{ borderLeft: `3px solid ${e.cor}` }}>
        {thumb && detalhado ? null : <I className="h-3 w-3 shrink-0 text-ink-faint" />}
        <span className="font-semibold text-ink-muted">{format(new Date(c.data_publicacao!), 'HH:mm')}</span>
        <span className="truncate font-medium">{c.titulo}</span>
      </div>
      {detalhado && (
        <div className="px-1.5 pb-1.5">
          {thumb && <img src={thumb} alt="" className="mb-1 aspect-[4/5] w-full rounded object-cover" />}
          <div className="flex items-center gap-1">
            <Avatar src={perfilAvatar} nome={perfilNome} cor={perfilCor} size={14} />
            <span className="truncate text-ink-faint">{perfilNome}</span>
          </div>
        </div>
      )}
    </div>
  )
}
