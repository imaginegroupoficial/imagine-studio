import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { toast } from 'sonner'
import { CalendarDays, CheckCheck, BarChart3, Kanban } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/hooks/useAuth'
import { Button, Field, Input } from '@/components/ui'

export default function Login() {
  const { session } = useAuth()
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [carregando, setCarregando] = useState(false)
  if (session) return <Navigate to="/" replace />

  async function entrar(e: React.FormEvent) {
    e.preventDefault()
    setCarregando(true)
    const { error } = await supabase.auth.signInWithPassword({ email, password: senha })
    setCarregando(false)
    if (error) toast.error('E-mail ou senha inválidos')
  }
  async function esqueci() {
    if (!email) return toast.error('Digite seu e-mail primeiro')
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: location.origin })
    if (error) toast.error(error.message); else toast.success('Enviamos um link para redefinir a senha')
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <div className="relative hidden overflow-hidden border-r border-line lg:block">
        <div className="absolute inset-0 bg-[radial-gradient(800px_500px_at_20%_10%,rgba(0,212,255,.18),transparent_60%),radial-gradient(700px_500px_at_90%_90%,rgba(120,97,254,.22),transparent_60%)]" />
        <div className="absolute inset-0 opacity-[0.07]" style={{ backgroundImage: 'linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)', backgroundSize: '48px 48px' }} />
        <div className="relative flex h-full flex-col justify-between p-14">
          <img src="/logo-studio.png" alt="Imagine Studio" className="h-10 w-auto self-start" />
          <div>
            <h1 className="max-w-lg text-5xl font-semibold leading-[1.08]">
              Todo o social media da Imagine em <span className="text-brand">um só lugar.</span>
            </h1>
            <p className="mt-5 max-w-md text-ink-muted">Planejamento, produção, aprovação, publicação e métricas dos perfis, do roteiro ao post no ar.</p>
            <div className="mt-10 grid max-w-lg grid-cols-2 gap-3">
              {[
                { i: Kanban, t: 'Fluxo de produção' }, { i: CalendarDays, t: 'Calendário editorial' },
                { i: CheckCheck, t: 'Aprovação por link' }, { i: BarChart3, t: 'Métricas do perfil' },
              ].map(({ i: I, t }) => (
                <div key={t} className="flex items-center gap-3 rounded-xl border border-line bg-surface/60 px-4 py-3 text-sm backdrop-blur">
                  <I className="h-4 w-4 text-cyan-brand" /> {t}
                </div>
              ))}
            </div>
          </div>
          <span className="text-xs text-ink-faint">© {new Date().getFullYear()} Imagine Group</span>
        </div>
      </div>
      <div className="flex items-center justify-center px-6 py-12">
        <form onSubmit={entrar} className="w-full max-w-sm">
          <img src="/logo-studio.png" alt="Imagine Studio" className="mb-10 h-9 w-auto lg:hidden" />
          <h2 className="text-2xl font-semibold">Entrar</h2>
          <p className="mt-1 text-sm text-ink-muted">Use o acesso da equipe Imagine.</p>
          <div className="mt-8 space-y-4">
            <Field label="E-mail"><Input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></Field>
            <Field label="Senha"><Input type="password" autoComplete="current-password" value={senha} onChange={(e) => setSenha(e.target.value)} required /></Field>
          </div>
          <Button type="submit" size="lg" loading={carregando} className="mt-6 w-full">Entrar</Button>
          <button type="button" onClick={esqueci} className="mt-4 w-full text-center text-xs font-semibold text-ink-muted hover:text-ink">Esqueci minha senha</button>
        </form>
      </div>
    </div>
  )
}
