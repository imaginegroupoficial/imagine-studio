/**
 * Contrato que toda rede implementa. O worker não sabe qual rede está usando,
 * só chama o conector certo. Para adicionar TikTok/YouTube: novo arquivo + registrar em index.ts.
 */
export type Formato = 'reels' | 'post' | 'carrossel' | 'story'

export interface Tokens { access_token: string; refresh_token?: string | null; expira_em?: Date | null; escopos?: string[] }

export interface PerfilRede {
  external_id: string
  username: string
  nome_exibicao?: string | null
  avatar_url?: string | null
  tipo_conta?: string | null
  seguidores?: number | null
}

export interface MidiaPublicar { tipo: 'imagem' | 'video'; url: string }

export interface PedidoPublicacao {
  formato: Formato
  legenda: string
  midias: MidiaPublicar[]
  primeiro_comentario?: string | null
  opcoes: Record<string, unknown>
}

export interface ResultadoPublicacao { external_id: string; permalink?: string | null; aviso?: string }

export interface MetricaDiaria {
  data: string // yyyy-mm-dd
  seguidores?: number | null
  novos_seguidores?: number | null
  alcance?: number | null
  visualizacoes?: number | null
  contas_engajadas?: number | null
  interacoes?: number | null
  visitas_perfil?: number | null
  cliques_link?: number | null
}

export interface PostColetado {
  external_id: string
  tipo: string
  legenda?: string | null
  media_url?: string | null
  thumbnail_url?: string | null
  permalink?: string | null
  publicado_em?: string | null
  visualizacoes?: number | null
  alcance?: number | null
  curtidas?: number | null
  comentarios?: number | null
  salvamentos?: number | null
  compartilhamentos?: number | null
  interacoes?: number | null
  tempo_medio_seg?: number | null
  extras?: Record<string, unknown>
}

export interface Conector {
  rede: string
  urlAutorizacao(state: string): string
  trocarCodigo(code: string): Promise<Tokens & { external_id: string; contas?: string[] }>
  renovarToken(t: Tokens): Promise<Tokens>
  perfil(t: Tokens, externalId: string): Promise<PerfilRede>
  publicar(t: Tokens, externalId: string, p: PedidoPublicacao): Promise<ResultadoPublicacao>
  metricasConta(t: Tokens, externalId: string, dias: number): Promise<MetricaDiaria[]>
  posts(t: Tokens, externalId: string, desde: Date): Promise<PostColetado[]>
  publico?(t: Tokens, externalId: string): Promise<{ dimensao: 'idade_genero' | 'cidade' | 'pais'; dados: Record<string, number> }[]>
}

export class ErroRede extends Error {
  constructor(msg: string, public tokenInvalido = false, public temporario = false) { super(msg) }
}
