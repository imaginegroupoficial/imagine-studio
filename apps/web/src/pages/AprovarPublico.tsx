import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { CheckCircle2, Clock, MessageSquareWarning, PartyPopper, XCircle } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { cn, fmtDiaHora, salvarStorage, storageSeguro } from '@/lib/utils'
import type { Formato } from '@/lib/types'
import { Avatar, Button, Input, ProgressBar, Spinner, Textarea } from '@/components/ui'
import { PreviewInstagram } from '@/components/preview/Previews'

interface Item {
  conteudo_id: string; titulo: string; formato: Formato; copy: string | null; hashtags: string[]
  data_publicacao: string | null; status: 'pendente' | 'aprovado' | 'ajustes'; comentario: string | null
  midias: { tipo: 'imagem' | 'video'; url: string; thumbnail_url: string | null }[]
}
interface Dados {
  titulo: string | null; mensagem: string | null; expira_em: string
  perfil: { nome: string; avatar_url: string | null; cor: string; username: string | null; conta_avatar: string | null }
  itens: Item[]
}

export default function AprovarPublico() {
  const { token } = useParams()
  const [dados, setDados] = useState<Dados | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [nome, setNome] = useState(() => storageSeguro('studio:aprovador', ''))
  const [nomeOk, setNomeOk] = useState(!!nome)

  async function carregar() {
    const { data, error } = await supabase.rpc('studio_aprovacao_ver', { p_token: token })
    if (error) setErro(error.message.includes('expirado') ? 'Este link expirou. Peça um novo à equipe da Imagine.' : 'Link inválido.')
    else setDados(data as Dados)
  }
  useEffect(() => { carregar() }, [token])

  if (erro) return <Centro><XCircle className="mx-auto h-10 w-10 text-red-400" /><p className="mt-4 text-ink-muted">{erro}</p></Centro>
  if (!dados) return <Centro><Spinner className="mx-auto h-8 w-8" /></Centro>

  const respondidos = dados.itens.filter((i) => i.status !== 'pendente').length
  const tudo = respondidos === dados.itens.length

  return (
    <div className="min-h-screen pb-20">
      <header className="sticky top-0 z-20 border-b border-line bg-bg/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-5 py-3">
          <img src="/logo-studio.png" alt="Imagine Studio" className="h-6 w-auto" />
          <span className="flex-1" />
          <span className="text-xs text-ink-muted">{respondidos}/{dados.itens.length} respondidos</span>
        </div>
        <ProgressBar value={(respondidos / Math.max(1, dados.itens.length)) * 100} className="h-[3px] rounded-none" />
      </header>

      <div className="mx-auto max-w-3xl px-5">
        <section className="py-10 text-center">
          <Avatar src={dados.perfil.conta_avatar ?? dados.perfil.avatar_url} nome={dados.perfil.nome} cor={dados.perfil.cor} size={72} className="mx-auto" />
          <h1 className="mt-4 text-2xl font-semibold md:text-3xl">{dados.titulo}</h1>
          <p className="mt-1 text-sm text-ink-muted">{dados.perfil.nome}{dados.perfil.username && ` · @${dados.perfil.username}`}</p>
          {dados.mensagem && <p className="mx-auto mt-5 max-w-lg whitespace-pre-wrap rounded-2xl border border-line bg-surface px-5 py-4 text-sm leading-relaxed text-ink">{dados.mensagem}</p>}
        </section>

        {!nomeOk ? (
          <form className="card mx-auto max-w-sm p-6 text-center" onSubmit={(e) => { e.preventDefault(); if (nome.trim()) { salvarStorage('studio:aprovador', nome.trim()); setNomeOk(true) } }}>
            <p className="text-sm text-ink-muted">Antes de começar, como podemos te chamar?</p>
            <Input autoFocus value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Seu nome" className="mt-4 text-center" />
            <Button type="submit" className="mt-4 w-full">Ver conteúdos</Button>
          </form>
        ) : (
          <div className="space-y-10">
            {tudo && (
              <div className="flex items-center gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-5 py-4 text-sm text-emerald-300">
                <PartyPopper className="h-5 w-5 shrink-0" /> Tudo respondido! Obrigado, {nome.split(' ')[0]}. A equipe já foi avisada.
              </div>
            )}
            {dados.itens.map((it, i) => <ItemAprovacao key={it.conteudo_id} it={it} idx={i + 1} total={dados.itens.length} token={token!} nome={nome}
              conta={{ username: dados.perfil.username ?? dados.perfil.nome, avatar_url: dados.perfil.conta_avatar ?? dados.perfil.avatar_url }} onResp={carregar} />)}
          </div>
        )}
        <p className="mt-16 text-center text-xs text-ink-faint">Imagine Studio · link válido até {fmtDiaHora(dados.expira_em)}</p>
      </div>
    </div>
  )
}

