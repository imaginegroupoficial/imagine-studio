import { Clock, Film, Images, Image as ImageIcon, MessageSquare, Smartphone } from 'lucide-react'
import { cn, fmtDiaHora } from '@/lib/utils'
import { FORMATO, PRIORIDADE } from '@/lib/constants'
import type { Conteudo, LinhaEditorial, Membro, Perfil } from '@/lib/types'
import { Avatar } from '../ui'

export const iconeFormato = { reels: Film, post: ImageIcon, carrossel: Images, story: Smartphone }

export function ConteudoCard({ c, perfil, linha, responsavel, onClick, compacto, arrastando }: {
  c: Conteudo; perfil?: Perfil; linha?: LinhaEditorial; responsavel?: Membro; onClick?: () => void; compacto?: boolean; arrastando?: boolean
}) {
  const capa = c.studio_conteudo_midias?.[0]
  const Icone = iconeFormato[c.formato]
  const atrasado = c.data_publicacao && new Date(c.data_publicacao) < new Date() && !['publicado', 'agendado', 'arquivado'].includes(c.etapa)
  return (
    <div
      onClick={onClick}
      className={cn(
        'group cursor-pointer overflow-hidden rounded-xl border border-line bg-surface-2 transition hover:border-line-strong hover:bg-surface-3',
        arrastando && 'rotate-[1.5deg] shadow-glow',
      )}
    >
      {!compacto && capa && (
        <div className="relative h-28 overflow-hidden bg-black">
          <img src={capa.thumbnail_url ?? capa.url_publica} alt="" className="h-full w-full object-cover opacity-90 transition group-hover:scale-[1.03]" />
          <div className="absolute inset-0 bg-gradient-to-t from-surface-2 via-transparent" />
          {(c.studio_conteudo_midias?.length ?? 0) > 1 && <span className="absolute right-2 top-2 rounded bg-black/70 px-1.5 text-[10px] font-bold">{c.studio_conteudo_midias!.length}</span>}
        </div>
      )}
      <div className="p-3">
        <div className="mb-2 flex items-center gap-1.5">
          {perfil && <Avatar src={perfil.avatar_url} nome={perfil.nome} cor={perfil.cor} size={18} />}
          <span className="flex items-center gap-1 rounded-md bg-surface px-1.5 py-0.5 text-[10px] font-semibold text-ink-muted">
            <Icone className="h-3 w-3" /> {FORMATO[c.formato].nome}
          </span>
          {linha && (
            <span className="truncate rounded-md px-1.5 py-0.5 text-[10px] font-semibold" style={{ background: `${linha.cor}22`, color: linha.cor }}>{linha.nome}</span>
          )}
          {(c.prioridade === 'alta' || c.prioridade === 'urgente') && (
            <span className="ml-auto h-2 w-2 shrink-0 rounded-full" style={{ background: PRIORIDADE[c.prioridade].cor }} title={PRIORIDADE[c.prioridade].nome} />
          )}
        </div>
        <div className="line-clamp-2 text-[13px] font-semibold leading-snug">{c.titulo}</div>
        <div className="mt-2.5 flex items-center gap-2 text-[11px] text-ink-muted">
          <span className={cn('flex items-center gap-1', atrasado && 'font-semibold text-red-400')}>
            <Clock className="h-3 w-3" /> {fmtDiaHora(c.data_publicacao)}
          </span>
          <span className="flex-1" />
          {c.publicacao_manual && <span className="rounded bg-yellow-400/10 px-1 text-[10px] font-bold text-yellow-300">MANUAL</span>}
          {responsavel && <Avatar src={responsavel.avatar_url} nome={responsavel.nome} size={20} />}
        </div>
      </div>
    </div>
  )
}

export { MessageSquare }
