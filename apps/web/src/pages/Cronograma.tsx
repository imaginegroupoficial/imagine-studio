import { useEffect, useMemo, useState } from 'react'
import { addDays, addMonths, endOfMonth, format, startOfMonth, startOfWeek } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { toast } from 'sonner'
import { useQueryClient } from '@tanstack/react-query'
import { CalendarCheck2, Clock, Sparkles, Trash2, Wand2 } from 'lucide-react'
import { useContas, useLinhas, usePerfis } from '@/hooks/queries'
import { usePerfilAtivo } from '@/hooks/usePerfilAtivo'
import { useAuth } from '@/hooks/useAuth'
import { supabase } from '@/lib/supabase'
import { DIAS_SEMANA, FORMATOS } from '@/lib/constants'
import { cn } from '@/lib/utils'
import type { Formato, LinhaEditorial } from '@/lib/types'
import { Avatar, Badge, Button, Card, CardHeader, EmptyState, Field, Input, PageHeader, Select, Switch } from '@/components/ui'
import { iconeFormato } from '@/components/conteudo/ConteudoCard'
import { useNavigate } from 'react-router-dom'

interface Vaga { key: string; data: Date; formato: Formato; linha?: LinhaEditorial }
const DIA_IDX: Record<string, number> = { dom: 0, seg: 1, ter: 2, qua: 3, qui: 4, sex: 5, sab: 6 }

function gerar(params: {
  inicio: Date; fim: Date; freq: Partial<Record<Formato, number>>; dias: string[]; horarios: Record<string, string[]>; linhas: LinhaEditorial[]
}): Vaga[] {
  const { inicio, fim, freq, dias, horarios, linhas } = params
  const ativos = DIAS_SEMANA.filter((d) => dias.includes(d.id)).map((d) => DIA_IDX[d.id]!)
  if (!ativos.length) return []
  const vagas: Vaga[] = []
  // round-robin ponderado suave para as linhas editoriais
  const pesos = linhas.map((l) => ({ l, atual: 0 }))
  const total = linhas.reduce((s, l) => s + Math.max(1, l.peso), 0)
  const proxLinha = () => {
    if (!pesos.length) return undefined
    pesos.forEach((p) => (p.atual += Math.max(1, p.l.peso)))
    const max = pesos.reduce((a, b) => (b.atual > a.atual ? b : a))
    max.atual -= total
    return max.l
  }
  const usoHorario = new Map<string, number>()

  for (let semana = startOfWeek(inicio, { weekStartsOn: 0 }); semana <= fim; semana = addDays(semana, 7)) {
    for (const f of FORMATOS) {
      const n = Math.max(0, Math.min(f.id === 'story' ? 21 : 14, freq[f.id] ?? 0))
      for (let i = 0; i < n; i++) {
        const diaIdx = ativos[Math.floor((i * ativos.length) / n) % ativos.length]!
        const dia = addDays(semana, diaIdx)
        if (dia < inicio || dia > fim) continue
        const nomeDia = DIAS_SEMANA[diaIdx]!.id
        const lista = horarios[nomeDia]?.length ? horarios[nomeDia]! : ['12:00', '19:00']
        const kDia = format(dia, 'yyyy-MM-dd')
        const usados = usoHorario.get(kDia) ?? 0
        usoHorario.set(kDia, usados + 1)
        const [h, m] = lista[usados % lista.length]!.split(':').map(Number)
        const data = new Date(dia); data.setHours(h!, m ?? 0, 0, 0)
        vagas.push({ key: `${kDia}-${f.id}-${i}`, data, formato: f.id, linha: f.id === 'story' ? undefined : proxLinha() })
      }
    }
  }
  return vagas.sort((a, b) => a.data.getTime() - b.data.getTime())
}

