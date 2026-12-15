import { useEffect, useMemo, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  AlertTriangle, ArrowLeft, ArrowRight, Calendar, Check, CheckCircle2, Clock, Film, Hash, ImagePlus, Link2,
  Loader2, MessageSquare, MoreHorizontal, Rocket, Send, Star, Trash2, Upload, X, XCircle,
} from 'lucide-react'
import { format } from 'date-fns'
import {
  useComentarios, useContas, useConteudo, useLinhas, useMembros, usePerfis, useSalvarConteudo, registrarAtividade,
} from '@/hooks/queries'
import { useAuth } from '@/hooks/useAuth'
import { supabase } from '@/lib/supabase'
import { ETAPAS, ETAPA, FORMATOS, PRIORIDADES, STATUS_PUBLICACAO } from '@/lib/constants'
import { cn, fmtDiaHora, fmtRelativo, extrairHashtags } from '@/lib/utils'
import { enviarMidia, removerMidia, reordenarMidias, tamanhoLegivel } from '@/lib/midias'
import { agendarConteudo, cancelarAgendamento, errosParaAgendar } from '@/lib/publicacao'
import { REDES, validarConteudo } from '@/redes/registry'
import type { Conteudo, Formato, Midia, Publicacao } from '@/lib/types'
import {
  Avatar, Badge, Button, Dropdown, DropdownContent, DropdownItem, DropdownTrigger, Field, Input, Segmented, Select,
  Sheet, SheetClose, Spinner, Switch, Tabs, TabsContent, TabsList, TabsTrigger, Textarea,
} from '../ui'
import { PreviewInstagram } from '../preview/Previews'

interface Props { id: string | null; novo?: Partial<Conteudo>; onClose: () => void; onCriado: (id: string) => void }

export default function ConteudoEditor({ id, novo, onClose, onCriado }: Props) {
  return (
    <Sheet open onOpenChange={(v) => !v && onClose()}>
      {id ? <Editor id={id} onClose={onClose} /> : <NovoConteudo novo={novo} onClose={onClose} onCriado={onCriado} />}
    </Sheet>
  )
}

