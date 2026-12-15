import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Camera, Instagram, Plus, RefreshCw, Trash2, Unplug } from 'lucide-react'
import { useContas, useLinhas, useMembros, usePerfil, usePerfilMembros } from '@/hooks/queries'
import { usePerfilAtivo } from '@/hooks/usePerfilAtivo'
import { api, supabase } from '@/lib/supabase'
import { CORES_PERFIL } from '@/lib/constants'
import { cn, compacto, fmtRelativo } from '@/lib/utils'
import { REDES_LISTA } from '@/redes/registry'
import type { LinhaEditorial, Perfil } from '@/lib/types'
import {
  Avatar, Badge, Button, Card, CardHeader, Field, Input, PageLoader, Switch, Tabs, TabsContent, TabsList, TabsTrigger, Textarea,
} from '@/components/ui'

export default function PerfilDetalhe() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const { data: p, isLoading } = usePerfil(id)
  const { data: contas } = useContas(id)
  const { setPerfilId } = usePerfilAtivo()
  const ig = contas?.find((c) => c.rede === 'instagram')

  useEffect(() => {
    if (params.get('conectado')) { toast.success('Instagram conectado!'); setParams({}) }
    if (params.get('erro')) { toast.error(`Não foi possível conectar: ${params.get('erro')}`); setParams({}) }
  }, [])

  if (isLoading || !p) return <PageLoader />
  return (
    <>
      <button onClick={() => navigate('/perfis')} className="mb-4 flex items-center gap-1.5 text-sm text-ink-muted hover:text-ink"><ArrowLeft className="h-4 w-4" />Perfis</button>
      <div className="card relative mb-6 overflow-hidden p-6">
        <div className="absolute inset-0 opacity-25" style={{ background: `radial-gradient(600px 200px at 0% 0%, ${p.cor}, transparent)` }} />
        <div className="relative flex flex-wrap items-center gap-5">
          <AvatarUpload perfil={p} src={ig?.avatar_url ?? p.avatar_url} />
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-semibold">{p.nome}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-3 text-sm text-ink-muted">
              {ig ? <span className="flex items-center gap-1.5"><Instagram className="h-4 w-4" />@{ig.username} · {compacto(ig.seguidores)} seguidores</span> : <span>Sem contas conectadas</span>}
              {p.nicho && <Badge cor={p.cor}>{p.nicho}</Badge>}
            </div>
          </div>
          <Button variant="secondary" onClick={() => { setPerfilId(p.id); navigate('/conteudos') }}>Ver conteúdos</Button>
          <Button variant="secondary" onClick={() => { setPerfilId(p.id); navigate('/metricas') }}>Métricas</Button>
        </div>
      </div>
      <Tabs defaultValue={params.get('aba') ?? 'contas'}>
        <TabsList className="mb-6">
          <TabsTrigger value="contas">Contas conectadas</TabsTrigger>
          <TabsTrigger value="linhas">Linhas editoriais</TabsTrigger>
          <TabsTrigger value="info">Informações</TabsTrigger>
          <TabsTrigger value="equipe">Equipe</TabsTrigger>
        </TabsList>
        <TabsContent value="contas"><Contas perfil={p} /></TabsContent>
        <TabsContent value="linhas"><Linhas perfilId={p.id} /></TabsContent>
        <TabsContent value="info"><Info perfil={p} /></TabsContent>
        <TabsContent value="equipe"><EquipePerfil perfilId={p.id} /></TabsContent>
      </Tabs>
    </>
  )
}

