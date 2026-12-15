/**
 * Conector Instagram. Dois modos (env IG_LOGIN_MODE):
 *
 * - "unificado" (padrão, obrigatório para apps novos): "API setup with Unified login".
 *   Login pelo Instagram ou Facebook com config_id, token de System User do Business Integration,
 *   chamadas em graph.facebook.com e IDs vindos de /me/assigned_instagram_accounts.
 *   Usa META_APP_ID / META_APP_SECRET (do app, não os do Instagram).
 *
 * - "instagram": "API setup with Instagram login" (apps antigos), graph.instagram.com,
 *   tokens de 60 dias renovados pelo worker. Usa INSTAGRAM_APP_ID / INSTAGRAM_APP_SECRET.
 *
 * Publicação, insights e comentários usam os mesmos endpoints nos dois modos, só muda o host.
 */
import { env } from '../env.js'
import {
  ErroRede, type Conector, type MetricaDiaria, type PedidoPublicacao, type PerfilRede, type PostColetado, type Tokens,
} from './tipos.js'

const UNIFICADO = () => env.igLoginMode !== 'instagram'
const GRAPH = () => UNIFICADO() ? `https://graph.facebook.com/${env.igApiVersion}` : `https://graph.instagram.com/${env.igApiVersion}`
const ESCOPOS = [
  'instagram_business_basic',
  'instagram_business_content_publish',
  'instagram_business_manage_insights',
  'instagram_business_manage_comments',
]

const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function chamar<T = any>(url: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(url, init)
  const body = (await res.json().catch(() => ({}))) as any
  if (!res.ok || body.error) {
    const e = body.error ?? {}
    const msg = e.error_user_msg || e.message || `HTTP ${res.status}`
    const tokenInvalido = e.code === 190 || e.type === 'OAuthException' && /token/i.test(msg)
    const temporario = res.status >= 500 || e.is_transient === true || e.code === 2 || e.code === 4 || e.code === 9007
    throw new ErroRede(`Instagram: ${msg}`, tokenInvalido, temporario)
  }
  return body as T
}

function qs(p: Record<string, string | number | boolean | undefined | null>) {
  const s = new URLSearchParams()
  Object.entries(p).forEach(([k, v]) => v !== undefined && v !== null && v !== '' && s.set(k, String(v)))
  return s.toString()
}

async function post<T = any>(path: string, token: string, params: Record<string, unknown>): Promise<T> {
  const corpo = new URLSearchParams()
  Object.entries(params).forEach(([k, v]) => {
    if (v === undefined || v === null || v === '') return
    corpo.set(k, typeof v === 'object' ? JSON.stringify(v) : String(v))
  })
  corpo.set('access_token', token)
  return chamar<T>(`${GRAPH()}${path}`, { method: 'POST', body: corpo })
}

/** Espera o container de mídia terminar de processar (vídeos levam de segundos a minutos). */
async function aguardarContainer(id: string, token: string, timeoutMs = 10 * 60_000) {
  const ini = Date.now()
  let espera = 3000
  while (Date.now() - ini < timeoutMs) {
    const r = await chamar<{ status_code: string; status?: string }>(`${GRAPH()}/${id}?${qs({ fields: 'status_code,status', access_token: token })}`)
    if (r.status_code === 'FINISHED') return
    if (r.status_code === 'ERROR' || r.status_code === 'EXPIRED') throw new ErroRede(`Instagram recusou a mídia: ${r.status ?? r.status_code}`)
    await dormir(espera)
    espera = Math.min(espera * 1.5, 15000)
  }
  throw new ErroRede('Tempo esgotado processando o vídeo no Instagram', false, true)
}

async function criarContainer(igId: string, token: string, p: Record<string, unknown>) {
  const r = await post<{ id: string }>(`/${igId}/media`, token, p)
  return r.id
}

