import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import type { Membro } from '@/lib/types'

interface AuthCtx {
  session: Session | null
  membro: Membro | null
  carregando: boolean
  semAcesso: boolean
  sair: () => Promise<void>
  recarregar: () => Promise<void>
}

const Ctx = createContext<AuthCtx>(null as unknown as AuthCtx)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [membro, setMembro] = useState<Membro | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [semAcesso, setSemAcesso] = useState(false)

  async function carregarMembro(s: Session | null) {
    if (!s) { setMembro(null); setSemAcesso(false); return }
    const { data } = await supabase.from('studio_membros').select('*').eq('user_id', s.user.id).maybeSingle()
    setMembro((data as Membro) ?? null)
    setSemAcesso(!data || !(data as Membro).ativo)
  }

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session)
      await carregarMembro(data.session)
      setCarregando(false)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      setSession(s)
      carregarMembro(s)
    })
    return () => sub.subscription.unsubscribe()
  }, [])

  return (
    <Ctx.Provider value={{
      session, membro, carregando, semAcesso,
      sair: async () => { await supabase.auth.signOut() },
      recarregar: () => carregarMembro(session),
    }}>
      {children}
    </Ctx.Provider>
  )
}

export const useAuth = () => useContext(Ctx)