function AvatarUpload({ perfil, src }: { perfil: Perfil; src?: string | null }) {
  const ref = useRef<HTMLInputElement>(null)
  const qc = useQueryClient()
  async function enviar(f: File) {
    const path = `perfis/${perfil.id}/avatar-${Date.now()}.${f.name.split('.').pop()}`
    const { error } = await supabase.storage.from('studio-midias').upload(path, f, { contentType: f.type })
    if (error) return toast.error(error.message)
    const url = supabase.storage.from('studio-midias').getPublicUrl(path).data.publicUrl
    await supabase.from('studio_perfis').update({ avatar_url: url }).eq('id', perfil.id)
    qc.invalidateQueries({ queryKey: ['perfil', perfil.id] }); qc.invalidateQueries({ queryKey: ['perfis'] })
  }
  return (
    <button onClick={() => ref.current?.click()} className="group relative rounded-full">
      <Avatar src={src} nome={perfil.nome} cor={perfil.cor} size={80} />
      <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/60 opacity-0 transition group-hover:opacity-100"><Camera className="h-5 w-5" /></span>
      <input ref={ref} type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && enviar(e.target.files[0])} />
    </button>
  )
}

function Contas({ perfil }: { perfil: Perfil }) {
  const { data: contas } = useContas(perfil.id)
  const qc = useQueryClient()
  const [conectando, setConectando] = useState(false)
  const [sinc, setSinc] = useState<string | null>(null)
  async function conectar() {
    setConectando(true)
    try {
      const { url } = await api<{ url: string }>(`/oauth/instagram/inicio?perfil_id=${perfil.id}`)
      window.location.href = url
    } catch (e) { toast.error((e as Error).message); setConectando(false) }
  }
  async function sincronizar(id: string) {
    setSinc(id)
    try { await api(`/contas/${id}/sincronizar`, { method: 'POST' }); toast.success('Sincronizado'); qc.invalidateQueries({ queryKey: ['contas'] }) }
    catch (e) { toast.error((e as Error).message) } finally { setSinc(null) }
  }
  async function desconectar(id: string) {
    if (!confirm('Desconectar esta conta? Os agendamentos dela vão parar de publicar.')) return
    await api(`/contas/${id}`, { method: 'DELETE' }).catch(() => supabase.from('studio_contas_sociais').update({ status: 'desconectada' }).eq('id', id))
    qc.invalidateQueries({ queryKey: ['contas'] })
  }
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {REDES_LISTA.filter((r) => ['instagram', 'tiktok', 'youtube'].includes(r.id)).map((r) => {
        const ct = contas?.find((c) => c.rede === r.id && c.status !== 'desconectada')
        return (
          <Card key={r.id} className={cn('p-5', !r.disponivel && 'opacity-60')}>
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl" style={{ background: `${r.cor}1F` }}>
                {r.id === 'instagram' ? <Instagram className="h-5 w-5" style={{ color: r.cor }} /> : <span className="text-sm font-bold" style={{ color: r.cor }}>{r.nome[0]}</span>}
              </div>
              <div className="flex-1">
                <div className="font-semibold">{r.nome}</div>
                <div className="text-xs text-ink-muted">{r.disponivel ? (ct ? 'Conectado' : 'Não conectado') : 'Em breve'}</div>
              </div>
              {ct && <Badge cor={ct.status === 'conectada' ? '#34D399' : '#F87171'}>{ct.status}</Badge>}
            </div>
            {ct ? (
              <div className="mt-4 space-y-3 border-t border-line pt-4">
                <div className="flex items-center gap-3">
                  <Avatar src={ct.avatar_url} nome={ct.username} size={36} />
                  <div className="min-w-0 flex-1"><div className="truncate text-sm font-semibold">@{ct.username}</div><div className="text-xs text-ink-muted">{compacto(ct.seguidores)} seguidores · {ct.tipo_conta}</div></div>
                </div>
                {ct.ultimo_erro && <p className="rounded-md bg-red-500/10 px-2 py-1.5 text-xs text-red-300">{ct.ultimo_erro}</p>}
                <div className="text-[11px] text-ink-faint">{ct.ultima_sync_em ? `Última sincronização ${fmtRelativo(ct.ultima_sync_em)}` : 'Aguardando primeira sincronização'}</div>
                <div className="flex gap-2">
                  <Button size="sm" variant="secondary" loading={sinc === ct.id} onClick={() => sincronizar(ct.id)}><RefreshCw className="h-3.5 w-3.5" />Sincronizar</Button>
                  {ct.status !== 'conectada' && <Button size="sm" onClick={conectar} loading={conectando}>Reconectar</Button>}
                  <Button size="sm" variant="ghost" onClick={() => desconectar(ct.id)}><Unplug className="h-3.5 w-3.5" />Desconectar</Button>
                </div>
              </div>
            ) : r.disponivel ? (
              <div className="mt-4 border-t border-line pt-4">
                <p className="mb-3 text-xs leading-relaxed text-ink-muted">A conta precisa ser profissional (Empresa ou Criador de conteúdo). O login é feito direto no Instagram.</p>
                <Button className="w-full" onClick={conectar} loading={conectando}><Instagram className="h-4 w-4" />Conectar Instagram</Button>
              </div>
            ) : (
              <p className="mt-4 border-t border-line pt-4 text-xs text-ink-faint">A estrutura já está pronta. O conector entra numa próxima versão.</p>
            )}
          </Card>
        )
      })}
    </div>
  )
}

