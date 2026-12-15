import { ShieldAlert } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { Button } from '@/components/ui'

export default function SemAcesso() {
  const { sair, session } = useAuth()
  return (
    <div className="flex min-h-screen items-center justify-center px-6">
      <div className="card max-w-md p-8 text-center">
        <ShieldAlert className="mx-auto h-10 w-10 text-yellow-400" />
        <h1 className="mt-4 text-xl font-semibold">Acesso ainda não liberado</h1>
        <p className="mt-2 text-sm text-ink-muted">
          A conta <b className="text-ink">{session?.user.email}</b> existe, mas ainda não faz parte da equipe do Imagine Studio. Peça a um administrador para te adicionar em Equipe.
        </p>
        <Button variant="secondary" className="mt-6" onClick={sair}>Sair</Button>
      </div>
    </div>
  )
}
