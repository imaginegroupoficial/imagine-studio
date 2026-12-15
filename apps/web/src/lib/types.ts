export type Rede = 'instagram' | 'tiktok' | 'youtube' | 'facebook' | 'linkedin' | 'x'
export type Formato = 'reels' | 'post' | 'carrossel' | 'story'
export type Etapa =
  | 'ideia' | 'roteiro' | 'gravacao' | 'edicao' | 'aprovacao'
  | 'ajustes' | 'aprovado' | 'agendado' | 'publicado' | 'arquivado'
export type Prioridade = 'baixa' | 'media' | 'alta' | 'urgente'
export type Papel = 'admin' | 'gestor' | 'social' | 'designer' | 'editor' | 'videomaker'

export interface Membro {
  user_id: string
  nome: string
  email: string
  avatar_url: string | null
  papel: Papel
  ativo: boolean
}

export interface Perfil {
  id: string
  nome: string
  slug: string
  avatar_url: string | null
  cor: string
  descricao: string | null
  nicho: string | null
  tom_de_voz: string | null
  publico_alvo: string | null
  hashtags_padrao: string[]
  frequencia: Partial<Record<Formato, number>>
  horarios: Record<string, string[]>
  ativo: boolean
  created_at: string
}

export interface LinhaEditorial {
  id: string
  perfil_id: string
  nome: string
  descricao: string | null
  cor: string
  peso: number
  ordem: number
}

export interface ContaSocial {
  id: string
  perfil_id: string
  rede: Rede
  external_id: string
  username: string | null
  nome_exibicao: string | null
  avatar_url: string | null
  tipo_conta: string | null
  seguidores: number | null
  status: 'conectada' | 'expirada' | 'erro' | 'desconectada'
  ultimo_erro: string | null
  ultima_sync_em: string | null
}

export interface Midia {
  id: string
  conteudo_id: string
  tipo: 'imagem' | 'video'
  storage_path: string
  url_publica: string
  thumbnail_url: string | null
  largura: number | null
  altura: number | null
  duracao_seg: number | null
  tamanho_bytes: number | null
  mime_type: string | null
  is_capa: boolean
  ordem: number
}

export interface Destino {
  id: string
  conteudo_id: string
  conta_id: string
  rede: Rede
  formato: Formato
  opcoes: Record<string, unknown>
}

export interface Conteudo {
  id: string
  perfil_id: string
  linha_editorial_id: string | null
  cronograma_id: string | null
  titulo: string
  etapa: Etapa
  formato: Formato
  briefing: string | null
  roteiro: string | null
  copy: string | null
  hashtags: string[]
  primeiro_comentario: string | null
  referencias: { url: string; titulo?: string }[]
  data_publicacao: string | null
  publicacao_manual: boolean
  responsavel_id: string | null
  prioridade: Prioridade
  ordem_kanban: number
  created_at: string
  updated_at: string
  studio_conteudo_midias?: Midia[]
  studio_conteudo_destinos?: Destino[]
}

export type StatusPublicacao =
  | 'agendado' | 'processando' | 'publicado' | 'erro' | 'cancelado' | 'manual_pendente' | 'manual_feito'

export interface Publicacao {
  id: string
  destino_id: string
  conteudo_id: string
  conta_id: string
  agendado_para: string
  status: StatusPublicacao
  tentativas: number
  external_id: string | null
  permalink: string | null
  erro: string | null
  publicado_em: string | null
  created_at: string
}

export type StatusDemanda = 'a_fazer' | 'fazendo' | 'revisao' | 'concluida' | 'cancelada'

export interface Demanda {
  id: string
  perfil_id: string | null
  conteudo_id: string | null
  titulo: string
  descricao: string | null
  tipo: string
  status: StatusDemanda
  prioridade: Prioridade
  responsavel_id: string | null
  prazo: string | null
  etiquetas: string[]
  checklist: { texto: string; feito: boolean }[]
  ordem_kanban: number
  concluida_em: string | null
  created_at: string
}

export interface Aprovacao {
  id: string
  token: string
  perfil_id: string
  titulo: string | null
  mensagem: string | null
  expira_em: string
  created_at: string
  studio_aprovacao_itens?: AprovacaoItem[]
}

export interface AprovacaoItem {
  id: string
  aprovacao_id: string
  conteudo_id: string
  status: 'pendente' | 'aprovado' | 'ajustes'
  comentario: string | null
  nome_aprovador: string | null
  respondido_em: string | null
}

export interface Comentario {
  id: string
  conteudo_id: string | null
  demanda_id: string | null
  autor_id: string | null
  autor_externo: string | null
  texto: string
  created_at: string
}

export interface Notificacao {
  id: number
  titulo: string
  corpo: string | null
  link: string | null
  lida: boolean
  created_at: string
}

export interface MetricaDia {
  conta_id: string
  data: string
  seguidores: number | null
  novos_seguidores: number | null
  alcance: number | null
  visualizacoes: number | null
  contas_engajadas: number | null
  interacoes: number | null
  visitas_perfil: number | null
  cliques_link: number | null
}

export interface PostRede {
  id: string
  conta_id: string
  external_id: string
  conteudo_id: string | null
  tipo: string | null
  legenda: string | null
  media_url: string | null
  thumbnail_url: string | null
  permalink: string | null
  publicado_em: string | null
  visualizacoes: number | null
  alcance: number | null
  curtidas: number | null
  comentarios: number | null
  salvamentos: number | null
  compartilhamentos: number | null
  interacoes: number | null
}