/* ================================================================ criação rápida */
function NovoConteudo({ novo, onClose, onCriado }: { novo?: Partial<Conteudo>; onClose: () => void; onCriado: (id: string) => void }) {
  const { data: perfis } = usePerfis()
  const salvar = useSalvarConteudo()
  const [titulo, setTitulo] = useState(novo?.titulo ?? '')
  const [perfilId, setPerfilId] = useState(novo?.perfil_id ?? '')
  const [formato, setFormato] = useState<Formato>(novo?.formato ?? 'reels')
  const { data: linhas } = useLinhas(perfilId || undefined)
  const [linha, setLinha] = useState(novo?.linha_editorial_id ?? '')
  const [data, setData] = useState(novo?.data_publicacao ? format(new Date(novo.data_publicacao), "yyyy-MM-dd'T'HH:mm") : '')

  useEffect(() => { if (!perfilId && perfis?.length === 1) setPerfilId(perfis[0]!.id) }, [perfis, perfilId])

  async function criar(e: React.FormEvent) {
    e.preventDefault()
    if (!perfilId) return toast.error('Escolha o perfil')
    const c = await salvar.mutateAsync({
      titulo: titulo.trim() || 'Sem título', perfil_id: perfilId, formato,
      etapa: novo?.etapa ?? 'ideia', linha_editorial_id: linha || null,
      data_publicacao: data ? new Date(data).toISOString() : null,
    })
    // destino padrão: a conta do Instagram do perfil
    const { data: contas } = await supabase.from('studio_contas_sociais').select('id, rede').eq('perfil_id', perfilId).eq('rede', 'instagram').limit(1)
    if (contas?.[0]) await supabase.from('studio_conteudo_destinos').insert({ conteudo_id: c.id, conta_id: contas[0].id, rede: 'instagram', formato })
    await registrarAtividade({ perfil_id: perfilId, entidade: 'conteudo', entidade_id: c.id, acao: 'criou' })
    onCriado(c.id)
  }

  return (
    <form onSubmit={criar} className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-6 py-10">
      <SheetClose className="absolute right-5 top-5 rounded-lg p-2 text-ink-muted hover:bg-surface-3"><X className="h-5 w-5" /></SheetClose>
      <div className="mb-1 text-xs font-semibold uppercase tracking-[0.18em] text-brand">Novo conteúdo</div>
      <input autoFocus value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Do que se trata esse conteúdo?"
        className="mb-8 w-full bg-transparent font-display text-3xl font-semibold outline-none placeholder:text-ink-faint" />
      <div className="space-y-5">
        <Field label="Perfil">
          <Select value={perfilId} onChange={(e) => setPerfilId(e.target.value)} required>
            <option value="">Selecione…</option>
            {perfis?.filter((p) => p.ativo).map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
          </Select>
        </Field>
        <Field label="Formato">
          <Segmented value={formato} onChange={setFormato} options={FORMATOS.map((f) => ({ id: f.id, nome: f.nome }))} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Linha editorial">
            <Select value={linha} onChange={(e) => setLinha(e.target.value)} disabled={!perfilId}>
              <option value="">Nenhuma</option>
              {linhas?.map((l) => <option key={l.id} value={l.id}>{l.nome}</option>)}
            </Select>
          </Field>
          <Field label="Publicação"><Input type="datetime-local" value={data} onChange={(e) => setData(e.target.value)} /></Field>
        </div>
      </div>
      <div className="mt-8 flex gap-2">
        <Button type="submit" loading={salvar.isPending} size="lg" className="flex-1">Criar e abrir editor</Button>
        <Button type="button" variant="ghost" size="lg" onClick={onClose}>Cancelar</Button>
      </div>
    </form>
  )
}

/* ================================================================ editor completo */
function Editor({ id, onClose }: { id: string; onClose: () => void }) {
  const { data: c, isLoading } = useConteudo(id)
  if (isLoading || !c) return <div className="flex flex-1 items-center justify-center"><Spinner className="h-7 w-7" /></div>
  return <EditorCarregado c={c} onClose={onClose} />
}

type Draft = Pick<Conteudo, 'titulo' | 'copy' | 'roteiro' | 'briefing' | 'primeiro_comentario' | 'hashtags' | 'referencias'>

function EditorCarregado({ c, onClose }: { c: Conteudo; onClose: () => void }) {
  const qc = useQueryClient()
  const salvar = useSalvarConteudo()
  const { data: perfis } = usePerfis()
  const { data: membros } = useMembros()
  const { data: linhas } = useLinhas(c.perfil_id)
  const { data: contas } = useContas(c.perfil_id)
  const perfil = perfis?.find((p) => p.id === c.perfil_id)
  const contaIG = contas?.find((x) => x.rede === 'instagram')

  /* ---- rascunho com autosave */
  const [draft, setDraft] = useState<Draft>({
    titulo: c.titulo, copy: c.copy ?? '', roteiro: c.roteiro ?? '', briefing: c.briefing ?? '',
    primeiro_comentario: c.primeiro_comentario ?? '', hashtags: c.hashtags, referencias: c.referencias ?? [],
  })
  const [salvando, setSalvando] = useState<'idle' | 'salvando' | 'salvo'>('idle')
  const primeiro = useRef(true)
  useEffect(() => {
    if (primeiro.current) { primeiro.current = false; return }
    setSalvando('salvando')
    const t = setTimeout(async () => {
      await salvar.mutateAsync({ id: c.id, ...draft })
      setSalvando('salvo')
    }, 800)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft])
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }))
  const patch = (p: Partial<Conteudo>) => salvar.mutate({ id: c.id, ...p })

  const midias = c.studio_conteudo_midias ?? []
  const destinos = c.studio_conteudo_destinos ?? []
  const validacoes = useMemo(
    () => validarConteudo('instagram', c.formato, draft.copy ?? '', midias),
    [c.formato, draft.copy, midias],
  )
  const hashtagsNaCopy = extrairHashtags(draft.copy ?? '')

  return (
    <div className="flex h-full flex-col">
      {/* ---------------- header */}
      <div className="flex flex-wrap items-center gap-3 border-b border-line bg-surface/70 px-5 py-3 backdrop-blur-xl">
        <SheetClose className="rounded-lg p-2 text-ink-muted hover:bg-surface-3 hover:text-ink"><X className="h-5 w-5" /></SheetClose>
        {perfil && <Avatar src={perfil.avatar_url} nome={perfil.nome} cor={perfil.cor} size={28} />}
        <input value={draft.titulo} onChange={(e) => set('titulo', e.target.value)}
          className="min-w-[200px] flex-1 bg-transparent font-display text-lg font-semibold outline-none" />
        <span className="hidden items-center gap-1.5 text-xs text-ink-faint md:flex">
          {salvando === 'salvando' ? <><Loader2 className="h-3 w-3 animate-spin" /> Salvando…</> : salvando === 'salvo' ? <><Check className="h-3 w-3" /> Salvo</> : null}
        </span>
        <EtapaSelect etapa={c.etapa} onChange={(etapa) => patch({ etapa })} />
        <Dropdown>
          <DropdownTrigger asChild><Button variant="ghost" size="icon"><MoreHorizontal className="h-5 w-5" /></Button></DropdownTrigger>
          <DropdownContent>
            <DropdownItem icon={Link2} onSelect={() => { navigator.clipboard.writeText(`${location.origin}/conteudos/${c.id}`); toast.success('Link copiado') }}>Copiar link interno</DropdownItem>
            <DropdownItem icon={Trash2} danger onSelect={async () => {
              if (!confirm('Arquivar este conteúdo?')) return
              patch({ etapa: 'arquivado' }); onClose()
            }}>Arquivar</DropdownItem>
          </DropdownContent>
        </Dropdown>
      </div>

      <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(0,1fr)_420px]">
        {/* ---------------- coluna de edição */}
        <div className="min-h-0 overflow-y-auto px-5 py-5 md:px-8">
          <Tabs defaultValue="post">
            <TabsList className="mb-6">
              <TabsTrigger value="post"><ImagePlus className="h-4 w-4" /> Post</TabsTrigger>
              <TabsTrigger value="planejamento"><Calendar className="h-4 w-4" /> Planejamento</TabsTrigger>
              <TabsTrigger value="publicacao"><Rocket className="h-4 w-4" /> Publicação</TabsTrigger>
              <TabsTrigger value="comentarios"><MessageSquare className="h-4 w-4" /> Comentários</TabsTrigger>
            </TabsList>

            {/* ===== POST */}
            <TabsContent value="post" className="space-y-7">
              <Field label="Formato">
                <Segmented value={c.formato} onChange={async (formato) => {
                  patch({ formato })
                  await supabase.from('studio_conteudo_destinos').update({ formato }).eq('conteudo_id', c.id)
                }} options={FORMATOS.map((f) => ({ id: f.id, nome: <span>{f.nome} <span className="text-ink-faint">{f.proporcao}</span></span> }))} />
              </Field>

              <MidiasEditor c={c} midias={midias} onChange={() => qc.invalidateQueries({ queryKey: ['conteudo', c.id] })} />

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="label mb-0">Legenda</span>
                  <span className="flex items-center gap-3 text-xs text-ink-faint">
                    <span className={cn(hashtagsNaCopy.length > 30 && 'text-red-400')}><Hash className="mr-0.5 inline h-3 w-3" />{hashtagsNaCopy.length}/30</span>
                    <span className={cn((draft.copy?.length ?? 0) > 2200 && 'text-red-400')}>{draft.copy?.length ?? 0}/2200</span>
                  </span>
                </div>
                <Textarea value={draft.copy ?? ''} onChange={(e) => set('copy', e.target.value)} rows={9}
                  placeholder="Escreva a copy do post. Use #hashtags e @menções normalmente." className="font-[450]" />
                {!!perfil?.hashtags_padrao?.length && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <span className="text-xs text-ink-faint">Hashtags do perfil:</span>
                    {perfil.hashtags_padrao.map((h) => {
                      const tag = h.startsWith('#') ? h : `#${h}`
                      const usada = hashtagsNaCopy.includes(tag.toLowerCase())
                      return (
                        <button key={h} type="button" disabled={usada}
                          onClick={() => set('copy', `${draft.copy ?? ''}${(draft.copy ?? '').endsWith(' ') || !draft.copy ? '' : ' '}${tag}`)}
                          className={cn('rounded-full border px-2 py-0.5 text-xs transition', usada ? 'border-transparent bg-azul-brand/10 text-azul-brand' : 'border-line-strong text-ink-muted hover:text-ink')}>
                          {tag}
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>

              <Field label="Primeiro comentário" hint="Publicado automaticamente logo após o post. Bom para hashtags extras ou links.">
                <Textarea value={draft.primeiro_comentario ?? ''} onChange={(e) => set('primeiro_comentario', e.target.value)} rows={2} />
              </Field>
            </TabsContent>

            {/* ===== PLANEJAMENTO */}
            <TabsContent value="planejamento" className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Data e horário de publicação">
                  <Input type="datetime-local"
                    defaultValue={c.data_publicacao ? format(new Date(c.data_publicacao), "yyyy-MM-dd'T'HH:mm") : ''}
                    onBlur={(e) => patch({ data_publicacao: e.target.value ? new Date(e.target.value).toISOString() : null })} />
                </Field>
                <Field label="Responsável">
                  <Select value={c.responsavel_id ?? ''} onChange={(e) => patch({ responsavel_id: e.target.value || null })}>
                    <option value="">Ninguém</option>
                    {membros?.filter((m) => m.ativo).map((m) => <option key={m.user_id} value={m.user_id}>{m.nome}</option>)}
                  </Select>
                </Field>
                <Field label="Linha editorial">
                  <Select value={c.linha_editorial_id ?? ''} onChange={(e) => patch({ linha_editorial_id: e.target.value || null })}>
                    <option value="">Nenhuma</option>
                    {linhas?.map((l) => <option key={l.id} value={l.id}>{l.nome}</option>)}
                  </Select>
                </Field>
                <Field label="Prioridade">
                  <Select value={c.prioridade} onChange={(e) => patch({ prioridade: e.target.value as Conteudo['prioridade'] })}>
                    {PRIORIDADES.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
                  </Select>
                </Field>
              </div>
              <Field label="Briefing"><Textarea value={draft.briefing ?? ''} onChange={(e) => set('briefing', e.target.value)} rows={4} placeholder="Objetivo, mensagem principal, público, CTA…" /></Field>
              <Field label="Roteiro"><Textarea value={draft.roteiro ?? ''} onChange={(e) => set('roteiro', e.target.value)} rows={10} placeholder={'GANCHO (0-3s)\n\nDESENVOLVIMENTO\n\nCTA'} className="font-mono text-[13px]" /></Field>
              <Referencias refs={draft.referencias} onChange={(r) => set('referencias', r)} />
            </TabsContent>

            {/* ===== PUBLICAÇÃO */}
            <TabsContent value="publicacao">
              <PainelPublicacao c={c} contas={contas ?? []} />
            </TabsContent>

            {/* ===== COMENTÁRIOS */}
            <TabsContent value="comentarios">
              <Comentarios conteudoId={c.id} perfilId={c.perfil_id} />
            </TabsContent>
          </Tabs>
        </div>

        {/* ---------------- coluna de preview */}
        <aside className="hidden min-h-0 overflow-y-auto border-l border-line bg-surface/40 px-6 py-6 lg:block">
          <div className="mb-4 flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-ink-muted">Preview · Instagram</span>
            <Badge cor="#E1306C">{FORMATOS.find((f) => f.id === c.formato)?.nome}</Badge>
          </div>
          <PreviewInstagram
            formato={c.formato}
            midias={midias.map((m) => ({ tipo: m.tipo, url: m.url_publica, thumbnail_url: m.thumbnail_url }))}
            copy={draft.copy ?? ''}
            conta={{ username: contaIG?.username ?? perfil?.slug ?? 'perfil', avatar_url: contaIG?.avatar_url ?? perfil?.avatar_url }}
            dataLabel={c.data_publicacao ? fmtDiaHora(c.data_publicacao) : undefined}
          />
          <div className="mt-6 space-y-2">
            {validacoes.length === 0 ? (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/5 px-3 py-2 text-xs text-emerald-400">
                <CheckCircle2 className="h-4 w-4" /> Pronto para publicar no Instagram
              </div>
            ) : validacoes.map((v, i) => (
              <div key={i} className={cn('flex items-start gap-2 rounded-lg border px-3 py-2 text-xs',
                v.tipo === 'erro' ? 'border-red-500/20 bg-red-500/5 text-red-300' : 'border-yellow-500/20 bg-yellow-500/5 text-yellow-300')}>
                {v.tipo === 'erro' ? <XCircle className="mt-px h-4 w-4 shrink-0" /> : <AlertTriangle className="mt-px h-4 w-4 shrink-0" />}
                {v.msg}
              </div>
            ))}
            {destinos.length === 0 && (
              <div className="flex items-start gap-2 rounded-lg border border-yellow-500/20 bg-yellow-500/5 px-3 py-2 text-xs text-yellow-300">
                <AlertTriangle className="mt-px h-4 w-4 shrink-0" /> Nenhuma conta selecionada na aba Publicação
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  )
}

/* ================================================================ etapa */
function EtapaSelect({ etapa, onChange }: { etapa: Conteudo['etapa']; onChange: (e: Conteudo['etapa']) => void }) {
  const atual = ETAPA[etapa]
  return (
    <Dropdown>
      <DropdownTrigger asChild>
        <button className="flex h-9 items-center gap-2 rounded-lg border px-3 text-sm font-semibold"
          style={{ borderColor: `${atual.cor}55`, background: `${atual.cor}14`, color: atual.cor }}>
          <span className="h-2 w-2 rounded-full" style={{ background: atual.cor }} /> {atual.nome}
        </button>
      </DropdownTrigger>
      <DropdownContent>
        {ETAPAS.filter((e) => e.id !== 'agendado' && e.id !== 'publicado').map((e) => (
          <DropdownItem key={e.id} onSelect={() => onChange(e.id)}>
            <span className="h-2 w-2 rounded-full" style={{ background: e.cor }} /> {e.nome}
          </DropdownItem>
        ))}
      </DropdownContent>
    </Dropdown>
  )
}

/* ================================================================ mídias */
function MidiasEditor({ c, midias, onChange }: { c: Conteudo; midias: Midia[]; onChange: () => void }) {
  const [enviando, setEnviando] = useState<string[]>([])
  const [arrastando, setArrastando] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const aceita = c.formato === 'reels' ? 'video/*' : c.formato === 'post' ? 'image/*' : 'image/*,video/*'

  async function enviar(files: FileList | File[]) {
    const lista = Array.from(files)
    setEnviando(lista.map((f) => f.name))
    let ordem = midias.length
    for (const f of lista) {
      try { await enviarMidia(f, c.perfil_id, c.id, ordem++) } catch (e) { toast.error((e as Error).message) }
      setEnviando((x) => x.filter((n) => n !== f.name))
      onChange()
    }
  }
  async function mover(i: number, dir: -1 | 1) {
    const ids = midias.map((m) => m.id)
    const j = i + dir
    if (j < 0 || j >= ids.length) return
    ;[ids[i], ids[j]] = [ids[j]!, ids[i]!]
    await reordenarMidias(ids)
    onChange()
  }

  return (
    <div>
      <span className="label">Mídias</span>
      <div
        onDragOver={(e) => { e.preventDefault(); setArrastando(true) }}
        onDragLeave={() => setArrastando(false)}
        onDrop={(e) => { e.preventDefault(); setArrastando(false); enviar(e.dataTransfer.files) }}
        className={cn('rounded-xl border border-dashed p-3 transition', arrastando ? 'border-azul-brand bg-azul-brand/5' : 'border-line-strong')}
      >
        <div className="flex flex-wrap gap-3">
          {midias.map((m, i) => (
            <div key={m.id} className="group relative h-40 w-[90px] overflow-hidden rounded-lg border border-line bg-surface-3">
              {m.tipo === 'video'
                ? <video src={m.url_publica} poster={m.thumbnail_url ?? undefined} className="h-full w-full object-cover" muted />
                : <img src={m.url_publica} alt="" className="h-full w-full object-cover" />}
              <span className="absolute left-1 top-1 rounded bg-black/70 px-1 text-[10px] font-bold">{i + 1}</span>
              {m.tipo === 'video' && <Film className="absolute right-1 top-1 h-3.5 w-3.5 drop-shadow" />}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent px-1.5 pb-1 pt-4 text-[9px] text-white/80">
                {m.largura && m.altura ? `${m.largura}×${m.altura}` : ''} {m.duracao_seg ? `· ${Math.round(m.duracao_seg)}s` : ''}<br />{tamanhoLegivel(m.tamanho_bytes)}
              </div>
              <div className="absolute inset-0 flex items-center justify-center gap-1 bg-black/60 opacity-0 transition group-hover:opacity-100">
                <button type="button" onClick={() => mover(i, -1)} className="rounded bg-surface-3 p-1"><ArrowLeft className="h-3.5 w-3.5" /></button>
                <button type="button" onClick={async () => { if (confirm('Remover mídia?')) { await removerMidia(m); onChange() } }} className="rounded bg-red-500/80 p-1"><Trash2 className="h-3.5 w-3.5" /></button>
                <button type="button" onClick={() => mover(i, 1)} className="rounded bg-surface-3 p-1"><ArrowRight className="h-3.5 w-3.5" /></button>
              </div>
            </div>
          ))}
          {enviando.map((n) => (
            <div key={n} className="flex h-40 w-[90px] flex-col items-center justify-center gap-2 rounded-lg border border-line bg-surface-3 p-2 text-center">
              <Spinner className="h-5 w-5" />
              <span className="line-clamp-2 break-all text-[9px] text-ink-faint">{n}</span>
            </div>
          ))}
          <button type="button" onClick={() => inputRef.current?.click()}
            className="flex h-40 w-[90px] flex-col items-center justify-center gap-2 rounded-lg border border-line bg-surface-2 text-ink-muted transition hover:border-azul-brand/50 hover:text-ink">
            <Upload className="h-5 w-5" />
            <span className="text-[11px] font-semibold">Enviar</span>
          </button>
        </div>
        <p className="mt-3 text-xs text-ink-faint">
          Arraste arquivos aqui. {c.formato === 'reels' ? 'Vídeo vertical 9:16, MP4.' : c.formato === 'carrossel' ? 'De 2 a 10 imagens ou vídeos, use as setas para ordenar.' : c.formato === 'story' ? 'Imagem ou vídeo 9:16.' : 'Imagem 4:5 ou 1:1 (convertida para JPEG automaticamente).'}
        </p>
        <input ref={inputRef} type="file" hidden multiple={c.formato === 'carrossel'} accept={aceita}
          onChange={(e) => { if (e.target.files) enviar(e.target.files); e.target.value = '' }} />
      </div>
    </div>
  )
}

/* ================================================================ referências */
function Referencias({ refs, onChange }: { refs: { url: string; titulo?: string }[]; onChange: (r: { url: string; titulo?: string }[]) => void }) {
  const [url, setUrl] = useState('')
  return (
    <div>
      <span className="label">Referências</span>
      <div className="space-y-2">
        {refs.map((r, i) => (
          <div key={i} className="flex items-center gap-2 rounded-lg border border-line bg-surface-2 px-3 py-2 text-sm">
            <Link2 className="h-4 w-4 shrink-0 text-ink-faint" />
            <a href={r.url} target="_blank" rel="noreferrer" className="flex-1 truncate text-azul-brand hover:underline">{r.titulo || r.url}</a>
            <button type="button" onClick={() => onChange(refs.filter((_, j) => j !== i))}><X className="h-4 w-4 text-ink-muted" /></button>
          </div>
        ))}
        <div className="flex gap-2">
          <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Cole o link de um vídeo ou post de referência" />
          <Button type="button" variant="secondary" onClick={() => { if (url.trim()) { onChange([...refs, { url: url.trim() }]); setUrl('') } }}>Adicionar</Button>
        </div>
      </div>
    </div>
  )
}

/* ================================================================ publicação */
function PainelPublicacao({ c, contas }: { c: Conteudo; contas: { id: string; rede: string; username: string | null; avatar_url: string | null; status: string }[] }) {
  const qc = useQueryClient()
  const [pubs, setPubs] = useState<Publicacao[]>([])
  const [ocupado, setOcupado] = useState(false)
  const destinos = c.studio_conteudo_destinos ?? []

  async function carregarPubs() {
    const { data } = await supabase.from('studio_publicacoes').select('*').eq('conteudo_id', c.id).order('created_at', { ascending: false })
    setPubs((data as Publicacao[]) ?? [])
  }
  useEffect(() => { carregarPubs() }, [c.id, c.etapa])
  const recarregar = () => { qc.invalidateQueries({ queryKey: ['conteudo', c.id] }); qc.invalidateQueries({ queryKey: ['conteudos'] }); carregarPubs() }

  async function alternarConta(contaId: string, rede: string, marcado: boolean) {
    if (marcado) await supabase.from('studio_conteudo_destinos').insert({ conteudo_id: c.id, conta_id: contaId, rede, formato: c.formato })
    else await supabase.from('studio_conteudo_destinos').delete().eq('conteudo_id', c.id).eq('conta_id', contaId)
    recarregar()
  }
  async function opcao(destinoId: string, opcoes: Record<string, unknown>) {
    await supabase.from('studio_conteudo_destinos').update({ opcoes }).eq('id', destinoId)
    recarregar()
  }

  const erros = errosParaAgendar(c)
  async function executar(fn: () => Promise<void>, msg: string) {
    setOcupado(true)
    try { await fn(); toast.success(msg); recarregar() } catch (e) { toast.error((e as Error).message) } finally { setOcupado(false) }
  }

  return (
    <div className="space-y-7">
      <div>
        <span className="label">Publicar em</span>
        {contas.length === 0 && (
          <div className="rounded-xl border border-dashed border-line-strong p-5 text-center text-sm text-ink-muted">
            Este perfil ainda não tem conta conectada. Conecte o Instagram na página do perfil.
          </div>
        )}
        <div className="space-y-3">
          {contas.map((ct) => {
            const d = destinos.find((x) => x.conta_id === ct.id)
            const rede = REDES[ct.rede as keyof typeof REDES]
            const op = (d?.opcoes ?? {}) as { share_to_feed?: boolean; thumb_offset?: number; location_id?: string; collaborators?: string[] }
            return (
              <div key={ct.id} className={cn('rounded-xl border p-4 transition', d ? 'border-azul-brand/40 bg-azul-brand/[0.04]' : 'border-line bg-surface-2')}>
                <label className="flex cursor-pointer items-center gap-3">
                  <input type="checkbox" checked={!!d} onChange={(e) => alternarConta(ct.id, ct.rede, e.target.checked)} className="h-4 w-4 accent-[#3B9FFE]" />
                  <Avatar src={ct.avatar_url} nome={ct.username} size={30} />
                  <div className="flex-1">
                    <div className="text-sm font-semibold">@{ct.username}</div>
                    <div className="text-xs text-ink-muted">{rede.nome}</div>
                  </div>
                  {ct.status !== 'conectada' && <Badge cor="#F87171">{ct.status}</Badge>}
                </label>
                {d && ct.rede === 'instagram' && (
                  <div className="mt-4 grid gap-4 border-t border-line pt-4 sm:grid-cols-2">
                    {c.formato === 'reels' && (
                      <>
                        <div className="sm:col-span-2"><Switch checked={op.share_to_feed !== false} onChange={(v) => opcao(d.id, { ...op, share_to_feed: v })} label="Mostrar o Reels também no feed" /></div>
                        <Field label="Capa do Reels (segundo do vídeo)" hint="Frame usado como capa">
                          <Input type="number" min={0} step={0.5} defaultValue={op.thumb_offset != null ? op.thumb_offset / 1000 : ''}
                            onBlur={(e) => opcao(d.id, { ...op, thumb_offset: e.target.value ? Math.round(Number(e.target.value) * 1000) : undefined })} />
                        </Field>
                      </>
                    )}
                    {c.formato !== 'story' && (
                      <Field label="Colaboradores" hint="Até 3 @, separados por vírgula">
                        <Input defaultValue={(op.collaborators ?? []).join(', ')} placeholder="@artista, @marca"
                          onBlur={(e) => opcao(d.id, { ...op, collaborators: e.target.value.split(',').map((s) => s.trim().replace(/^@/, '')).filter(Boolean).slice(0, 3) })} />
                      </Field>
                    )}
                    {c.formato !== 'story' && (
                      <Field label="ID da localização (opcional)" hint="ID de página do Facebook com endereço">
                        <Input defaultValue={op.location_id ?? ''} onBlur={(e) => opcao(d.id, { ...op, location_id: e.target.value.trim() || undefined })} />
                      </Field>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
        {contas.some((x) => !REDES[x.rede as keyof typeof REDES]?.disponivel) && null}
      </div>

      <div className="rounded-xl border border-line bg-surface-2 p-4">
        <Switch checked={c.publicacao_manual} onChange={async (v) => {
          await supabase.from('studio_conteudos').update({ publicacao_manual: v }).eq('id', c.id); recarregar()
        }} label="Publicação manual" />
        <p className="mt-2 text-xs leading-relaxed text-ink-muted">
          Use quando o post precisar de música em alta da biblioteca do Instagram ou de stickers. No horário, o responsável recebe uma notificação com a mídia e a copy prontas, em vez da publicação automática.
        </p>
      </div>

      <div className="rounded-xl border border-line p-4">
        <div className="mb-3 flex items-center gap-2 text-sm font-semibold"><Clock className="h-4 w-4 text-azul-brand" /> {fmtDiaHora(c.data_publicacao)}</div>
        {erros.length > 0 && c.etapa !== 'agendado' && (
          <ul className="mb-4 space-y-1 text-xs text-yellow-300">{erros.map((e) => <li key={e}>• {e}</li>)}</ul>
        )}
        <div className="flex flex-wrap gap-2">
          {c.etapa !== 'agendado' && c.etapa !== 'publicado' && (
            <>
              <Button loading={ocupado} disabled={erros.length > 0} onClick={() => executar(() => agendarConteudo(c), 'Conteúdo agendado')}>
                <Calendar className="h-4 w-4" /> Agendar publicação
              </Button>
              <Button variant="secondary" loading={ocupado} disabled={erros.filter((e) => !e.startsWith('Defina a data')).length > 0}
                onClick={() => confirm('Publicar agora no Instagram?') && executar(() => agendarConteudo(c, true), 'Enviado para publicação')}>
                <Send className="h-4 w-4" /> Publicar agora
              </Button>
            </>
          )}
          {c.etapa === 'agendado' && (
            <Button variant="danger" loading={ocupado} onClick={() => executar(() => cancelarAgendamento(c), 'Agendamento cancelado')}>Cancelar agendamento</Button>
          )}
        </div>
        {c.etapa !== 'aprovado' && c.etapa !== 'agendado' && c.etapa !== 'publicado' && erros.length === 0 && (
          <p className="mt-3 text-xs text-ink-faint">Dica: envie para aprovação do cliente antes de agendar.</p>
        )}
      </div>

      {pubs.length > 0 && (
        <div>
          <span className="label">Histórico</span>
          <div className="space-y-2">
            {pubs.map((p) => (
              <div key={p.id} className="flex items-center gap-3 rounded-lg border border-line bg-surface-2 px-3 py-2.5 text-sm">
                <Badge cor={STATUS_PUBLICACAO[p.status].cor}>{STATUS_PUBLICACAO[p.status].nome}</Badge>
                <span className="text-ink-muted">{fmtDiaHora(p.publicado_em ?? p.agendado_para)}</span>
                {p.erro && <span className="flex-1 truncate text-xs text-red-300" title={p.erro}>{p.erro}</span>}
                <span className="flex-1" />
                {p.permalink && <a href={p.permalink} target="_blank" rel="noreferrer" className="text-xs font-semibold text-azul-brand hover:underline">Ver post</a>}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

/* ================================================================ comentários */
export function Comentarios({ conteudoId, demandaId, perfilId }: { conteudoId?: string; demandaId?: string; perfilId?: string | null }) {
  const { data } = useComentarios({ conteudoId, demandaId })
  const { data: membros } = useMembros()
  const { session } = useAuth()
  const [texto, setTexto] = useState('')
  const [enviando, setEnviando] = useState(false)
  async function enviar() {
    if (!texto.trim()) return
    setEnviando(true)
    await supabase.from('studio_comentarios').insert({ conteudo_id: conteudoId ?? null, demanda_id: demandaId ?? null, autor_id: session?.user.id, texto: texto.trim() })
    setTexto(''); setEnviando(false)
  }
  return (
    <div>
      <div className="space-y-4">
        {!data?.length && <p className="py-8 text-center text-sm text-ink-muted">Sem comentários ainda.</p>}
        {data?.map((cm) => {
          const autor = membros?.find((m) => m.user_id === cm.autor_id)
          return (
            <div key={cm.id} className="flex gap-3">
              <Avatar src={autor?.avatar_url} nome={autor?.nome ?? cm.autor_externo} size={32} cor={cm.autor_externo ? '#FACC15' : undefined} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-sm">
                  <span className="font-semibold">{autor?.nome ?? cm.autor_externo}</span>
                  {cm.autor_externo && <Badge cor="#FACC15"><Star className="h-3 w-3" />Cliente</Badge>}
                  <span className="text-xs text-ink-faint">{fmtRelativo(cm.created_at)}</span>
                </div>
                <p className="mt-1 whitespace-pre-wrap rounded-lg rounded-tl-none bg-surface-2 px-3 py-2 text-sm">{cm.texto}</p>
              </div>
            </div>
          )
        })}
      </div>
      <div className="mt-5 flex gap-2">
        <Textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={2} placeholder="Escreva um comentário…"
          onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) enviar() }} className="min-h-[44px]" />
        <Button onClick={enviar} loading={enviando} size="icon" className="h-11 w-11"><Send className="h-4 w-4" /></Button>
      </div>
    </div>
  )
}
