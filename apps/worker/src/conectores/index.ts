import { instagram } from './instagram.js'
import type { Conector } from './tipos.js'

export const CONECTORES: Record<string, Conector> = {
  instagram,
  // tiktok: tiktok,   ← próximas versões
  // youtube: youtube,
}

export function conector(rede: string): Conector {
  const c = CONECTORES[rede]
  if (!c) throw new Error(`Rede ainda não suportada: ${rede}`)
  return c
}
