import { supabase } from './supabase'
import type { Midia } from './types'

const BUCKET = 'studio-midias'

function uuid() {
  return crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36)
}

function carregarImagem(file: Blob): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const img = new Image()
    img.onload = () => res(img)
    img.onerror = rej
    img.src = URL.createObjectURL(file)
  })
}

/** O Instagram só aceita JPEG em posts de imagem: converte PNG/WEBP/HEIC renderizável para JPEG. */
async function paraJpeg(file: File): Promise<{ blob: Blob; w: number; h: number }> {
  const img = await carregarImagem(file)
  const w = img.naturalWidth, h = img.naturalHeight
  if (file.type === 'image/jpeg') return { blob: file, w, h }
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h)
  ctx.drawImage(img, 0, 0)
  const blob: Blob = await new Promise((r) => c.toBlob((b) => r(b!), 'image/jpeg', 0.92))
  return { blob, w, h }
}

function metadadosVideo(file: File): Promise<{ w: number; h: number; dur: number; thumb: Blob | null }> {
  return new Promise((resolve) => {
    const v = document.createElement('video')
    v.preload = 'metadata'; v.muted = true; v.playsInline = true
    v.src = URL.createObjectURL(file)
    v.onloadedmetadata = () => { v.currentTime = Math.min(0.8, (v.duration || 1) / 3) }
    v.onseeked = () => {
      const c = document.createElement('canvas')
      c.width = v.videoWidth; c.height = v.videoHeight
      c.getContext('2d')!.drawImage(v, 0, 0)
      c.toBlob((b) => resolve({ w: v.videoWidth, h: v.videoHeight, dur: v.duration, thumb: b }), 'image/jpeg', 0.8)
    }
    v.onerror = () => resolve({ w: 0, h: 0, dur: 0, thumb: null })
  })
}

async function subir(path: string, blob: Blob, contentType: string) {
  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType, upsert: false, cacheControl: '31536000' })
  if (error) throw new Error(error.message)
  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl
}

export async function enviarMidia(file: File, perfilId: string, conteudoId: string, ordem: number): Promise<Midia> {
  const base = `${perfilId}/${conteudoId}/${uuid()}`
  if (file.type.startsWith('image/')) {
    const { blob, w, h } = await paraJpeg(file)
    const url = await subir(`${base}.jpg`, blob, 'image/jpeg')
    const { data, error } = await supabase.from('studio_conteudo_midias').insert({
      conteudo_id: conteudoId, tipo: 'imagem', storage_path: `${base}.jpg`, url_publica: url, thumbnail_url: url,
      largura: w, altura: h, tamanho_bytes: blob.size, mime_type: 'image/jpeg', ordem,
    }).select().single()
    if (error) throw new Error(error.message)
    return data as Midia
  }
  if (file.type.startsWith('video/')) {
    const meta = await metadadosVideo(file)
    const ext = file.name.split('.').pop()?.toLowerCase() || 'mp4'
    const url = await subir(`${base}.${ext}`, file, file.type || 'video/mp4')
    const thumbUrl = meta.thumb ? await subir(`${base}-thumb.jpg`, meta.thumb, 'image/jpeg') : null
    const { data, error } = await supabase.from('studio_conteudo_midias').insert({
      conteudo_id: conteudoId, tipo: 'video', storage_path: `${base}.${ext}`, url_publica: url, thumbnail_url: thumbUrl,
      largura: meta.w || null, altura: meta.h || null, duracao_seg: meta.dur || null, tamanho_bytes: file.size,
      mime_type: file.type, ordem,
    }).select().single()
    if (error) throw new Error(error.message)
    return data as Midia
  }
  throw new Error(`Formato não suportado: ${file.name}`)
}

export async function removerMidia(m: Midia) {
  const paths = [m.storage_path]
  if (m.tipo === 'video' && m.thumbnail_url) paths.push(m.storage_path.replace(/\.[^.]+$/, '-thumb.jpg'))
  await supabase.storage.from(BUCKET).remove(paths)
  await supabase.from('studio_conteudo_midias').delete().eq('id', m.id)
}

export async function reordenarMidias(ids: string[]) {
  await Promise.all(ids.map((id, i) => supabase.from('studio_conteudo_midias').update({ ordem: i }).eq('id', id)))
}

export function tamanhoLegivel(bytes?: number | null) {
  if (!bytes) return ''
  const mb = bytes / 1024 / 1024
  return mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`
}
