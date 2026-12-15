import { useMemo, useState } from 'react'
import { DndContext, PointerSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { Grid3x3, Info } from 'lucide-react'
import { toast } from 'sonner'
import { useContas, useConteudos, useMoverConteudo, usePerfis, usePostsGrade } from '@/hooks/queries'
import { usePerfilAtivo } from '@/hooks/usePerfilAtivo'
import { useEditor } from '@/components/layout/AppLayout'
import { supabase } from '@/lib/supabase'
import { cn, fmt, fmtDiaHora } from '@/lib/utils'
import { ETAPA } from '@/lib/constants'
import type { Conteudo } from '@/lib/types'
import { Badge, Card, CardHeader, EmptyState, PageHeader } from '@/components/ui'
import { GradePerfil } from '@/components/preview/Previews'
import { useQueryClient } from '@tanstack/react-query'

export default function Grade() {
  const { perfilId, perfil } = usePerfilAtivo()
  const { abrir } = useEditor()
  const { data: contas } = useContas(perfilId)
  const conta = contas?.find((c) => c.rede === 'instagram')
  const { data: posts } = usePostsGrade(conta?.id)
  const [de] = useState(() => new Date(Date.now() - 86400000).toISOString())
  const { data: conteudos } = useConteudos({ perfilId, de })
  const qc = useQueryClient()
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))

  const planejados = useMemo(() => (conteudos ?? [])
    .filter((c) => c.data_publicacao && c.formato !== 'story' && c.etapa !== 'publicado' && c.etapa !== 'arquivado')
    .sort((a, b) => b.data_publicacao!.localeCompare(a.data_publicacao!)), [conteudos])

  async function trocar(e: DragEndEvent) {
    const a = planejados.find((c) => c.id === e.active.id)
    const b = planejados.find((c) => c.id === e.over?.id)
    if (!a || !b || a.id === b.id) return
    await Promise.all([
      supabase.from('studio_conteudos').update({ data_publicacao: b.data_publicacao }).eq('id', a.id),
      supabase.from('studio_conteudos').update({ data_publicacao: a.data_publicacao }).eq('id', b.id),
    ])
    qc.invalidateQueries({ queryKey: ['conteudos'] })
    toast.success('Ordem trocada: as datas dos dois posts foram invertidas')
  }

  if (!perfilId || !perfil) {
    return (
      <>
        <PageHeader eyebrow="Produção" title="Grade do feed" />
        <Card><EmptyState icon={Grid3x3} title="Escolha um perfil" text="Selecione um perfil no topo para ver como o feed vai ficar com os próximos posts." /></Card>
      </>
    )
  }

  const thumb = (c: Conteudo) => c.studio_conteudo_midias?.[0]?.thumbnail_url ?? c.studio_conteudo_midias?.[0]?.url_publica

  return (
    <>
      <PageHeader eyebrow="Produção" title="Grade do feed" subtitle="Visual do perfil com os posts planejados por cima dos que já estão no ar." />
      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <div>
          <GradePerfil
            conta={{ username: conta?.username ?? perfil.slug, avatar_url: conta?.avatar_url ?? perfil.avatar_url, nome: conta?.nome_exibicao ?? perfil.nome, bio: perfil.descricao }}
            seguidores={conta?.seguidores}
            itens={[
              ...planejados.map((c) => ({ id: c.id, thumb: thumb(c), tipo: (c.formato === 'reels' ? 'video' : c.formato === 'carrossel' ? 'carrossel' : 'imagem') as 'video' | 'imagem' | 'carrossel', planejado: true, label: fmt(c.data_publicacao, 'dd/MM'), onClick: () => abrir(c.id) })),
              ...(posts ?? []).map((p) => ({ id: p.id, thumb: p.thumbnail_url ?? p.media_url, tipo: (p.tipo === 'VIDEO' || p.tipo === 'REELS' ? 'video' : p.tipo === 'CAROUSEL_ALBUM' ? 'carrossel' : 'imagem') as 'video' | 'imagem' | 'carrossel', onClick: () => p.permalink && window.open(p.permalink, '_blank') })),
            ]}
          />
          {!conta && <p className="mt-4 flex items-center justify-center gap-2 text-center text-xs text-ink-muted"><Info className="h-3.5 w-3.5" />Conecte o Instagram do perfil para ver os posts que já estão no ar.</p>}
        </div>
        <Card>
          <CardHeader title="Próximos no feed" subtitle="Arraste um sobre o outro para trocar a ordem" />
          <DndContext sensors={sensors} onDragEnd={trocar}>
            <div className="max-h-[70vh] space-y-2 overflow-y-auto p-4">
              {!planejados.length && <p className="py-8 text-center text-sm text-ink-muted">Nenhum post de feed planejado.</p>}
              {planejados.map((c) => <LinhaPlanejado key={c.id} c={c} thumb={thumb(c)} onClick={() => abrir(c.id)} />)}
            </div>
          </DndContext>
        </Card>
      </div>
    </>
  )
}

function LinhaPlanejado({ c, thumb, onClick }: { c: Conteudo; thumb?: string | null; onClick: () => void }) {
  const drag = useDraggable({ id: c.id })
  const drop = useDroppable({ id: c.id })
  const style = drag.transform ? { transform: `translate3d(${drag.transform.x}px, ${drag.transform.y}px, 0)`, zIndex: 20 } : undefined
  return (
    <div ref={drop.setNodeRef} className={cn('rounded-xl transition', drop.isOver && 'ring-2 ring-azul-brand/60')}>
      <div ref={drag.setNodeRef} style={style} {...drag.attributes} {...drag.listeners} onClick={onClick}
        className={cn('flex cursor-grab items-center gap-3 rounded-xl border border-line bg-surface-2 p-2 hover:border-line-strong', drag.isDragging && 'shadow-glow')}>
        <div className="h-[60px] w-[45px] shrink-0 overflow-hidden rounded-md bg-surface-3">{thumb && <img src={thumb} className="h-full w-full object-cover" alt="" />}</div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold">{c.titulo}</div>
          <div className="mt-1 flex items-center gap-2 text-xs text-ink-muted">{fmtDiaHora(c.data_publicacao)}</div>
        </div>
        <Badge cor={ETAPA[c.etapa].cor}>{ETAPA[c.etapa].nome}</Badge>
      </div>
    </div>
  )
}
