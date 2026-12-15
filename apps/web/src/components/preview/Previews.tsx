import { useEffect, useRef, useState } from 'react'
import {
  Bookmark, Camera, ChevronLeft, ChevronRight, Heart, MessageCircle, MoreHorizontal, Music2, Send, Volume2, VolumeX,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import type { Formato } from '@/lib/types'

export interface PreviewMidia { tipo: 'imagem' | 'video'; url: string; thumbnail_url?: string | null }
export interface PreviewConta { username: string; avatar_url?: string | null; nome?: string | null }
export interface PreviewProps { formato: Formato; midias: PreviewMidia[]; copy: string; conta: PreviewConta; dataLabel?: string }

/* ------------------------------------------------------------ legenda com #hashtags e @menções */
function Legenda({ texto, username, limite = 125, className }: { texto: string; username?: string; limite?: number; className?: string }) {
  const [aberta, setAberta] = useState(false)
  const longo = texto.length > limite || texto.split('\n').length > 2
  const visivel = !aberta && longo ? texto.slice(0, limite).split('\n').slice(0, 2).join('\n') : texto
  const partes = visivel.split(/(#[\p{L}\p{N}_]+|@[\w.]+)/gu)
  return (
    <div className={cn('whitespace-pre-wrap break-words text-[13px] leading-[18px]', className)}>
      {username && <span className="mr-1 font-semibold">{username}</span>}
      {partes.map((p, i) =>
        /^[#@]/.test(p) ? <span key={i} className="text-[#E0F1FF]">{p}</span> : <span key={i}>{p}</span>,
      )}
      {longo && !aberta && (
        <button type="button" onClick={() => setAberta(true)} className="ml-1 text-white/55">… mais</button>
      )}
    </div>
  )
}

function AvatarIG({ src, size = 32, story }: { src?: string | null; size?: number; story?: boolean }) {
  const inner = (
    <span className="block overflow-hidden rounded-full bg-gradient-to-br from-zinc-600 to-zinc-800" style={{ width: size, height: size }}>
      {src && <img src={src} alt="" className="h-full w-full object-cover" />}
    </span>
  )
  if (!story) return inner
  return (
    <span className="rounded-full p-[2px]" style={{ background: 'linear-gradient(45deg,#FEDA75,#FA7E1E,#D62976,#962FBF,#4F5BD5)' }}>
      <span className="block rounded-full bg-black p-[2px]">{inner}</span>
    </span>
  )
}

function Midia({ m, className, autoPlay = true, muted = true }: { m?: PreviewMidia; className?: string; autoPlay?: boolean; muted?: boolean }) {
  if (!m) {
    return (
      <div className={cn('flex flex-col items-center justify-center gap-2 bg-zinc-900 text-white/30', className)}>
        <Camera className="h-8 w-8" />
        <span className="text-xs">Sem mídia</span>
      </div>
    )
  }
  if (m.tipo === 'video') {
    return <video src={m.url} poster={m.thumbnail_url ?? undefined} className={cn('object-cover', className)} autoPlay={autoPlay} muted={muted} loop playsInline />
  }
  return <img src={m.url} alt="" className={cn('object-cover', className)} />
}

/* ------------------------------------------------------------ moldura do celular */
export function PhoneFrame({ children, className, dark = true }: { children: React.ReactNode; className?: string; dark?: boolean }) {
  return (
    <div className={cn('relative mx-auto w-[300px] rounded-[44px] border border-white/10 bg-[#0b0b0f] p-[10px] shadow-[0_30px_80px_-20px_rgba(0,0,0,.9),0_0_0_1px_rgba(120,97,254,.15)]', className)}>
      <div className={cn('relative aspect-[9/19.5] overflow-hidden rounded-[34px]', dark ? 'bg-black text-white' : 'bg-white text-black')}>
        <div className="pointer-events-none absolute left-1/2 top-2 z-30 h-[22px] w-[88px] -translate-x-1/2 rounded-full bg-black" />
        <div className="absolute inset-x-0 top-0 z-20 flex h-11 items-end justify-between px-7 pb-1 text-[11px] font-semibold">
          <span>9:41</span>
          <span className="flex items-center gap-1">
            <span className="h-2 w-3 rounded-sm border border-current" />
          </span>
        </div>
        {children}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------ Reels */
export function ReelsPreview({ midias, copy, conta }: PreviewProps) {
  const [mudo, setMudo] = useState(true)
  return (
    <PhoneFrame>
      <Midia m={midias[0]} className="absolute inset-0 h-full w-full" muted={mudo} />
      <div className="absolute inset-0 bg-gradient-to-b from-black/40 via-transparent to-black/70" />
      <div className="absolute inset-x-0 top-11 z-10 flex items-center justify-between px-4">
        <span className="text-[17px] font-bold">Reels</span>
        <Camera className="h-5 w-5" />
      </div>
      <button type="button" onClick={() => setMudo(!mudo)} className="absolute right-3 top-20 z-10 rounded-full bg-black/40 p-1.5">
        {mudo ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
      </button>
      <div className="absolute bottom-16 right-2.5 z-10 flex flex-col items-center gap-4 text-[11px] font-medium">
        <span className="flex flex-col items-center gap-0.5"><Heart className="h-6 w-6" />1,2 mil</span>
        <span className="flex flex-col items-center gap-0.5"><MessageCircle className="h-6 w-6 -scale-x-100" />84</span>
        <span className="flex flex-col items-center gap-0.5"><Send className="h-6 w-6" />231</span>
        <MoreHorizontal className="h-5 w-5" />
        <span className="h-7 w-7 overflow-hidden rounded-md border-2 border-white">
          {conta.avatar_url && <img src={conta.avatar_url} className="h-full w-full object-cover" alt="" />}
        </span>
      </div>
      <div className="absolute inset-x-0 bottom-14 z-10 pl-3 pr-14">
        <div className="mb-2 flex items-center gap-2">
          <AvatarIG src={conta.avatar_url} size={30} />
          <span className="text-[13px] font-semibold">{conta.username}</span>
          <span className="rounded-lg border border-white/60 px-2 py-0.5 text-[11px] font-semibold">Seguir</span>
        </div>
        <div className="max-h-[120px] overflow-y-auto"><Legenda texto={copy} limite={60} /></div>
        <div className="mt-2 flex items-center gap-1.5 text-[11px]">
          <Music2 className="h-3 w-3" /> <span className="truncate">{conta.username} · Áudio original</span>
        </div>
      </div>
      <NavInferior />
    </PhoneFrame>
  )
}

function NavInferior({ light }: { light?: boolean }) {
  return (
    <div className={cn('absolute inset-x-0 bottom-0 z-20 flex h-12 items-center justify-around border-t px-4', light ? 'border-black/10 bg-white' : 'border-white/10 bg-black')}>
      {[0, 1, 2, 3].map((i) => <span key={i} className={cn('h-[22px] w-[22px] rounded-md border-2', light ? 'border-black' : 'border-white', i === 2 && 'rounded-full')} />)}
      <span className="h-6 w-6 rounded-full bg-zinc-600" />
    </div>
  )
}

/* ------------------------------------------------------------ Feed (post e carrossel) */
export function FeedPreview({ midias, copy, conta, formato, dataLabel }: PreviewProps) {
  const [idx, setIdx] = useState(0)
  const total = Math.max(1, midias.length)
  useEffect(() => { if (idx >= total) setIdx(0) }, [total, idx])
  const carrossel = formato === 'carrossel' && midias.length > 1
  return (
    <PhoneFrame>
      <div className="absolute inset-0 overflow-y-auto pb-12 pt-11">
        <div className="flex items-center justify-between px-3 py-2">
          <span className="font-display text-[19px] font-semibold italic tracking-tight">Instagram</span>
          <span className="flex gap-4"><Heart className="h-5 w-5" /><Send className="h-5 w-5" /></span>
        </div>
        <div className="flex items-center gap-2.5 px-3 py-2">
          <AvatarIG src={conta.avatar_url} size={30} story />
          <div className="min-w-0 flex-1">
            <div className="truncate text-[13px] font-semibold">{conta.username}</div>
          </div>
          <MoreHorizontal className="h-4 w-4" />
        </div>
        <div className="relative aspect-[4/5] w-full bg-zinc-900">
          <Midia m={midias[idx]} className="absolute inset-0 h-full w-full" />
          {carrossel && (
            <>
              <span className="absolute right-2.5 top-2.5 rounded-full bg-black/70 px-2 py-0.5 text-[11px] font-semibold">{idx + 1}/{total}</span>
              {idx > 0 && <button type="button" onClick={() => setIdx(idx - 1)} className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-white/85 p-1 text-black"><ChevronLeft className="h-4 w-4" /></button>}
              {idx < total - 1 && <button type="button" onClick={() => setIdx(idx + 1)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-white/85 p-1 text-black"><ChevronRight className="h-4 w-4" /></button>}
            </>
          )}
        </div>
        <div className="flex items-center px-3 pt-2.5">
          <div className="flex flex-1 items-center gap-3.5"><Heart className="h-6 w-6" /><MessageCircle className="h-6 w-6 -scale-x-100" /><Send className="h-6 w-6" /></div>
          {carrossel && (
            <div className="absolute left-1/2 flex -translate-x-1/2 gap-1">
              {midias.map((_, i) => <span key={i} className={cn('h-1.5 w-1.5 rounded-full', i === idx ? 'bg-[#0095F6]' : 'bg-white/30')} />)}
            </div>
          )}
          <Bookmark className="h-6 w-6" />
        </div>
        <div className="px-3 pt-2 text-[13px] font-semibold">1.284 curtidas</div>
        <div className="px-3 pt-1"><Legenda texto={copy} username={conta.username} /></div>
        <div className="px-3 pt-1 text-[13px] text-white/50">Ver todos os 48 comentários</div>
        <div className="px-3 pt-1 text-[10px] uppercase text-white/40">{dataLabel ?? 'Agora'}</div>
      </div>
      <NavInferior />
    </PhoneFrame>
  )
}

/* ------------------------------------------------------------ Story */
export function StoryPreview({ midias, conta }: PreviewProps) {
  const [prog, setProg] = useState(0)
  const ref = useRef<number>()
  useEffect(() => {
    const t0 = Date.now()
    ref.current = window.setInterval(() => setProg(((Date.now() - t0) % 5000) / 50), 60)
    return () => window.clearInterval(ref.current)
  }, [])
  return (
    <PhoneFrame>
      <Midia m={midias[0]} className="absolute inset-0 h-full w-full" />
      <div className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/60 to-transparent" />
      <div className="absolute inset-x-2.5 top-12 z-10 h-[2px] overflow-hidden rounded-full bg-white/35">
        <div className="h-full bg-white" style={{ width: `${prog}%` }} />
      </div>
      <div className="absolute inset-x-3 top-[58px] z-10 flex items-center gap-2">
        <AvatarIG src={conta.avatar_url} size={28} />
        <span className="text-[13px] font-semibold">{conta.username}</span>
        <span className="text-[13px] text-white/60">2 h</span>
        <span className="flex-1" />
        <MoreHorizontal className="h-5 w-5" />
      </div>
      <div className="absolute inset-x-3 bottom-4 z-10 flex items-center gap-3">
        <div className="flex-1 rounded-full border border-white/60 px-4 py-2 text-[13px] text-white/80">Enviar mensagem</div>
        <Heart className="h-6 w-6" />
        <Send className="h-6 w-6" />
      </div>
    </PhoneFrame>
  )
}

/* ------------------------------------------------------------ escolhe o preview pelo formato */
export function PreviewInstagram(p: PreviewProps) {
  if (p.formato === 'reels') return <ReelsPreview {...p} />
  if (p.formato === 'story') return <StoryPreview {...p} />
  return <FeedPreview {...p} />
}

/* ------------------------------------------------------------ grade do perfil (3:4, padrão atual do Instagram) */
export interface ItemGrade { id: string; thumb?: string | null; tipo: 'video' | 'imagem' | 'carrossel'; planejado?: boolean; label?: string; onClick?: () => void }

export function GradePerfil({ conta, itens, seguidores, compact }: { conta: PreviewConta & { bio?: string | null }; itens: ItemGrade[]; seguidores?: number | null; compact?: boolean }) {
  return (
    <div className={cn('overflow-hidden rounded-2xl border border-line bg-black text-white', compact ? 'max-w-[300px]' : 'max-w-[460px]', 'mx-auto w-full')}>
      <div className="px-4 pb-3 pt-4">
        <div className="flex items-center gap-5">
          <AvatarIG src={conta.avatar_url} size={compact ? 56 : 76} story />
          <div className="grid flex-1 grid-cols-3 text-center">
            <div><div className="text-[15px] font-bold">{itens.length}</div><div className="text-[11px] text-white/70">posts</div></div>
            <div><div className="text-[15px] font-bold">{seguidores != null ? new Intl.NumberFormat('pt-BR', { notation: 'compact' }).format(seguidores) : '—'}</div><div className="text-[11px] text-white/70">seguidores</div></div>
            <div><div className="text-[15px] font-bold">—</div><div className="text-[11px] text-white/70">seguindo</div></div>
          </div>
        </div>
        <div className="mt-2.5 text-[13px] font-semibold">{conta.nome || conta.username}</div>
        {conta.bio && <div className="whitespace-pre-wrap text-[12px] text-white/80">{conta.bio}</div>}
      </div>
      <div className="grid grid-cols-3 gap-[2px]">
        {itens.map((it) => (
          <button type="button" key={it.id} onClick={it.onClick}
            className={cn('group relative aspect-[3/4] overflow-hidden bg-zinc-900', it.planejado && 'outline outline-2 -outline-offset-2 outline-azul-brand')}>
            {it.thumb ? <img src={it.thumb} alt="" className="h-full w-full object-cover transition group-hover:scale-105" />
              : <span className="flex h-full items-center justify-center text-[10px] text-white/40">sem mídia</span>}
            {it.planejado && (
              <span className="absolute left-1 top-1 rounded bg-brand px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide">{it.label ?? 'Planejado'}</span>
            )}
            {it.tipo === 'video' && <span className="absolute right-1.5 top-1.5 text-white drop-shadow">▶</span>}
            {it.tipo === 'carrossel' && <span className="absolute right-1.5 top-1.5 text-[11px] drop-shadow">❐</span>}
          </button>
        ))}
      </div>
    </div>
  )
}
