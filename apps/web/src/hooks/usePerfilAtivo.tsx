import { createContext, useContext, useState, type ReactNode } from 'react'
import { salvarStorage, storageSeguro } from '@/lib/utils'
import { usePerfis } from './queries'
import type { Perfil } from '@/lib/types'

interface Ctx { perfilId: string | undefined; setPerfilId: (id: string | undefined) => void; perfil: Perfil | undefined }
const C = createContext<Ctx>(null as unknown as Ctx)

export function PerfilAtivoProvider({ children }: { children: ReactNode }) {
  const [perfilId, set] = useState<string | undefined>(() => storageSeguro<string | undefined>('studio:perfil', undefined))
  const { data: perfis } = usePerfis()
  const perfil = perfis?.find((p) => p.id === perfilId)
  const setPerfilId = (id: string | undefined) => { set(id); salvarStorage('studio:perfil', id ?? null) }
  return <C.Provider value={{ perfilId: perfil ? perfilId : undefined, setPerfilId, perfil }}>{children}</C.Provider>
}

export const usePerfilAtivo = () => useContext(C)
