import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  DndContext, DragOverlay, PointerSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent,
} from '@dnd-kit/core'
import { Kanban, LayoutList, Plus, Search } from 'lucide-react'
import { useConteudos, useLinhas, useMembros, useMoverConteudo, usePerfis } from '@/hooks/queries'
import { usePerfilAtivo } from '@/hooks/usePerfilAtivo'
import { useEditor } from '@/components/layout/AppLayout'
import { ETAPAS, ETAPA, FORMATOS } from '@/lib/constants'
import { cn, fmtDiaHora } from '@/lib/utils'
import type { Conteudo, Etapa } from '@/lib/types'
import { Avatar, Badge, Button, Card, EmptyState, Input, PageHeader, PageLoader, Segmented, Select } from '@/components/ui'
import { ConteudoCard, iconeFormato } from '@/components/conteudo/ConteudoCard'

export default function Conteudos() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { abrir } = useEditor()
  const { perfilId } = usePerfilAtivo()
  const { data, isLoading } = useConteudos({ perfilId })
  const { data: perfis } = usePerfis()
  const { data: linhas } = useLinhas()
  const { data: membros } = useMembros()
  const mover = useMoverConteudo()
  const [visao, setVisao] = useState<'kanban' | 'lista'>('kanban')
  const [busca, setBusca] = useState('')
  const [formato, setFormato] = useState('')
  const [resp, setResp] = useState('')
  const [ativo, setAtivo] = useState<Conteudo | null>(null)
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))

  useEffect(() => { if (id) { abrir(id); navigate('/conteudos', { replace: true }) } }, [id])

  const filtrados = useMemo(() => (data ?? []).filter((c) =>
    (!busca || c.titulo.toLowerCase().includes(busca.toLowerCase()) || c.copy?.toLowerCase().includes(busca.toLowerCase())) &&
    (!formato || c.formato === formato) && (!resp || c.responsavel_id === resp),
  ), [data, busca, formato, resp])

  const porEtapa = useMemo(() => {
    const m: Record<string, Conteudo[]> = {}
    ETAPAS.forEach((e) => (m[e.id] = []))
    filtrados.forEach((c) => m[c.etapa]?.push(c))
    return m
  }, [filtrados])

  function onDragEnd(e: DragEndEvent) {
    setAtivo(null)
    const destino = e.over?.id as Etapa | undefined
    const c = filtrados.find((x) => x.id === e.active.id)
    if (!c || !destino || destino === c.etapa) return
    if (destino === 'agendado' || destino === 'publicado') {
      abrir(c.id)
      return
    }
    mover.mutate({ id: c.id, patch: { etapa: destino, ordem_kanban: Date.now() } })
  }

  const props = (c: Conteudo) => ({
    perfil: perfis?.find((p) => p.id === c.perfil_id),
    linha: linhas?.find((l) => l.id === c.linha_editorial_id),
    responsavel: membros?.find((m) => m.user_id === c.responsavel_id),
  })

  return (
    <>
      <PageHeader eyebrow="Produção" title="Conteúdos" subtitle="Do roteiro ao post no ar. Arraste os cards entre as etapas."
        actions={<>
          <Segmented value={visao} onChange={setVisao} options={[
            { id: 'kanban', nome: <span className="flex items-center gap-1.5"><Kanban className="h-3.5 w-3.5" />Kanban</span> },
            { id: 'lista', nome: <span className="flex items-center gap-1.5"><LayoutList className="h-3.5 w-3.5" />Lista</span> },
          ]} />
          <Button onClick={() => abrir(null, { perfil_id: perfilId })}><Plus className="h-4 w-4" />Novo</Button>
        </>} />

      <div className="mb-5 flex flex-wrap gap-2">
        <div className="relative w-full max-w-xs">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
          <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por título ou copy" className="pl-9" />
        </div>
        <Select value={formato} onChange={(e) => setFormato(e.target.value)} className="w-40">
          <option value="">Todos formatos</option>
          {FORMATOS.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}
        </Select>
        <Select value={resp} onChange={(e) => setResp(e.target.value)} className="w-48">
          <option value="">Todos responsáveis</option>
          {membros?.map((m) => <option key={m.user_id} value={m.user_id}>{m.nome}</option>)}
        </Select>
      </div>

      {isLoading ? <PageLoader /> : !data?.length ? (
        <Card><EmptyState icon={Kanban} title="Nenhum conteúdo ainda" text="Crie o primeiro conteúdo ou gere um cronograma do mês para preencher o fluxo."
          action={<Button onClick={() => abrir(null, { perfil_id: perfilId })}><Plus className="h-4 w-4" />Novo conteúdo</Button>} /></Card>
      ) : visao === 'kanban' ? (
        <DndContext sensors={sensors} onDragStart={(e) => setAtivo(filtrados.find((c) => c.id === e.active.id) ?? null)} onDragEnd={onDragEnd} onDragCancel={() => setAtivo(null)}>
          <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-4 md:-mx-8 md:px-8" style={{ minHeight: 'calc(100vh - 290px)' }}>
            {ETAPAS.map((e) => (
              <Coluna key={e.id} etapa={e.id} total={porEtapa[e.id]!.length} onNovo={() => abrir(null, { perfil_id: perfilId, etapa: e.id })}>
                {porEtapa[e.id]!.map((c) => (
                  <Arrastavel key={c.id} id={c.id}>
                    <ConteudoCard c={c} {...props(c)} onClick={() => abrir(c.id)} />
                  </Arrastavel>
                ))}
              </Coluna>
            ))}
          </div>
          <DragOverlay>{ativo && <div className="w-[270px]"><ConteudoCard c={ativo} {...props(ativo)} arrastando /></div>}</DragOverlay>
        </DndContext>
      ) : (
        <Card className="overflow-hidden">
          <table className="w-full text-sm">
            <thead className="border-b border-line text-left text-[11px] uppercase tracking-wider text-ink-faint">
              <tr><th className="px-4 py-3">Conteúdo</th><th className="px-4 py-3">Perfil</th><th className="px-4 py-3">Etapa</th><th className="px-4 py-3">Publicação</th><th className="px-4 py-3">Responsável</th></tr>
            </thead>
            <tbody>
              {filtrados.map((c) => {
                const p = props(c); const I = iconeFormato[c.formato]
                return (
                  <tr key={c.id} onClick={() => abrir(c.id)} className="cursor-pointer border-b border-line/60 transition hover:bg-surface-2">
                    <td className="px-4 py-3"><div className="flex items-center gap-2.5"><I className="h-4 w-4 text-ink-faint" /><span className="font-semibold">{c.titulo}</span></div></td>
                    <td className="px-4 py-3">{p.perfil && <span className="flex items-center gap-2"><Avatar src={p.perfil.avatar_url} nome={p.perfil.nome} cor={p.perfil.cor} size={22} />{p.perfil.nome}</span>}</td>
                    <td className="px-4 py-3"><Badge cor={ETAPA[c.etapa].cor}>{ETAPA[c.etapa].nome}</Badge></td>
                    <td className="px-4 py-3 text-ink-muted">{fmtDiaHora(c.data_publicacao)}</td>
                    <td className="px-4 py-3">{p.responsavel ? <span className="flex items-center gap-2"><Avatar src={p.responsavel.avatar_url} nome={p.responsavel.nome} size={22} />{p.responsavel.nome}</span> : <span className="text-ink-faint">—</span>}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </Card>
      )}
    </>
  )
}

function Coluna({ etapa, total, children, onNovo }: { etapa: Etapa; total: number; children: React.ReactNode; onNovo: () => void }) {
  const { setNodeRef, isOver } = useDroppable({ id: etapa })
  const e = ETAPA[etapa]
  return (
    <div ref={setNodeRef} className={cn('flex w-[280px] shrink-0 flex-col rounded-2xl border bg-surface/50 transition', isOver ? 'border-azul-brand/50 bg-azul-brand/[0.04]' : 'border-line')}>
      <div className="flex items-center gap-2 px-3.5 pb-2 pt-3.5">
        <span className="h-2.5 w-2.5 rounded-full" style={{ background: e.cor, boxShadow: `0 0 12px ${e.cor}` }} />
        <span className="text-sm font-semibold">{e.nome}</span>
        <span className="rounded-full bg-surface-3 px-2 text-[11px] font-semibold text-ink-muted">{total}</span>
        <span className="flex-1" />
        <button onClick={onNovo} className="rounded-md p-1 text-ink-faint hover:bg-surface-3 hover:text-ink"><Plus className="h-4 w-4" /></button>
      </div>
      <div className="flex flex-1 flex-col gap-2.5 overflow-y-auto p-2.5">{children}</div>
    </div>
  )
}

function Arrastavel({ id, children }: { id: string; children: React.ReactNode }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id })
  return <div ref={setNodeRef} {...attributes} {...listeners} className={cn(isDragging && 'opacity-30')}>{children}</div>
}