export default function Cronograma() {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const { session } = useAuth()
  const { perfilId: ativo } = usePerfilAtivo()
  const { data: perfis } = usePerfis()
  const [perfilId, setPerfilId] = useState(ativo ?? '')
  const perfil = perfis?.find((p) => p.id === perfilId)
  const { data: linhas } = useLinhas(perfilId || undefined)
  const { data: contas } = useContas(perfilId || undefined)
  const proximo = addMonths(new Date(), 1)
  const [inicio, setInicio] = useState(format(startOfMonth(proximo), 'yyyy-MM-dd'))
  const [fim, setFim] = useState(format(endOfMonth(proximo), 'yyyy-MM-dd'))
  const [freq, setFreq] = useState<Partial<Record<Formato, number>>>({ reels: 3, carrossel: 2, post: 1, story: 0 })
  const [dias, setDias] = useState<string[]>(['seg', 'ter', 'qua', 'qui', 'sex', 'sab'])
  // texto livre digitado em cada dia; os horários válidos são extraídos dele
  const [textoHorarios, setTextoHorarios] = useState<Record<string, string>>({})
  const horarios = useMemo(() => {
    const out: Record<string, string[]> = {}
    Object.entries(textoHorarios).forEach(([dia, txt]) => {
      out[dia] = txt.split(/[,;\s]+/).map((h) => h.trim().replace(/h$/i, ':00').replace(/^(\d{1,2})$/, '$1:00'))
        .filter((h) => /^([01]?\d|2[0-3]):[0-5]\d$/.test(h))
        .map((h) => h.padStart(5, '0'))
        .sort()
    })
    return out
  }, [textoHorarios])
  const [linhasSel, setLinhasSel] = useState<string[]>([])
  const [salvarPadrao, setSalvarPadrao] = useState(true)
  const [removidas, setRemovidas] = useState<Set<string>>(new Set())
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    if (!perfil) return
    if (Object.keys(perfil.frequencia ?? {}).length) setFreq(perfil.frequencia)
    if (Object.keys(perfil.horarios ?? {}).length) { setTextoHorarios(Object.fromEntries(Object.entries(perfil.horarios).map(([k, v]) => [k, (v ?? []).join(', ')]))); setDias(Object.keys(perfil.horarios).filter((k) => perfil.horarios[k]?.length)) }
  }, [perfil?.id])
  useEffect(() => { setLinhasSel(linhas?.map((l) => l.id) ?? []) }, [linhas])

  const vagas = useMemo(() => gerar({
    inicio: new Date(`${inicio}T00:00:00`), fim: new Date(`${fim}T23:59:59`), freq, dias, horarios,
    linhas: (linhas ?? []).filter((l) => linhasSel.includes(l.id)),
  }).filter((v) => !removidas.has(v.key)), [inicio, fim, freq, dias, horarios, linhas, linhasSel, removidas])

  const semanas = useMemo(() => {
    const m = new Map<string, Vaga[]>()
    vagas.forEach((v) => {
      const k = format(startOfWeek(v.data, { weekStartsOn: 0 }), 'yyyy-MM-dd')
      m.set(k, [...(m.get(k) ?? []), v])
    })
    return Array.from(m.entries())
  }, [vagas])

  async function confirmar() {
    if (!perfil) return
    setSalvando(true)
    try {
      const { data: cr, error } = await supabase.from('studio_cronogramas').insert({
        perfil_id: perfil.id, inicio, fim, regras: { freq, dias, horarios, linhas: linhasSel }, criado_por: session?.user.id,
      }).select().single()
      if (error) throw error
      const rows = vagas.map((v) => ({
        perfil_id: perfil.id, cronograma_id: cr.id, etapa: 'ideia', formato: v.formato,
        titulo: `${FORMATOS.find((f) => f.id === v.formato)!.nome}${v.linha ? ` · ${v.linha.nome}` : ''}`,
        linha_editorial_id: v.linha?.id ?? null, data_publicacao: v.data.toISOString(), created_by: session?.user.id,
      }))
      const { data: criados, error: e2 } = await supabase.from('studio_conteudos').insert(rows).select('id, formato')
      if (e2) throw e2
      const ig = contas?.find((c) => c.rede === 'instagram')
      if (ig && criados?.length) {
        await supabase.from('studio_conteudo_destinos').insert(criados.map((c) => ({ conteudo_id: c.id, conta_id: ig.id, rede: 'instagram', formato: c.formato })))
      }
      if (salvarPadrao) {
        const hs: Record<string, string[]> = {}
        dias.forEach((d) => (hs[d] = horarios[d]?.length ? horarios[d]! : ['12:00', '19:00']))
        await supabase.from('studio_perfis').update({ frequencia: freq, horarios: hs }).eq('id', perfil.id)
      }
      qc.invalidateQueries({ queryKey: ['conteudos'] }); qc.invalidateQueries({ queryKey: ['perfis'] })
      toast.success(`${rows.length} conteúdos criados no calendário`)
      navigate('/calendario')
    } catch (e) {
      toast.error((e as Error).message)
    } finally { setSalvando(false) }
  }

  const totalSemana = (Object.values(freq) as number[]).reduce((a, b) => a + (b || 0), 0)

  return (
    <>
      <PageHeader eyebrow="Planejamento" title="Gerador de cronograma"
        subtitle="Defina frequência, dias e linhas editoriais. O Studio monta as vagas do período direto no calendário." />
      <div className="grid gap-6 xl:grid-cols-[420px_1fr]">
        <div className="space-y-5">
          <Card className="p-5">
            <div className="space-y-4">
              <Field label="Perfil">
                <Select value={perfilId} onChange={(e) => { setPerfilId(e.target.value); setRemovidas(new Set()) }}>
                  <option value="">Selecione…</option>
                  {perfis?.filter((p) => p.ativo).map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
                </Select>
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Início"><Input type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} /></Field>
                <Field label="Fim"><Input type="date" value={fim} onChange={(e) => setFim(e.target.value)} /></Field>
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader title="Frequência semanal" subtitle={`${totalSemana} publicações por semana`} />
            <div className="grid grid-cols-2 gap-3 p-5">
              {FORMATOS.map((f) => {
                const I = iconeFormato[f.id]
                return (
                  <div key={f.id} className="rounded-xl border border-line bg-surface-2 p-3">
                    <div className="flex items-center gap-2 text-xs font-semibold text-ink-muted"><I className="h-3.5 w-3.5" />{f.nome}</div>
                    <div className="mt-2 flex items-center gap-2">
                      <button type="button" className="h-7 w-7 rounded-md bg-surface-3 text-lg leading-none" onClick={() => setFreq({ ...freq, [f.id]: Math.max(0, (freq[f.id] ?? 0) - 1) })}>−</button>
                      <span className="w-8 text-center font-display text-xl font-semibold">{freq[f.id] ?? 0}</span>
                      <button type="button" className="h-7 w-7 rounded-md bg-surface-3 text-lg leading-none" onClick={() => setFreq({ ...freq, [f.id]: (freq[f.id] ?? 0) + 1 })}>+</button>
                    </div>
                  </div>
                )
              })}
            </div>
          </Card>

          <Card>
            <CardHeader title="Dias e horários" subtitle="Horários separados por vírgula, usados em sequência no dia" />
            <div className="space-y-2 p-5">
              {DIAS_SEMANA.map((d) => {
                const on = dias.includes(d.id)
                return (
                  <div key={d.id} className="flex items-center gap-3">
                    <button type="button" onClick={() => setDias(on ? dias.filter((x) => x !== d.id) : [...dias, d.id])}
                      className={cn('w-14 rounded-lg py-1.5 text-xs font-bold transition', on ? 'bg-brand text-white' : 'bg-surface-3 text-ink-faint')}>{d.nome}</button>
                    <Input disabled={!on} className="h-9" placeholder="12:00, 19:00"
                      value={textoHorarios[d.id] ?? ''}
                      onChange={(e) => setTextoHorarios({ ...textoHorarios, [d.id]: e.target.value })}
                      onBlur={() => horarios[d.id]?.length && setTextoHorarios({ ...textoHorarios, [d.id]: horarios[d.id]!.join(', ') })} />
                  </div>
                )
              })}
            </div>
          </Card>

          <Card>
            <CardHeader title="Linhas editoriais" subtitle="Distribuídas pelo peso de cada uma" />
            <div className="space-y-2 p-5">
              {!perfilId && <p className="text-sm text-ink-muted">Escolha um perfil.</p>}
              {perfilId && !linhas?.length && <p className="text-sm text-ink-muted">Este perfil não tem linhas editoriais. Cadastre na página do perfil.</p>}
              {linhas?.map((l) => (
                <label key={l.id} className="flex cursor-pointer items-center gap-3 rounded-lg border border-line bg-surface-2 px-3 py-2">
                  <input type="checkbox" className="accent-[#3B9FFE]" checked={linhasSel.includes(l.id)}
                    onChange={(e) => setLinhasSel(e.target.checked ? [...linhasSel, l.id] : linhasSel.filter((x) => x !== l.id))} />
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: l.cor }} />
                  <span className="flex-1 text-sm">{l.nome}</span>
                  <span className="text-xs text-ink-faint">peso {l.peso}</span>
                </label>
              ))}
            </div>
          </Card>
        </div>

        <Card className="flex min-h-[600px] flex-col">
          <CardHeader title={<span className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-cyan-brand" />Prévia do cronograma</span>}
            subtitle={perfil ? `${vagas.length} conteúdos para ${perfil.nome}` : 'Escolha um perfil para gerar'}
            action={perfil && <Button onClick={confirmar} loading={salvando} disabled={!vagas.length}><CalendarCheck2 className="h-4 w-4" />Criar {vagas.length} conteúdos</Button>} />
          {!perfil ? (
            <EmptyState icon={Wand2} title="Monte o mês em segundos" text="Escolha o perfil e ajuste a frequência. Cada vaga vira um conteúdo na etapa Ideias, já com data, horário e linha editorial." />
          ) : (
            <div className="flex-1 space-y-6 overflow-y-auto p-5">
              {semanas.map(([k, vs]) => (
                <div key={k}>
                  <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-faint">
                    Semana de {format(new Date(`${k}T00:00:00`), "dd 'de' MMM", { locale: ptBR })}
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2 2xl:grid-cols-3">
                    {vs.map((v) => {
                      const I = iconeFormato[v.formato]
                      return (
                        <div key={v.key} className="group flex items-center gap-3 rounded-xl border border-line bg-surface-2 px-3 py-2.5">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface-3"><I className="h-4 w-4 text-azul-brand" /></div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 text-sm font-semibold capitalize">
                              {format(v.data, 'EEE dd/MM', { locale: ptBR })}
                              <span className="flex items-center gap-1 text-xs font-normal text-ink-muted"><Clock className="h-3 w-3" />{format(v.data, 'HH:mm')}</span>
                            </div>
                            <div className="mt-0.5 flex items-center gap-1.5">
                              <span className="text-xs text-ink-muted">{FORMATOS.find((f) => f.id === v.formato)!.nome}</span>
                              {v.linha && <Badge cor={v.linha.cor}>{v.linha.nome}</Badge>}
                            </div>
                          </div>
                          <button onClick={() => setRemovidas(new Set(removidas).add(v.key))} className="rounded p-1 text-ink-faint opacity-0 transition hover:text-red-400 group-hover:opacity-100"><Trash2 className="h-4 w-4" /></button>
                        </div>
                      )
                    })}
                  </div>
                </div>
              ))}
              {perfil && (
                <div className="flex items-center gap-3 border-t border-line pt-4">
                  <Avatar src={perfil.avatar_url} nome={perfil.nome} cor={perfil.cor} size={28} />
                  <Switch checked={salvarPadrao} onChange={setSalvarPadrao} label="Salvar frequência e horários como padrão do perfil" />
                </div>
              )}
            </div>
          )}
        </Card>
      </div>
    </>
  )
}