export const instagram: Conector = {
  rede: 'instagram',

  urlAutorizacao(state) {
    if (UNIFICADO()) {
      return `https://www.facebook.com/${env.igApiVersion}/dialog/oauth?${qs({
        client_id: env.metaAppId, redirect_uri: env.igRedirect, config_id: env.igConfigId,
        response_type: 'code', override_default_response_type: true, state,
      })}`
    }
    return `https://www.instagram.com/oauth/authorize?${qs({
      enable_fb_login: 0, force_authentication: 1, client_id: env.igAppId, redirect_uri: env.igRedirect,
      response_type: 'code', scope: ESCOPOS.join(','), state,
    })}`
  },

  async trocarCodigo(code) {
    if (UNIFICADO()) {
      const r = await chamar<{ access_token: string; expires_in?: number }>(
        `https://graph.facebook.com/${env.igApiVersion}/oauth/access_token?${qs({ client_id: env.metaAppId, client_secret: env.metaAppSecret, redirect_uri: env.igRedirect, code })}`,
      )
      const contas = await chamar<{ data: { id: string }[] }>(`${GRAPH()}/me/assigned_instagram_accounts?${qs({ access_token: r.access_token })}`)
      const ids = (contas.data ?? []).map((c) => String(c.id))
      if (!ids.length) throw new ErroRede('Nenhuma conta do Instagram foi compartilhada no login')
      return {
        access_token: r.access_token,
        expira_em: r.expires_in ? new Date(Date.now() + r.expires_in * 1000) : null,
        escopos: [], external_id: ids[0]!, contas: ids,
      }
    }
    const curto = await chamar<{ access_token: string; user_id: number | string; permissions?: string[] | string }>(
      'https://api.instagram.com/oauth/access_token',
      { method: 'POST', body: new URLSearchParams({ client_id: env.igAppId, client_secret: env.igAppSecret, grant_type: 'authorization_code', redirect_uri: env.igRedirect, code: code.replace(/#_$/, '') }) },
    )
    const longo = await chamar<{ access_token: string; expires_in: number }>(
      `https://graph.instagram.com/access_token?${qs({ grant_type: 'ig_exchange_token', client_secret: env.igAppSecret, access_token: curto.access_token })}`,
    )
    const escopos = Array.isArray(curto.permissions) ? curto.permissions : String(curto.permissions ?? '').split(',').filter(Boolean)
    return { access_token: longo.access_token, expira_em: new Date(Date.now() + longo.expires_in * 1000), escopos, external_id: String(curto.user_id) }
  },

  async renovarToken(t) {
    if (UNIFICADO()) {
      // Token de System User do Business Integration: a validade é definida na configuração do login.
      // Se vencer, a conta fica "expirada" e alguém reconecta pelo Studio.
      throw new ErroRede('Token do login unificado vencendo: reconecte a conta no Studio', true)
    }
    const r = await chamar<{ access_token: string; expires_in: number }>(
      `https://graph.instagram.com/refresh_access_token?${qs({ grant_type: 'ig_refresh_token', access_token: t.access_token })}`,
    )
    return { access_token: r.access_token, expira_em: new Date(Date.now() + r.expires_in * 1000), escopos: t.escopos }
  },

  async perfil(t, externalId): Promise<PerfilRede> {
    if (UNIFICADO()) {
      const r = await chamar<any>(`${GRAPH()}/${externalId}?${qs({ fields: 'id,username,name,profile_picture_url,followers_count,media_count', access_token: t.access_token })}`)
      return {
        external_id: String(r.id), username: r.username, nome_exibicao: r.name ?? null,
        avatar_url: r.profile_picture_url ?? null, tipo_conta: null, seguidores: r.followers_count ?? null,
      }
    }
    const r = await chamar<any>(`${GRAPH()}/me?${qs({ fields: 'user_id,username,name,account_type,profile_picture_url,followers_count,media_count', access_token: t.access_token })}`)
    return {
      external_id: String(r.user_id ?? r.id), username: r.username, nome_exibicao: r.name ?? null,
      avatar_url: r.profile_picture_url ?? null, tipo_conta: r.account_type ?? null, seguidores: r.followers_count ?? null,
    }
  },

  async publicar(t, igId, p: PedidoPublicacao) {
    const tk = t.access_token
    const op = p.opcoes as { share_to_feed?: boolean; thumb_offset?: number; location_id?: string; collaborators?: string[]; user_tags?: unknown[] }
    let containerId: string

    if (p.formato === 'reels') {
      const v = p.midias[0]
      if (!v || v.tipo !== 'video') throw new ErroRede('Reels precisa de um vídeo')
      containerId = await criarContainer(igId, tk, {
        media_type: 'REELS', video_url: v.url, caption: p.legenda,
        share_to_feed: op.share_to_feed !== false, thumb_offset: op.thumb_offset,
        location_id: op.location_id, collaborators: op.collaborators?.length ? op.collaborators : undefined,
      })
      await aguardarContainer(containerId, tk)
    } else if (p.formato === 'story') {
      const m = p.midias[0]
      if (!m) throw new ErroRede('Story sem mídia')
      containerId = await criarContainer(igId, tk, m.tipo === 'video'
        ? { media_type: 'STORIES', video_url: m.url }
        : { media_type: 'STORIES', image_url: m.url })
      await aguardarContainer(containerId, tk)
    } else if (p.formato === 'carrossel') {
      if (p.midias.length < 2) throw new ErroRede('Carrossel precisa de pelo menos 2 mídias')
      const filhos: string[] = []
      for (const m of p.midias.slice(0, 10)) {
        const id = await criarContainer(igId, tk, m.tipo === 'video'
          ? { media_type: 'VIDEO', video_url: m.url, is_carousel_item: true }
          : { image_url: m.url, is_carousel_item: true })
        filhos.push(id)
      }
      for (const id of filhos) await aguardarContainer(id, tk)
      containerId = await criarContainer(igId, tk, {
        media_type: 'CAROUSEL', children: filhos.join(','), caption: p.legenda,
        location_id: op.location_id, collaborators: op.collaborators?.length ? op.collaborators : undefined,
      })
      await aguardarContainer(containerId, tk)
    } else {
      const m = p.midias[0]
      if (!m || m.tipo !== 'imagem') throw new ErroRede('Post precisa de uma imagem')
      containerId = await criarContainer(igId, tk, {
        image_url: m.url, caption: p.legenda, location_id: op.location_id,
        collaborators: op.collaborators?.length ? op.collaborators : undefined, user_tags: op.user_tags,
      })
      await aguardarContainer(containerId, tk)
    }

    const pub = await post<{ id: string }>(`/${igId}/media_publish`, tk, { creation_id: containerId })
    let permalink: string | null = null
    try {
      const info = await chamar<{ permalink?: string }>(`${GRAPH()}/${pub.id}?${qs({ fields: 'permalink', access_token: tk })}`)
      permalink = info.permalink ?? null
    } catch { /* não crítico */ }

    let aviso: string | undefined
    if (p.primeiro_comentario && p.formato !== 'story') {
      try { await post(`/${pub.id}/comments`, tk, { message: p.primeiro_comentario }) }
      catch (e) { aviso = `Post publicado, mas o primeiro comentário falhou: ${(e as Error).message}` }
    }
    return { external_id: pub.id, permalink, aviso }
  },

  async metricasConta(t, igId, dias) {
    const tk = t.access_token
    const ate = Math.floor(Date.now() / 1000)
    const desde = ate - Math.min(dias, 30) * 86400
    const porDia = new Map<string, MetricaDiaria>()
    const dia = (iso: string) => {
      const k = iso.slice(0, 10)
      if (!porDia.has(k)) porDia.set(k, { data: k })
      return porDia.get(k)!
    }

    // série diária de novos seguidores
    try {
      const r = await chamar<any>(`${GRAPH()}/${igId}/insights?${qs({ metric: 'follower_count', period: 'day', since: desde, until: ate, access_token: tk })}`)
      r.data?.[0]?.values?.forEach((v: any) => (dia(v.end_time).novos_seguidores = v.value))
    } catch { /* contas com menos de 100 seguidores não têm */ }

    // totais por dia (uma chamada por dia é o formato aceito para total_value)
    const metricas = ['reach', 'views', 'accounts_engaged', 'total_interactions', 'profile_views', 'profile_links_taps']
    for (let d = 0; d < Math.min(dias, 30); d++) {
      const fim = ate - d * 86400
      const ini = fim - 86400
      const k = new Date(ini * 1000).toISOString()
      try {
        const r = await chamar<any>(`${GRAPH()}/${igId}/insights?${qs({ metric: metricas.join(','), period: 'day', metric_type: 'total_value', since: ini, until: fim, access_token: tk })}`)
        const o = dia(k)
        for (const m of r.data ?? []) {
          const v = m.total_value?.value ?? null
          if (m.name === 'reach') o.alcance = v
          if (m.name === 'views') o.visualizacoes = v
          if (m.name === 'accounts_engaged') o.contas_engajadas = v
          if (m.name === 'total_interactions') o.interacoes = v
          if (m.name === 'profile_views') o.visitas_perfil = v
          if (m.name === 'profile_links_taps') o.cliques_link = v
        }
      } catch (e) {
        if ((e as ErroRede).tokenInvalido) throw e
      }
    }
    return Array.from(porDia.values())
  },

  async posts(t, igId, desde) {
    const tk = t.access_token
    const out: PostColetado[] = []
    let url: string | null = `${GRAPH()}/${igId}/media?${qs({
      fields: 'id,caption,media_type,media_product_type,media_url,thumbnail_url,permalink,timestamp,like_count,comments_count',
      limit: 50, access_token: tk,
    })}`
    while (url) {
      const r: any = await chamar(url)
      for (const m of r.data ?? []) {
        if (new Date(m.timestamp) < desde) { url = null; break }
        const tipo = m.media_product_type === 'REELS' ? 'REELS' : m.media_type
        const p: PostColetado = {
          external_id: m.id, tipo, legenda: m.caption ?? null, media_url: m.media_url ?? null,
          thumbnail_url: m.thumbnail_url ?? (m.media_type === 'IMAGE' ? m.media_url : null),
          permalink: m.permalink, publicado_em: m.timestamp, curtidas: m.like_count ?? null, comentarios: m.comments_count ?? null,
        }
        const metricas = tipo === 'REELS'
          ? ['views', 'reach', 'saved', 'shares', 'total_interactions', 'ig_reels_avg_watch_time']
          : ['views', 'reach', 'saved', 'shares', 'total_interactions']
        try {
          const ins: any = await chamar(`${GRAPH()}/${m.id}/insights?${qs({ metric: metricas.join(','), access_token: tk })}`)
          for (const x of ins.data ?? []) {
            const v = x.values?.[0]?.value ?? x.total_value?.value ?? null
            if (x.name === 'views') p.visualizacoes = v
            if (x.name === 'reach') p.alcance = v
            if (x.name === 'saved') p.salvamentos = v
            if (x.name === 'shares') p.compartilhamentos = v
            if (x.name === 'total_interactions') p.interacoes = v
            if (x.name === 'ig_reels_avg_watch_time') p.tempo_medio_seg = v != null ? v / 1000 : null
          }
        } catch { /* posts antigos ou sem insights */ }
        out.push(p)
      }
      if (url) url = r.paging?.next ?? null
    }
    return out
  },

  async publico(t, igId) {
    const tk = t.access_token
    const out: { dimensao: 'idade_genero' | 'cidade' | 'pais'; dados: Record<string, number> }[] = []
    const pedir = async (breakdown: string) => {
      const r: any = await chamar(`${GRAPH()}/${igId}/insights?${qs({ metric: 'follower_demographics', period: 'lifetime', metric_type: 'total_value', timeframe: 'this_month', breakdown, access_token: tk })}`)
      return r.data?.[0]?.total_value?.breakdowns?.[0]?.results ?? []
    }
    try {
      const ag = await pedir('age,gender')
      const dados: Record<string, number> = {}
      ag.forEach((x: any) => { const [idade, gen] = x.dimension_values; dados[`${gen}.${idade}`] = x.value })
      out.push({ dimensao: 'idade_genero', dados })
    } catch { /* sem dados suficientes */ }
    try {
      const c = await pedir('city'); const dados: Record<string, number> = {}
      c.forEach((x: any) => (dados[x.dimension_values[0]] = x.value))
      out.push({ dimensao: 'cidade', dados })
    } catch { /* idem */ }
    try {
      const c = await pedir('country'); const dados: Record<string, number> = {}
      c.forEach((x: any) => (dados[x.dimension_values[0]] = x.value))
      out.push({ dimensao: 'pais', dados })
    } catch { /* idem */ }
    return out
  },
}
