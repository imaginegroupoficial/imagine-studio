import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { useQueryClient } from '@tanstack/react-query'
import { BarChart3, Bookmark, Download, Eye, Heart, MessageCircle, MousePointerClick, RefreshCw, Share2, Users, Zap } from 'lucide-react'
import { useContas, useConteudos, useLinhas, useMetricasConta, usePosts, usePublico } from '@/hooks/queries'
import { usePerfilAtivo } from '@/hooks/usePerfilAtivo'
import { api } from '@/lib/supabase'
import { compacto, fmt, fmtRelativo, numero, pct } from '@/lib/utils'
import type { PostRede } from '@/lib/types'
import { Button, Card, CardHeader, EmptyState, PageHeader, Segmented, Select, Stat } from '@/components/ui'
import { GraficoArea, GraficoBarras } from '@/components/charts'

type Ordem = 'visualizacoes' | 'alcance' | 'interacoes' | 'salvamentos' | 'compartilhamentos'

export default function Metricas() {
  const { perfilId, perfil } = usePerfilAtivo()
  const { data: contas } = useContas(perfilId)
  const conta = contas?.find((c) => c.rede === 'instagram')
  const [dias, setDias] = useState<'7' | '30' | '90'>('30')
  const n = Number(dias)
  const { data: serie } = useMetricasConta(conta?.id, n)
  const { data: posts } = usePosts(conta?.id, n)
  const { data: publico } = usePublico(conta?.id)
  const { data: conteudos } = useConteudos({ perfilId, incluirArquivados: true })
  const { data: linhas } = useLinhas(perfilId)
  const [ordem, setOrdem] = useState<Ordem>('visualizacoes')
  const [sinc, setSinc] = useState(false)
  const qc = useQueryClient()

  const { atual, anterior } = useMemo(() => {
    const corte = new Date(Date.now() - n * 86400000).toISOString().slice(0, 10)
    return { atual: (serie ?? []).filter((d) => d.data >= corte), anterior: (serie ?? []).filter((d) => d.data < corte) }
  }, [serie, n])
  const soma = (arr: typeof atual, k: keyof (typeof atual)[number]) => arr.reduce((s, d) => s + (Number(d[k]) || 0), 0)
  const seguidores = atual.at(-1)?.seguidores ?? conta?.seguidores ?? 0
  const seguidoresIni = atual.find((d) => d.seguidores != null)?.seguidores ?? seguidores
  const alcance = soma(atual, 'alcance'), alcanceAnt = soma(anterior, 'alcance')
  const views = soma(atual, 'visualizacoes'), viewsAnt = soma(anterior, 'visualizacoes')
  const inter = soma(atual, 'interacoes'), interAnt = soma(anterior, 'interacoes')
  const visitas = soma(atual, 'visitas_perfil'), visitasAnt = soma(anterior, 'visitas_perfil')
  const engaj = alcance ? (inter / alcance) * 100 : 0

  const porFormato = useMemo(() => {
    const m = new Map<string, { n: number; views: number; inter: number }>()
    ;(posts ?? []).forEach((p) => {
      const k = p.tipo === 'VIDEO' || p.tipo === 'REELS' ? 'Reels' : p.tipo === 'CAROUSEL_ALBUM' ? 'Carrossel' : p.tipo === 'STORY' ? 'Story' : 'Post'
      const o = m.get(k) ?? { n: 0, views: 0, inter: 0 }
      o.n++; o.views += p.visualizacoes ?? 0; o.inter += p.interacoes ?? 0
      m.set(k, o)
    })
    return Array.from(m.entries()).map(([formato, o]) => ({ formato, media_views: Math.round(o.views / o.n), media_interacoes: Math.round(o.inter / o.n), posts: o.n }))
  }, [posts])

  const porLinha = useMemo(() => {
    const m = new Map<string, { n: number; views: number }>()
    ;(posts ?? []).forEach((p) => {
      const c = conteudos?.find((x) => x.id === p.conteudo_id)
      const l = linhas?.find((x) => x.id === c?.linha_editorial_id)
      if (!l) return
      const o = m.get(l.nome) ?? { n: 0, views: 0 }
      o.n++; o.views += p.visualizacoes ?? 0
      m.set(l.nome, o)
    })
    return Array.from(m.entries()).map(([linha, o]) => ({ linha, media_views: Math.round(o.views / o.n) })).sort((a, b) => b.media_views - a.media_views)
  }, [posts, conteudos, linhas])

  const top = useMemo(() => [...(posts ?? [])].filter((p) => p.tipo !== 'STORY').sort((a, b) => (b[ordem] ?? 0) - (a[ordem] ?? 0)).slice(0, 12), [posts, ordem])
  const idadeGenero = publico?.find((p) => p.dimensao === 'idade_genero')?.dados
  const cidades = publico?.find((p) => p.dimensao === 'cidade')?.dados

  async function sincronizar() {
    if (!conta) return
    setSinc(true)
    try {
      await api(`/contas/${conta.id}/sincronizar`, { method: 'POST' })
      toast.success('Métricas atualizadas')
      qc.invalidateQueries({ queryKey: ['metricas'] }); qc.invalidateQueries({ queryKey: ['posts'] }); qc.invalidateQueries({ queryKey: ['publico'] }); qc.invalidateQueries({ queryKey: ['contas'] })
    } catch (e) { toast.error((e as Error).message) } finally { setSinc(false) }
  }

  function exportarCSV() {
    const linhasCsv = [['data', 'tipo', 'legenda', 'visualizacoes', 'alcance', 'curtidas', 'comentarios', 'salvamentos', 'compartilhamentos', 'link']]
    ;(posts ?? []).forEach((p) => linhasCsv.push([p.publicado_em ?? '', p.tipo ?? '', (p.legenda ?? '').replace(/\s+/g, ' ').slice(0, 120), String(p.visualizacoes ?? ''), String(p.alcance ?? ''), String(p.curtidas ?? ''), String(p.comentarios ?? ''), String(p.salvamentos ?? ''), String(p.compartilhamentos ?? ''), p.permalink ?? '']))
    const csv = linhasCsv.map((l) => l.map((v) => `"${v.replace(/"/g, '""')}"`).join(';')).join('\n')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' }))
    a.download = `metricas-${perfil?.slug}-${dias}d.csv`
    a.click()
  }

  if (!perfil) return (<><PageHeader eyebrow="Visão geral" title="Métricas" /><Card><EmptyState icon={BarChart3} title="Escolha um perfil" text="Selecione um perfil no topo para ver as métricas do Instagram." /></Card></>)
  if (!conta) return (<><PageHeader eyebrow="Visão geral" title={`Métricas · ${perfil.nome}`} /><Card><EmptyState icon={BarChart3} title="Instagram não conectado" text="Conecte o Instagram na página do perfil para começar a coletar métricas." /></Card></>)

  const fx = (d: string) => fmt(`${d}T12:00:00`, 'dd/MM')

  return (
    <>
      <PageHeader eyebrow="Visão geral" title={`Métricas · @${conta.username}`}
        subtitle={conta.ultima_sync_em ? `Atualizado ${fmtRelativo(conta.ultima_sync_em)}` : 'Ainda não sincronizado'}
        actions={<>
          <Segmented value={dias} onChange={setDias} options={[{ id: '7', nome: '7 dias' }, { id: '30', nome: '30 dias' }, { id: '90', nome: '90 dias' }]} />
          <Button variant="secondary" onClick={exportarCSV}><Download className="h-4 w-4" />CSV</Button>
          <Button variant="secondary" onClick={sincronizar} loading={sinc}><RefreshCw className="h-4 w-4" />Sincronizar</Button>
        </>} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <Stat label="Seguidores" value={compacto(seguidores)} icon={Users} hint={`${seguidores - seguidoresIni >= 0 ? '+' : ''}${numero(seguidores - seguidoresIni)} no período`} />
        <Stat label="Alcance" value={compacto(alcance)} icon={Eye} delta={pct(alcance, alcanceAnt)} hint="vs. período anterior" />
        <Stat label="Visualizações" value={compacto(views)} icon={Zap} delta={pct(views, viewsAnt)} />
        <Stat label="Interações" value={compacto(inter)} icon={Heart} delta={pct(inter, interAnt)} hint={`${engaj.toFixed(1)}% do alcance`} />
        <Stat label="Visitas ao perfil" value={compacto(visitas)} icon={MousePointerClick} delta={pct(visitas, visitasAnt)} />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Card><CardHeader title="Evolução de seguidores" /><div className="p-4"><GraficoArea data={atual as never} x="data" y="seguidores" nome="seguidores" formatX={fx} /></div></Card>
        <Card><CardHeader title="Alcance e visualizações por dia" /><div className="p-4">
          <GraficoBarras data={atual as never} x="data" formatX={fx} series={[{ key: 'alcance', nome: 'alcance', cor: '#00D4FF' }, { key: 'visualizacoes', nome: 'visualizações', cor: '#7861FE' }]} />
        </div></Card>
      </div>

      <Card className="mt-6">
        <CardHeader title="Melhores posts do período" subtitle={`${posts?.length ?? 0} posts publicados`}
          action={<Select value={ordem} onChange={(e) => setOrdem(e.target.value as Ordem)} className="h-9 w-48">
            <option value="visualizacoes">Por visualizações</option><option value="alcance">Por alcance</option><option value="interacoes">Por interações</option>
            <option value="salvamentos">Por salvamentos</option><option value="compartilhamentos">Por compartilhamentos</option>
          </Select>} />
        {!top.length ? <p className="py-12 text-center text-sm text-ink-muted">Nenhum post no período.</p> : (
          <div className="grid grid-cols-2 gap-4 p-5 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6">
            {top.map((p, i) => <PostCard key={p.id} p={p} rank={i + 1} />)}
          </div>
        )}
      </Card>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card><CardHeader title="Média por formato" subtitle="Visualizações por post" /><div className="p-4">
          {porFormato.length ? <GraficoBarras data={porFormato} x="formato" series={[{ key: 'media_views', nome: 'views/post', cor: '#3B9FFE' }]} altura={220} /> : <p className="py-10 text-center text-sm text-ink-muted">Sem dados</p>}
        </div></Card>
        <Card><CardHeader title="Média por linha editorial" subtitle="Posts publicados pelo Studio" /><div className="p-4">
          {porLinha.length ? <GraficoBarras data={porLinha} x="linha" horizontal series={[{ key: 'media_views', nome: 'views/post', cor: '#7861FE' }]} altura={220} /> : <p className="py-10 text-center text-sm text-ink-muted">Publique pelo Studio com linha editorial para ver este comparativo.</p>}
        </div></Card>
        <Card><CardHeader title="Público" subtitle="Principais cidades" /><div className="space-y-2.5 p-5">
          {!cidades ? <p className="py-8 text-center text-sm text-ink-muted">Disponível para contas com volume mínimo de seguidores.</p> :
            Object.entries(cidades).sort((a, b) => b[1] - a[1]).slice(0, 7).map(([cidade, v]) => {
              const max = Math.max(...Object.values(cidades))
              return (
                <div key={cidade}>
                  <div className="mb-1 flex justify-between text-xs"><span>{cidade}</span><span className="text-ink-muted">{numero(v)}</span></div>
                  <div className="h-1.5 rounded-full bg-surface-3"><div className="h-full rounded-full bg-brand" style={{ width: `${(v / max) * 100}%` }} /></div>
                </div>
              )
            })}
        </div></Card>
      </div>

      {idadeGenero && (
        <Card className="mt-6"><CardHeader title="Idade e gênero" /><div className="p-4">
          <GraficoBarras altura={240} x="faixa" series={[{ key: 'F', nome: 'mulheres', cor: '#F472B6' }, { key: 'M', nome: 'homens', cor: '#3B9FFE' }]}
            data={agruparIdade(idadeGenero)} />
        </div></Card>
      )}
    </>
  )
}

