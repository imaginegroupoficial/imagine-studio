/**
 * Registro de redes. Cada rede declara formatos e regras.
 * Para adicionar TikTok/YouTube: criar a entrada aqui, o conector no worker e o preview.
 */
import type { Formato, Rede } from '@/lib/types'

export interface RegraFormato {
  formato: Formato
  midia: 'video' | 'imagem' | 'ambos'
  minMidias: number
  maxMidias: number
  proporcoes: string[]
  duracaoMax?: number
  duracaoMin?: number
}

export interface ConfigRede {
  id: Rede
  nome: string
  disponivel: boolean
  cor: string
  maxLegenda: number
  maxHashtags: number
  maxMencoes: number
  formatos: RegraFormato[]
  avisos: string[]
}

export const REDES: Record<Rede, ConfigRede> = {
  instagram: {
    id: 'instagram',
    nome: 'Instagram',
    disponivel: true,
    cor: '#E1306C',
    maxLegenda: 2200,
    maxHashtags: 30,
    maxMencoes: 20,
    formatos: [
      { formato: 'reels', midia: 'video', minMidias: 1, maxMidias: 1, proporcoes: ['9:16'], duracaoMin: 3, duracaoMax: 900 },
      { formato: 'post', midia: 'imagem', minMidias: 1, maxMidias: 1, proporcoes: ['4:5', '1:1', '1.91:1'] },
      { formato: 'carrossel', midia: 'ambos', minMidias: 2, maxMidias: 10, proporcoes: ['4:5', '1:1'] },
      { formato: 'story', midia: 'ambos', minMidias: 1, maxMidias: 1, proporcoes: ['9:16'], duracaoMax: 60 },
    ],
    avisos: [
      'A API não adiciona música da biblioteca do Instagram: o áudio precisa estar no vídeo.',
      'Stickers interativos (enquete, link, caixinha) não são suportados pela API.',
    ],
  },
  tiktok: { id: 'tiktok', nome: 'TikTok', disponivel: false, cor: '#25F4EE', maxLegenda: 2200, maxHashtags: 100, maxMencoes: 20, formatos: [], avisos: [] },
  youtube: { id: 'youtube', nome: 'YouTube Shorts', disponivel: false, cor: '#FF0033', maxLegenda: 5000, maxHashtags: 15, maxMencoes: 0, formatos: [], avisos: [] },
  facebook: { id: 'facebook', nome: 'Facebook', disponivel: false, cor: '#1877F2', maxLegenda: 63206, maxHashtags: 30, maxMencoes: 50, formatos: [], avisos: [] },
  linkedin: { id: 'linkedin', nome: 'LinkedIn', disponivel: false, cor: '#0A66C2', maxLegenda: 3000, maxHashtags: 30, maxMencoes: 30, formatos: [], avisos: [] },
  x: { id: 'x', nome: 'X', disponivel: false, cor: '#FFFFFF', maxLegenda: 280, maxHashtags: 10, maxMencoes: 10, formatos: [], avisos: [] },
}

export const REDES_LISTA = Object.values(REDES)

export interface Validacao { tipo: 'erro' | 'aviso'; msg: string }

export function validarConteudo(
  rede: Rede,
  formato: Formato,
  copy: string,
  midias: { tipo: 'imagem' | 'video'; largura?: number | null; altura?: number | null; duracao_seg?: number | null }[],
): Validacao[] {
  const cfg = REDES[rede]
  const out: Validacao[] = []
  const regra = cfg.formatos.find((f) => f.formato === formato)
  if (!regra) return [{ tipo: 'erro', msg: `${cfg.nome} não suporta ${formato}` }]

  if (copy.length > cfg.maxLegenda) out.push({ tipo: 'erro', msg: `Legenda com ${copy.length} caracteres (máx. ${cfg.maxLegenda})` })
  const hashtags = (copy.match(/#[\p{L}\p{N}_]+/gu) || []).length
  if (hashtags > cfg.maxHashtags) out.push({ tipo: 'erro', msg: `${hashtags} hashtags (máx. ${cfg.maxHashtags})` })
  const mencoes = (copy.match(/@[\w.]+/g) || []).length
  if (mencoes > cfg.maxMencoes) out.push({ tipo: 'erro', msg: `${mencoes} menções (máx. ${cfg.maxMencoes})` })

  if (midias.length < regra.minMidias) out.push({ tipo: 'erro', msg: `Adicione ${regra.minMidias === 1 ? 'a mídia' : `ao menos ${regra.minMidias} mídias`}` })
  if (midias.length > regra.maxMidias) out.push({ tipo: 'erro', msg: `Máximo de ${regra.maxMidias} mídias` })
  if (regra.midia === 'video' && midias.some((m) => m.tipo !== 'video')) out.push({ tipo: 'erro', msg: 'Este formato aceita só vídeo' })
  if (regra.midia === 'imagem' && midias.some((m) => m.tipo !== 'imagem')) out.push({ tipo: 'erro', msg: 'Este formato aceita só imagem' })

  for (const m of midias) {
    if (m.tipo === 'video' && m.duracao_seg != null) {
      if (regra.duracaoMax && m.duracao_seg > regra.duracaoMax) out.push({ tipo: 'erro', msg: `Vídeo com ${Math.round(m.duracao_seg)}s (máx. ${regra.duracaoMax}s)` })
      if (regra.duracaoMin && m.duracao_seg < regra.duracaoMin) out.push({ tipo: 'erro', msg: `Vídeo com menos de ${regra.duracaoMin}s` })
    }
    if (m.largura && m.altura && (formato === 'reels' || formato === 'story')) {
      const r = m.largura / m.altura
      if (Math.abs(r - 9 / 16) > 0.03) out.push({ tipo: 'aviso', msg: 'Mídia fora de 9:16: pode aparecer com bordas ou cortada' })
    }
  }
  return out
}
