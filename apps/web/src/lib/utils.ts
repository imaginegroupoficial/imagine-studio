import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
import { format, formatDistanceToNow, isToday, isTomorrow, isYesterday } from 'date-fns'
import { ptBR } from 'date-fns/locale'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export const fmt = (d: string | Date | null | undefined, pattern = "dd 'de' MMM") =>
  d ? format(new Date(d), pattern, { locale: ptBR }) : '—'

export const fmtRelativo = (d: string | Date) =>
  formatDistanceToNow(new Date(d), { locale: ptBR, addSuffix: true })

export function fmtDiaHora(d: string | null | undefined) {
  if (!d) return 'Sem data'
  const dt = new Date(d)
  const hora = format(dt, 'HH:mm')
  if (isToday(dt)) return `Hoje, ${hora}`
  if (isTomorrow(dt)) return `Amanhã, ${hora}`
  if (isYesterday(dt)) return `Ontem, ${hora}`
  return format(dt, "EEE, dd MMM 'às' HH:mm", { locale: ptBR })
}

export function compacto(n: number | null | undefined) {
  if (n == null) return '0'
  return new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 }).format(n)
}

export function numero(n: number | null | undefined) {
  return new Intl.NumberFormat('pt-BR').format(n ?? 0)
}

export function pct(atual: number, anterior: number) {
  if (!anterior) return null
  return ((atual - anterior) / anterior) * 100
}

export function iniciais(nome?: string | null) {
  if (!nome) return '?'
  return nome.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join('')
}

export function slugify(s: string) {
  return s
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
}

export function storageSeguro<T>(chave: string, padrao: T): T {
  try {
    const v = localStorage.getItem(chave)
    return v ? (JSON.parse(v) as T) : padrao
  } catch {
    return padrao
  }
}
export function salvarStorage(chave: string, valor: unknown) {
  try { localStorage.setItem(chave, JSON.stringify(valor)) } catch { /* ignore */ }
}

export function extrairHashtags(texto: string) {
  return Array.from(new Set((texto.match(/#[\p{L}\p{N}_]+/gu) || []).map((h) => h.toLowerCase())))
}
