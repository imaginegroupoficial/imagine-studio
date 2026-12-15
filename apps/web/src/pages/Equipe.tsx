import { useState } from 'react'
import { toast } from 'sonner'
import { useQueryClient } from '@tanstack/react-query'
import { Copy, Plus, Users } from 'lucide-react'
import { useDemandas, useConteudos, useMembros } from '@/hooks/queries'
import { useAuth } from '@/hooks/useAuth'
import { api, supabase } from '@/lib/supabase'
import { PAPEIS } from '@/lib/constants'
import type { Papel } from '@/lib/types'
import { Avatar, Badge, Button, Card, Dialog, Field, Input, PageHeader, Select, Switch } from '@/components/ui'

export default function Equipe() {
  const { data: membros } = useMembros()
  const { data: demandas } = useDemandas()
  const { data: conteudos } = useConteudos()
  const { membro } = useAuth()
  const admin = membro?.papel === 'admin' || membro?.papel === 'gestor'
  const qc = useQueryClient()
  const [convidar, setConvidar] = useState(false)

  async function upd(uid: string, patch: Record<string, unknown>) {
    const { error } = await supabase.from('studio_membros').update(patch).eq('user_id', uid)
    if (error) toast.error(error.message); else qc.invalidateQueries({ queryKey: ['membros'] })
  }

  return (
    <>
      <PageHeader eyebrow="Gestão" title="Equipe" subtitle="Quem tem acesso ao Imagine Studio e o que cada um tem em mãos agora."
        actions={admin && <Button onClick={() => setConvidar(true)}><Plus className="h-4 w-4" />Adicionar pessoa</Button>} />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {membros?.map((m) => {
          const dAbertas = demandas?.filter((d) => d.responsavel_id === m.user_id && d.status !== 'concluida').length ?? 0
          const cAbertos = conteudos?.filter((c) => c.responsavel_id === m.user_id && !['publicado', 'agendado', 'arquivado'].includes(c.etapa)).length ?? 0
          return (
            <Card key={m.user_id} className={`p-5 ${!m.ativo ? 'opacity-50' : ''}`}>
              <div className="flex items-center gap-3">
                <Avatar src={m.avatar_url} nome={m.nome} size={46} />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold">{m.nome}</div>
                  <div className="truncate text-xs text-ink-muted">{m.email}</div>
                </div>
                <Badge cor={m.papel === 'admin' ? '#7861FE' : '#3B9FFE'}>{PAPEIS.find((p) => p.id === m.papel)?.nome}</Badge>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2 text-center">
                <div className="rounded-lg bg-surface-2 py-2"><div className="font-display text-xl font-semibold">{cAbertos}</div><div className="text-[10px] uppercase tracking-wider text-ink-faint">Conteúdos</div></div>
                <div className="rounded-lg bg-surface-2 py-2"><div className="font-display text-xl font-semibold">{dAbertas}</div><div className="text-[10px] uppercase tracking-wider text-ink-faint">Demandas</div></div>
              </div>
              {admin && m.user_id !== membro?.user_id && (
                <div className="mt-4 flex items-center gap-3 border-t border-line pt-4">
                  <Select value={m.papel} onChange={(e) => upd(m.user_id, { papel: e.target.value })} className="h-9 flex-1">
                    {PAPEIS.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
                  </Select>
                  <Switch checked={m.ativo} onChange={(v) => upd(m.user_id, { ativo: v })} label="Ativo" />
                </div>
              )}
            </Card>
          )
        })}
      </div>
      {convidar && <Convidar onClose={() => setConvidar(false)} />}
      {!membros?.length && <Card className="p-10 text-center text-ink-muted"><Users className="mx-auto mb-3 h-8 w-8" />Nenhum membro</Card>}
    </>
  )
}

function Convidar({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient()
  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  const [papel, setPapel] = useState<Papel>('social')
  const [enviando, setEnviando] = useState(false)
  const [senha, setSenha] = useState<string | null>(null)
  async function enviar() {
    setEnviando(true)
    try {
      const r = await api<{ senha_temporaria?: string }>('/equipe', { method: 'POST', body: JSON.stringify({ nome, email, papel }) })
      qc.invalidateQueries({ queryKey: ['membros'] })
      if (r.senha_temporaria) setSenha(r.senha_temporaria); else { toast.success('Pessoa adicionada'); onClose() }
    } catch (e) { toast.error((e as Error).message) } finally { setEnviando(false) }
  }
  if (senha) {
    return (
      <Dialog open onOpenChange={(v) => !v && onClose()} title="Acesso criado" description="Envie estes dados para a pessoa. Ela pode trocar a senha depois pelo “Esqueci minha senha”.">
        <div className="space-y-2 rounded-xl border border-line bg-surface-2 p-4 font-mono text-sm">
          <div>{location.origin}</div><div>{email}</div><div>{senha}</div>
        </div>
        <Button className="mt-4 w-full" variant="secondary" onClick={() => { navigator.clipboard.writeText(`Imagine Studio\n${location.origin}\nE-mail: ${email}\nSenha: ${senha}`); toast.success('Copiado') }}><Copy className="h-4 w-4" />Copiar acesso</Button>
      </Dialog>
    )
  }
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()} title="Adicionar pessoa à equipe" description="Se o e-mail já tiver conta no banco da Imagine, ela só ganha acesso ao Studio."
      footer={<><Button variant="ghost" onClick={onClose}>Cancelar</Button><Button onClick={enviar} loading={enviando} disabled={!nome || !email}>Adicionar</Button></>}>
      <div className="space-y-4">
        <Field label="Nome"><Input value={nome} onChange={(e) => setNome(e.target.value)} /></Field>
        <Field label="E-mail"><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Field label="Função"><Select value={papel} onChange={(e) => setPapel(e.target.value as Papel)}>{PAPEIS.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</Select></Field>
      </div>
    </Dialog>
  )
}