function Linhas({ perfilId }: { perfilId: string }) {
  const { data } = useLinhas(perfilId)
  const qc = useQueryClient()
  const [nome, setNome] = useState('')
  const inval = () => qc.invalidateQueries({ queryKey: ['linhas'] })
  async function add() {
    if (!nome.trim()) return
    await supabase.from('studio_linhas_editoriais').insert({ perfil_id: perfilId, nome: nome.trim(), cor: CORES_PERFIL[(data?.length ?? 0) % CORES_PERFIL.length], ordem: data?.length ?? 0 })
    setNome(''); inval()
  }
  async function upd(l: LinhaEditorial, patch: Partial<LinhaEditorial>) { await supabase.from('studio_linhas_editoriais').update(patch).eq('id', l.id); inval() }
  return (
    <Card className="max-w-3xl">
      <CardHeader title="Linhas editoriais" subtitle="Pilares de conteúdo do perfil. O peso define a frequência no gerador de cronograma." />
      <div className="space-y-3 p-5">
        {data?.map((l) => (
          <div key={l.id} className="rounded-xl border border-line bg-surface-2 p-3">
            <div className="flex items-center gap-3">
              <input type="color" value={l.cor} onChange={(e) => upd(l, { cor: e.target.value })} className="h-7 w-7 cursor-pointer rounded border-0 bg-transparent" />
              <Input defaultValue={l.nome} onBlur={(e) => e.target.value !== l.nome && upd(l, { nome: e.target.value })} className="h-9 flex-1 font-semibold" />
              <div className="flex items-center gap-1 text-xs text-ink-muted">peso
                <Input type="number" min={1} max={10} defaultValue={l.peso} onBlur={(e) => upd(l, { peso: Number(e.target.value) || 1 })} className="h-9 w-16" />
              </div>
              <button onClick={async () => { if (confirm('Excluir linha?')) { await supabase.from('studio_linhas_editoriais').delete().eq('id', l.id); inval() } }} className="p-1.5 text-ink-faint hover:text-red-400"><Trash2 className="h-4 w-4" /></button>
            </div>
            <Input defaultValue={l.descricao ?? ''} placeholder="Descrição (o que entra nessa linha)" onBlur={(e) => upd(l, { descricao: e.target.value })} className="mt-2 h-9 text-xs" />
          </div>
        ))}
        <form onSubmit={(e) => { e.preventDefault(); add() }} className="flex gap-2">
          <Input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nova linha. Ex.: Bastidores, Lançamentos, Agenda de shows" />
          <Button type="submit" variant="secondary"><Plus className="h-4 w-4" />Adicionar</Button>
        </form>
      </div>
    </Card>
  )
}

