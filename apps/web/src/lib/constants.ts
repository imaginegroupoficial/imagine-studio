import type { Etapa, Formato, Papel, Prioridade, StatusDemanda, StatusPublicacao } from './types'

export const ETAPAS: { id: Etapa; nome: string; cor: string }[] = [
  { id: 'ideia', nome: 'Ideias', cor: '#8B91A8' },
  { id: 'roteiro', nome: 'Roteiro', cor: '#A78BFA' },
  { id: 'gravacao', nome: 'Gravação', cor: '#F472B6' },
  { id: 'edicao', nome: 'Edição', cor: '#FB923C' },
  { id: 'aprovacao', nome: 'Em aprovação', cor: '#FACC15' },
  { id: 'ajustes', nome: 'Ajustes', cor: '#F87171' },
  { id: 'aprovado', nome: 'Aprovado', cor: '#34D399' },
  { id: 'agendado', nome: 'Agendado', cor: '#3B9FFE' },
  { id: 'publicado', nome: 'Publicado', cor: '#00D4FF' },
]
export const ETAPA = Object.fromEntries(ETAPAS.map((e) => [e.id, e])) as Record<Etapa, (typeof ETAPAS)[number]>
ETAPA.arquivado = { id: 'arquivado', nome: 'Arquivado', cor: '#5A6078' }

export const FORMATOS: { id: Formato; nome: string; proporcao: string }[] = [
  { id: 'reels', nome: 'Reels', proporcao: '9:16' },
  { id: 'post', nome: 'Post', proporcao: '4:5' },
  { id: 'carrossel', nome: 'Carrossel', proporcao: '4:5' },
  { id: 'story', nome: 'Story', proporcao: '9:16' },
]
export const FORMATO = Object.fromEntries(FORMATOS.map((f) => [f.id, f])) as Record<Formato, (typeof FORMATOS)[number]>

export const PRIORIDADES: { id: Prioridade; nome: string; cor: string }[] = [
  { id: 'baixa', nome: 'Baixa', cor: '#5A6078' },
  { id: 'media', nome: 'Média', cor: '#3B9FFE' },
  { id: 'alta', nome: 'Alta', cor: '#FB923C' },
  { id: 'urgente', nome: 'Urgente', cor: '#F87171' },
]
export const PRIORIDADE = Object.fromEntries(PRIORIDADES.map((p) => [p.id, p])) as Record<Prioridade, (typeof PRIORIDADES)[number]>

export const STATUS_DEMANDA: { id: StatusDemanda; nome: string; cor: string }[] = [
  { id: 'a_fazer', nome: 'A fazer', cor: '#8B91A8' },
  { id: 'fazendo', nome: 'Fazendo', cor: '#3B9FFE' },
  { id: 'revisao', nome: 'Revisão', cor: '#FACC15' },
  { id: 'concluida', nome: 'Concluída', cor: '#34D399' },
]

export const TIPOS_DEMANDA = [
  { id: 'geral', nome: 'Geral' },
  { id: 'design', nome: 'Design' },
  { id: 'video', nome: 'Vídeo' },
  { id: 'copy', nome: 'Copy' },
  { id: 'gravacao', nome: 'Gravação' },
  { id: 'captacao', nome: 'Captação' },
  { id: 'relatorio', nome: 'Relatório' },
  { id: 'outro', nome: 'Outro' },
]

export const STATUS_PUBLICACAO: Record<StatusPublicacao, { nome: string; cor: string }> = {
  agendado: { nome: 'Agendado', cor: '#3B9FFE' },
  processando: { nome: 'Publicando', cor: '#A78BFA' },
  publicado: { nome: 'Publicado', cor: '#34D399' },
  erro: { nome: 'Erro', cor: '#F87171' },
  cancelado: { nome: 'Cancelado', cor: '#5A6078' },
  manual_pendente: { nome: 'Postar manualmente', cor: '#FACC15' },
  manual_feito: { nome: 'Postado manual', cor: '#34D399' },
}

export const PAPEIS: { id: Papel; nome: string }[] = [
  { id: 'admin', nome: 'Administrador' },
  { id: 'gestor', nome: 'Gestor' },
  { id: 'social', nome: 'Social media' },
  { id: 'designer', nome: 'Designer' },
  { id: 'editor', nome: 'Editor de vídeo' },
  { id: 'videomaker', nome: 'Videomaker' },
]

export const DIAS_SEMANA = [
  { id: 'dom', nome: 'Dom' }, { id: 'seg', nome: 'Seg' }, { id: 'ter', nome: 'Ter' },
  { id: 'qua', nome: 'Qua' }, { id: 'qui', nome: 'Qui' }, { id: 'sex', nome: 'Sex' }, { id: 'sab', nome: 'Sáb' },
]

export const CORES_PERFIL = ['#00D4FF', '#3B9FFE', '#7861FE', '#A78BFA', '#F472B6', '#FB923C', '#FACC15', '#34D399', '#F87171']