function agruparIdade(d: Record<string, number>) {
  // chaves no formato "F.25-34" / "M.18-24"
  const m = new Map<string, { faixa: string; F: number; M: number }>()
  Object.entries(d).forEach(([k, v]) => {
    const [g, faixa] = k.split('.')
    if (!faixa) return
    const o = m.get(faixa) ?? { faixa, F: 0, M: 0 }
    if (g === 'F' || g === 'M') o[g] += v
    m.set(faixa, o)
  })
  return Array.from(m.values()).sort((a, b) => a.faixa.localeCompare(b.faixa))
}

function PostCard({ p, rank }: { p: PostRede; rank: number }) {
  return (
    <a href={p.permalink ?? '#'} target="_blank" rel="noreferrer" className="group overflow-hidden rounded-xl border border-line bg-surface-2 transition hover:border-line-strong">
      <div className="relative aspect-[3/4] bg-black">
        {(p.thumbnail_url || p.media_url) && <img src={p.thumbnail_url ?? p.media_url!} alt="" className="h-full w-full object-cover transition group-hover:scale-[1.03]" />}
        <span className="absolute left-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-brand text-[11px] font-bold">{rank}</span>
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent p-2 pt-8">
          <div className="flex items-center gap-1 text-sm font-bold"><Eye className="h-3.5 w-3.5" />{compacto(p.visualizacoes)}</div>
        </div>
      </div>
      <div className="grid grid-cols-4 gap-1 px-2 py-2 text-[10px] text-ink-muted">
        <span className="flex items-center gap-0.5"><Heart className="h-3 w-3" />{compacto(p.curtidas)}</span>
        <span className="flex items-center gap-0.5"><MessageCircle className="h-3 w-3" />{compacto(p.comentarios)}</span>
        <span className="flex items-center gap-0.5"><Bookmark className="h-3 w-3" />{compacto(p.salvamentos)}</span>
        <span className="flex items-center gap-0.5"><Share2 className="h-3 w-3" />{compacto(p.compartilhamentos)}</span>
      </div>
      <div className="px-2 pb-2 text-[10px] text-ink-faint">{fmt(p.publicado_em, 'dd/MM/yy')}</div>
    </a>
  )
}
