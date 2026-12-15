import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { useQueryClient } from '@tanstack/react-query'
import { Camera, KeyRound, UserRound } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { supabase } from '@/lib/supabase'
import { PAPEIS } from '@/lib/constants'
import { Avatar, Badge, Button, Card, CardHeader, Field, Input, PageHeader } from '@/components/ui'

export default function MinhaConta() {
  const { membro, session, recarregar } = useAuth()
  const qc = useQueryClient()
  const [nome, setNome] = useState(membro?.nome ?? '')
  const [salvandoNome, setSalvandoNome] = useState(false)
  const [senha, setSenha] = useState('')
  const [confirma, setConfirma] = useState('')
  const [salvandoSenha, setSalvandoSenha] = useState(false)
  const fotoRef = useRef<HTMLInputElement>(null)
  const temporaria = !!session?.user.user_metadata?.senha_temporaria

  async function salvarNome() {
    if (!nome.trim() || !membro) return
    setSalvandoNome(true)
    const { error } = await supabase.from('studio_membros').update({ nome: nome.trim() }).eq('user_id', membro.user_id)
    setSalvandoNome(false)
    if (error) return toast.error(error.message)
    toast.success('Nome atualizado')
    await recarregar(); qc.invalidateQueries({ queryKey: ['membros'] })
  }

  async function enviarFoto(f: File) {
    if (!membro) return
    const path = `membros/${membro.user_id}/avatar-${Date.now()}.${f.name.split('.').pop()}`
    const { error } = await supabase.storage.from('studio-midias').upload(path, f, { contentType: f.type })
    if (error) return toast.error(error.message)
    const url = supabase.storage.from('studio-midias').getPublicUrl(path).data.publicUrl
    await supabase.from('studio_membros').update({ avatar_url: url }).eq('user_id', membro.user_id)
    toast.success('Foto atualizada')
    await recarregar(); qc.invalidateQueries({ queryKey: ['membros'] })
  }

  async function trocarSenha(e: React.FormEvent) {
    e.preventDefault()
    if (senha.length < 8) return toast.error('A senha precisa ter pelo menos 8 caracteres')
    if (senha !== confirma) return toast.error('As senhas não conferem')
    setSalvandoSenha(true)
    const { error } = await supabase.auth.updateUser({ password: senha, data: { senha_temporaria: false } })
    setSalvandoSenha(false)
    if (error) return toast.error(error.message.includes('different') ? 'Use uma senha diferente da atual' : error.message)
    setSenha(''); setConfirma('')
    toast.success('Senha alterada')
  }

  return (
    <>
      <PageHeader eyebrow="Conta" title="Minha conta" subtitle={session?.user.email} />
      <div className="grid max-w-4xl gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title={<span className="flex items-center gap-2"><UserRound className="h-4 w-4 text-azul-brand" />Perfil</span>} />
          <div className="space-y-5 p-5">
            <div className="flex items-center gap-4">
              <button onClick={() => fotoRef.current?.click()} className="group relative rounded-full">
                <Avatar src={membro?.avatar_url} nome={membro?.nome} size={72} />
                <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/60 opacity-0 transition group-hover:opacity-100"><Camera className="h-5 w-5" /></span>
                <input ref={fotoRef} type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && enviarFoto(e.target.files[0])} />
              </button>
              <div>
                <div className="font-semibold">{membro?.nome}</div>
                <Badge cor="#3B9FFE" className="mt-1">{PAPEIS.find((p) => p.id === membro?.papel)?.nome}</Badge>
              </div>
            </div>
            <Field label="Nome"><Input value={nome} onChange={(e) => setNome(e.target.value)} /></Field>
            <Button onClick={salvarNome} loading={salvandoNome} disabled={nome.trim() === membro?.nome}>Salvar nome</Button>
          </div>
        </Card>

        <Card>
          <CardHeader title={<span className="flex items-center gap-2"><KeyRound className="h-4 w-4 text-azul-brand" />Senha</span>}
            subtitle={temporaria ? 'Você está usando uma senha temporária. Defina a sua.' : 'Troque sua senha de acesso'} />
          <form onSubmit={trocarSenha} className="space-y-4 p-5">
            <Field label="Nova senha" hint="Mínimo de 8 caracteres"><Input type="password" autoComplete="new-password" value={senha} onChange={(e) => setSenha(e.target.value)} /></Field>
            <Field label="Confirmar nova senha"><Input type="password" autoComplete="new-password" value={confirma} onChange={(e) => setConfirma(e.target.value)} /></Field>
            <Button type="submit" loading={salvandoSenha} disabled={!senha || !confirma}>Alterar senha</Button>
          </form>
        </Card>
      </div>
    </>
  )
}
