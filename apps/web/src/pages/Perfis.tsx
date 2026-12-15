import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { useQueryClient } from '@tanstack/react-query'
import { Instagram, Plus, UsersRound } from 'lucide-react'
import { useContas, useConteudos, usePerfis } from '@/hooks/queries'
import { supabase } from '@/lib/supabase'
import { CORES_PERFIL } from '@/lib/constants'
import { cn, compacto, slugify } from '@/lib/utils'
import { Avatar, Badge, Button, Card, Dialog, EmptyState, Field, Input, PageHeader, PageLoader, Textarea } from '@/components/ui'

export default function Perfis() {
  const { data, isLoading } = usePerfis()
  const { data: contas } = useContas()
  const { data: conteudos } = useConteudos()
  const navigate = useNavigate()
  const [novo, setNovo] = useState(false)

  return (
    <>
      <PageHeader eyebrow="Gestão" title="Perfis" subtitle="Artistas e clientes atendidos pelo time de social media."
        actions={<Button onClick={() => setNovo(true)}><Plus className="h-4 w-4" />Novo perfil</Button>} />
      {isLoading ? <PageLoader /> : !data?.length ? (
        <Card><EmptyState icon={UsersRound} title="Cadastre o primeiro perfil" text="Cada perfil reúne as contas conectadas, linhas editoriais, equipe e todo o conteúdo." action={<Button onClick={() => setNovo(true)}><Plus className="h-4 w-4" />Novo perfil</Button>} /></Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {data.map((p) => {
            const ig = contas?.find((c) => c.perfil_id === p.id && c.rede === 'instagram')
            const cs = conteudos?.filter((c) => c.perfil_id === p.id) ?? []
            const prox = cs.filter((c) => c.data_publicacao && new Date(c.data_publicacao) > new Date() && c.etapa !== 'arquivado').length
            return (
              <button key={p.id} onClick={() => navigate(`/perfis/${p.id}`)} className={cn('card group relative overflow-hidden p-5 text-left transition hover:border-line-strong', !p.ativo && 'opacity-50')}>
                <div className="absolute inset-x-0 top-0 h-20 opacity-30 transition group-hover:opacity-50" style={{ background: `linear-gradient(135deg, ${p.cor}, transparent)` }} />
                <div className="relative">
                  <Avatar src={ig?.avatar_url ?? p.avatar_url} nome={p.nome} cor={p.cor} size={56} className="ring-4 ring-surface" />
                  <h3 className="mt-3 text-lg font-semibold">{p.nome}</h3>
                  <div className="mt-1 flex items-center gap-2 text-sm text-ink-muted">
                    {ig ? <><Instagram className="h-3.5 w-3.5" />@{ig.username}</> : <span className="text-ink-faint">Instagram não conectado</span>}
                  </div>
                  <div className="mt-4 grid grid-cols-3 gap-2 border-t border-line pt-4 text-center">
                    <div><div className="font-display text-lg font-semibold">{compacto(ig?.seguidores)}</div><div className="text-[10px] uppercase tracking-wider text-ink-faint">Seguidores</div></div>
                    <div><div className="font-display text-lg font-semibold">{cs.length}</div><div className="text-[10px] uppercase tracking-wider text-ink-faint">Conteúdos</div></div>
                    <div><div className="font-display text-lg font-semibold">{prox}</div><div className="text-[10px] uppercase tracking-wider text-ink-faint">Próximos</div></div>
                  </div>
                  {ig && ig.status !== 'conectada' && <Badge cor="#F87171" className="mt-3">Reconectar Instagram</Badge>}
                </div>
              </button>
            )
          })}
        </div>
      )}
      {novo && <NovoPerfil onClose={() => setNovo(false)} />}
    </>
  )
}

function NovoPerfil({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const [nome, setNome] = useState('')
  const [nicho, setNicho] = useState('')
  const [descricao, setDescricao] = useState('')
  const [cor, setCor] = useState(CORES_PERFIL[1]!)
  const [salvando, setSalvando] = useState(false)
  async function criar() {
    if (!nome.trim()) return
    setSalvando(true)
    const { data: u } = await supabase.auth.getUser()
    const { data, error } = await supabase.from('studio_perfis').insert({
      nome: nome.trim(), slug: `${slugify(nome)}-${Math.random().toString(36).slice(2, 6)}`, nicho, descricao, cor, created_by: u.user?.id,
      frequencia: { reels: 3, carrossel: 2, post: 1, story: 0 },
    }).select().single()
    setSalvando(false)
    if (error) return toast.error(error.message)
    if (u.user) await supabase.from('studio_perfil_membros').insert({ perfil_id: data.id, user_id: u.user.id })
    qc.invalidateQueries({ queryKey: ['perfis'] })
    navigate(`/perfis/${data.id}`)
  }
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()} title="Novo perfil"
      footer={<><Button variant="ghost" onClick={onClose}>Cancelar</Button><Button onClick={criar} loading={salvando}>Criar perfil</Button></>}>
      <div className="space-y-4">
        <Field label="Nome"><Input autoFocus value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Netto Brito" /></Field>
        <Field label="Nicho"><Input value={nicho} onChange={(e) => setNicho(e.target.value)} placeholder="Ex.: Arrocha, sertanejo, moda feminina" /></Field>
        <Field label="Bio / descrição"><Textarea rows={3} value={descricao} onChange={(e) => setDescricao(e.target.value)} /></Field>
        <div>
          <span className="label">Cor do perfil</span>
          <div className="flex gap-2">{CORES_PERFIL.map((c) => <button key={c} type="button" onClick={() => setCor(c)} className={cn('h-8 w-8 rounded-full transition', cor === c && 'ring-2 ring-white ring-offset-2 ring-offset-surface')} style={{ background: c }} />)}</div>
        </div>
      </div>
    </Dialog>
  )
}