function Info({ perfil }: { perfil: Perfil }) {
  const qc = useQueryClient()
  const [p, setP] = useState(perfil)
  const [salvando, setSalvando] = useState(false)
  async function salvar() {
    setSalvando(true)
    const { error } = await supabase.from('studio_perfis').update({
      nome: p.nome, nicho: p.nicho, descricao: p.descricao, tom_de_voz: p.tom_de_voz, publico_alvo: p.publico_alvo,
      hashtags_padrao: p.hashtags_padrao, cor: p.cor, ativo: p.ativo,
    }).eq('id', p.id)
    setSalvando(false)
    if (error) return toast.error(error.message)
    toast.success('Perfil salvo')
    qc.invalidateQueries({ queryKey: ['perfil', p.id] }); qc.invalidateQueries({ queryKey: ['perfis'] })
  }
  return (
    <Card className="max-w-3xl p-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nome"><Input value={p.nome} onChange={(e) => setP({ ...p, nome: e.target.value })} /></Field>
        <Field label="Nicho"><Input value={p.nicho ?? ''} onChange={(e) => setP({ ...p, nicho: e.target.value })} /></Field>
        <Field label="Bio / descrição" className="sm:col-span-2"><Textarea rows={3} value={p.descricao ?? ''} onChange={(e) => setP({ ...p, descricao: e.target.value })} /></Field>
        <Field label="Tom de voz" className="sm:col-span-2"><Textarea rows={3} value={p.tom_de_voz ?? ''} onChange={(e) => setP({ ...p, tom_de_voz: e.target.value })} placeholder="Como o perfil fala: gírias, emojis, formalidade…" /></Field>
        <Field label="Público-alvo" className="sm:col-span-2"><Textarea rows={2} value={p.publico_alvo ?? ''} onChange={(e) => setP({ ...p, publico_alvo: e.target.value })} /></Field>
        <Field label="Hashtags padrão" hint="Separadas por espaço; aparecem como atalho no editor" className="sm:col-span-2">
          <Input defaultValue={p.hashtags_padrao.join(' ')} onBlur={(e) => setP({ ...p, hashtags_padrao: e.target.value.split(/\s+/).filter(Boolean).map((h) => (h.startsWith('#') ? h : `#${h}`)) })} />
        </Field>
        <div className="sm:col-span-2">
          <span className="label">Cor</span>
          <div className="flex gap-2">{CORES_PERFIL.map((c) => <button key={c} type="button" onClick={() => setP({ ...p, cor: c })} className={cn('h-8 w-8 rounded-full', p.cor === c && 'ring-2 ring-white ring-offset-2 ring-offset-surface')} style={{ background: c }} />)}</div>
        </div>
        <div className="sm:col-span-2"><Switch checked={p.ativo} onChange={(v) => setP({ ...p, ativo: v })} label="Perfil ativo" /></div>
      </div>
      <div className="mt-6 flex justify-end"><Button onClick={salvar} loading={salvando}>Salvar alterações</Button></div>
    </Card>
  )
}

function EquipePerfil({ perfilId }: { perfilId: string }) {
  const { data: membros } = useMembros()
  const { data: vinculos } = usePerfilMembros(perfilId)
  const qc = useQueryClient()
  async function alternar(uid: string, on: boolean) {
    if (on) await supabase.from('studio_perfil_membros').insert({ perfil_id: perfilId, user_id: uid })
    else await supabase.from('studio_perfil_membros').delete().eq('perfil_id', perfilId).eq('user_id', uid)
    qc.invalidateQueries({ queryKey: ['perfil-membros', perfilId] })
  }
  return (
    <Card className="max-w-3xl">
      <CardHeader title="Equipe do perfil" subtitle="Quem cuida deste perfil recebe as notificações de aprovação e publicação." />
      <div className="divide-y divide-line">
        {membros?.filter((m) => m.ativo).map((m) => {
          const on = !!vinculos?.some((v) => v.user_id === m.user_id)
          return (
            <div key={m.user_id} className="flex items-center gap-3 px-5 py-3">
              <Avatar src={m.avatar_url} nome={m.nome} size={34} />
              <div className="flex-1"><div className="text-sm font-semibold">{m.nome}</div><div className="text-xs text-ink-muted">{m.email}</div></div>
              <Switch checked={on} onChange={(v) => alternar(m.user_id, v)} />
            </div>
          )
        })}
      </div>
    </Card>
  )
}