function Centro({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-screen items-center justify-center px-6 text-center"><div><img src="/logo-studio.png" alt="" className="mx-auto mb-10 h-8 w-auto" />{children}</div></div>
}

function ItemAprovacao({ it, idx, total, token, nome, conta, onResp }: {
  it: Item; idx: number; total: number; token: string; nome: string; conta: { username: string; avatar_url: string | null }; onResp: () => void
}) {
  const [modo, setModo] = useState<'nada' | 'ajustes'>('nada')
  const [comentario, setComentario] = useState('')
  const [enviando, setEnviando] = useState(false)
  async function responder(status: 'aprovado' | 'ajustes') {
    setEnviando(true)
    const { error } = await supabase.rpc('studio_aprovacao_responder', { p_token: token, p_conteudo_id: it.conteudo_id, p_status: status, p_comentario: comentario || null, p_nome: nome })
    setEnviando(false)
    if (!error) { setModo('nada'); setComentario(''); onResp() }
  }
  return (
    <article className="card overflow-hidden">
      <div className="flex items-center gap-3 border-b border-line px-5 py-3">
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand text-xs font-bold text-white">{idx}</span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold">{it.titulo}</div>
          <div className="flex items-center gap-1 text-xs text-ink-muted"><Clock className="h-3 w-3" />{fmtDiaHora(it.data_publicacao)}</div>
        </div>
        <span className="text-xs text-ink-faint">{idx}/{total}</span>
      </div>
      <div className="grid gap-6 p-5 md:grid-cols-[300px_1fr]">
        <PreviewInstagram formato={it.formato} copy={it.copy ?? ''} conta={conta}
          midias={it.midias.map((m) => ({ tipo: m.tipo, url: m.url, thumbnail_url: m.thumbnail_url }))} />
        <div className="flex flex-col">
          <span className="label">Legenda</span>
          <div className="flex-1 whitespace-pre-wrap rounded-xl border border-line bg-surface-2 p-4 text-sm leading-relaxed">{it.copy || <span className="text-ink-faint">Sem legenda</span>}</div>

          {it.status !== 'pendente' && modo === 'nada' ? (
            <div className={cn('mt-5 rounded-xl border p-4 text-sm', it.status === 'aprovado' ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300' : 'border-red-500/30 bg-red-500/10 text-red-300')}>
              <div className="flex items-center gap-2 font-semibold">
                {it.status === 'aprovado' ? <><CheckCircle2 className="h-4 w-4" />Aprovado</> : <><MessageSquareWarning className="h-4 w-4" />Ajustes solicitados</>}
              </div>
              {it.comentario && <p className="mt-2 whitespace-pre-wrap text-ink">{it.comentario}</p>}
              <button onClick={() => setModo('ajustes')} className="mt-3 text-xs font-semibold text-ink-muted underline">Alterar resposta</button>
            </div>
          ) : modo === 'ajustes' ? (
            <div className="mt-5 space-y-3">
              <Textarea autoFocus rows={4} value={comentario} onChange={(e) => setComentario(e.target.value)} placeholder="O que precisa mudar? Seja específico: texto, corte do vídeo, capa…" />
              <div className="flex gap-2">
                <Button variant="danger" className="flex-1" loading={enviando} disabled={!comentario.trim()} onClick={() => responder('ajustes')}>Enviar ajustes</Button>
                <Button variant="ghost" onClick={() => setModo('nada')}>Voltar</Button>
              </div>
              {it.status !== 'pendente' && <Button variant="secondary" className="w-full" loading={enviando} onClick={() => responder('aprovado')}>Aprovar mesmo assim</Button>}
            </div>
          ) : (
            <div className="mt-5 grid grid-cols-2 gap-2">
              <Button variant="outline" size="lg" onClick={() => setModo('ajustes')}><MessageSquareWarning className="h-4 w-4" />Pedir ajuste</Button>
              <Button size="lg" loading={enviando} onClick={() => responder('aprovado')}><CheckCircle2 className="h-4 w-4" />Aprovar</Button>
            </div>
          )}
        </div>
      </div>
    </article>
  )
}
