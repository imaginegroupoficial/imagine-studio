import { createContext, useContext, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  BarChart3, Bell, CalendarDays, CheckCheck, ChevronDown, Grid3x3, Kanban, LayoutDashboard, ListChecks,
  KeyRound, LogOut, Menu, Plus, Send, Sparkles, UserRound, Users, UsersRound, Wand2, X,
} from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { PerfilAtivoProvider, usePerfilAtivo } from '@/hooks/usePerfilAtivo'
import { useNotificacoes, usePerfis, useRealtimeBase } from '@/hooks/queries'
import { supabase } from '@/lib/supabase'
import { cn, fmtRelativo } from '@/lib/utils'
import { PAPEIS } from '@/lib/constants'
import type { Conteudo } from '@/lib/types'
import {
  Avatar, Button, Dropdown, DropdownContent, DropdownItem, DropdownLabel, DropdownSeparator, DropdownTrigger,
  Popover, PopoverContent, PopoverTrigger,
} from '../ui'
import ConteudoEditor from '../conteudo/ConteudoEditor'
import { useQueryClient } from '@tanstack/react-query'

/* ---------- contexto do editor de conteúdo (abre de qualquer tela) */
interface EditorCtx { abrir: (id: string | null, novo?: Partial<Conteudo>) => void }
const EditorContext = createContext<EditorCtx>({ abrir: () => {} })
export const useEditor = () => useContext(EditorContext)

const NAV = [
  { grupo: 'Visão geral', itens: [
    { to: '/', nome: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/metricas', nome: 'Métricas', icon: BarChart3 },
  ] },
  { grupo: 'Produção', itens: [
    { to: '/conteudos', nome: 'Conteúdos', icon: Kanban },
    { to: '/calendario', nome: 'Calendário', icon: CalendarDays },
    { to: '/cronograma', nome: 'Cronograma', icon: Wand2 },
    { to: '/grade', nome: 'Grade do feed', icon: Grid3x3 },
    { to: '/demandas', nome: 'Demandas', icon: ListChecks },
  ] },
  { grupo: 'Entrega', itens: [
    { to: '/aprovacoes', nome: 'Aprovações', icon: CheckCheck },
    { to: '/publicacoes', nome: 'Publicações', icon: Send },
  ] },
  { grupo: 'Gestão', itens: [
    { to: '/perfis', nome: 'Perfis', icon: UsersRound },
    { to: '/equipe', nome: 'Equipe', icon: Users },
  ] },
]

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <aside className="flex h-full w-[248px] flex-col border-r border-line bg-surface/70 backdrop-blur-xl">
      <div className="flex h-16 items-center px-5">
        <img src="/logo-studio.png" alt="Imagine Studio" className="h-[30px] w-auto" />
      </div>
      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
        {NAV.map((g) => (
          <div key={g.grupo}>
            <div className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-[0.18em] text-ink-faint">{g.grupo}</div>
            <div className="space-y-0.5">
              {g.itens.map((i) => (
                <NavLink key={i.to} to={i.to} end={i.end} onClick={onNavigate}
                  className={({ isActive }) => cn(
                    'group relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition',
                    isActive ? 'bg-surface-3 text-ink' : 'text-ink-muted hover:bg-surface-2 hover:text-ink',
                  )}>
                  {({ isActive }) => (
                    <>
                      {isActive && <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-brand" />}
                      <i.icon className={cn('h-[18px] w-[18px]', isActive ? 'text-azul-brand' : 'opacity-70')} />
                      {i.nome}
                    </>
                  )}
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>
      <div className="m-3 rounded-xl border border-line bg-surface-2 p-3">
        <div className="flex items-center gap-2 text-xs font-semibold">
          <Sparkles className="h-3.5 w-3.5 text-cyan-brand" /> Instagram conectado
        </div>
        <p className="mt-1 text-[11px] leading-relaxed text-ink-faint">TikTok e YouTube chegam nas próximas versões.</p>
      </div>
    </aside>
  )
}

function PerfilSwitcher() {
  const { data: perfis } = usePerfis()
  const { perfil, setPerfilId } = usePerfilAtivo()
  return (
    <Dropdown>
      <DropdownTrigger asChild>
        <button className="flex h-10 items-center gap-2.5 rounded-xl border border-line bg-surface-2 pl-1.5 pr-3 text-sm transition hover:border-line-strong">
          {perfil ? <Avatar src={perfil.avatar_url} nome={perfil.nome} cor={perfil.cor} size={28} />
            : <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-diag"><UsersRound className="h-3.5 w-3.5 text-white" /></span>}
          <span className="max-w-[160px] truncate font-semibold">{perfil?.nome ?? 'Todos os perfis'}</span>
          <ChevronDown className="h-4 w-4 text-ink-muted" />
        </button>
      </DropdownTrigger>
      <DropdownContent align="start" className="w-64">
        <DropdownLabel>Filtrar por perfil</DropdownLabel>
        <DropdownItem onSelect={() => setPerfilId(undefined)} icon={UsersRound}>Todos os perfis</DropdownItem>
        <DropdownSeparator />
        <div className="max-h-72 overflow-y-auto">
          {perfis?.filter((p) => p.ativo).map((p) => (
            <DropdownItem key={p.id} onSelect={() => setPerfilId(p.id)}>
              <Avatar src={p.avatar_url} nome={p.nome} cor={p.cor} size={22} />
              <span className="truncate">{p.nome}</span>
            </DropdownItem>
          ))}
        </div>
      </DropdownContent>
    </Dropdown>
  )
}

function Notificacoes() {
  const { session } = useAuth()
  const { data } = useNotificacoes(session?.user.id)
  const qc = useQueryClient()
  const navigate = useNavigate()
  const naoLidas = data?.filter((n) => !n.lida).length ?? 0
  async function marcarTodas() {
    await supabase.from('studio_notificacoes').update({ lida: true }).eq('lida', false)
    qc.invalidateQueries({ queryKey: ['notificacoes'] })
  }
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-surface-2 text-ink-muted transition hover:text-ink">
          <Bell className="h-[18px] w-[18px]" />
          {naoLidas > 0 && (
            <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1 text-[10px] font-bold text-white">{naoLidas}</span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[360px]">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <span className="text-sm font-semibold">Notificações</span>
          {naoLidas > 0 && <button onClick={marcarTodas} className="text-xs font-semibold text-azul-brand hover:underline">Marcar todas como lidas</button>}
        </div>
        <div className="max-h-[420px] overflow-y-auto">
          {!data?.length && <p className="px-4 py-10 text-center text-sm text-ink-muted">Nada por aqui ainda.</p>}
          {data?.map((n) => (
            <button key={n.id}
              onClick={async () => {
                await supabase.from('studio_notificacoes').update({ lida: true }).eq('id', n.id)
                qc.invalidateQueries({ queryKey: ['notificacoes'] })
                if (n.link) navigate(n.link)
              }}
              className={cn('flex w-full gap-3 border-b border-line/60 px-4 py-3 text-left transition hover:bg-surface-3', !n.lida && 'bg-azul-brand/[0.04]')}>
              <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', n.lida ? 'bg-transparent' : 'bg-brand')} />
              <span className="min-w-0">
                <span className="block text-sm font-semibold">{n.titulo}</span>
                {n.corpo && <span className="block truncate text-xs text-ink-muted">{n.corpo}</span>}
                <span className="mt-0.5 block text-[11px] text-ink-faint">{fmtRelativo(n.created_at)}</span>
              </span>
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  )
}

function UserMenu() {
  const { membro, sair } = useAuth()
  const navigate = useNavigate()
  return (
    <Dropdown>
      <DropdownTrigger asChild>
        <button className="flex items-center gap-2 rounded-xl p-1 transition hover:bg-surface-2">
          <Avatar src={membro?.avatar_url} nome={membro?.nome} size={34} />
        </button>
      </DropdownTrigger>
      <DropdownContent>
        <div className="px-2.5 py-2">
          <div className="text-sm font-semibold">{membro?.nome}</div>
          <div className="text-xs text-ink-muted">{PAPEIS.find((p) => p.id === membro?.papel)?.nome}</div>
        </div>
        <DropdownSeparator />
        <DropdownItem icon={UserRound} onSelect={() => navigate('/minha-conta')}>Minha conta</DropdownItem>
        <DropdownItem icon={LogOut} onSelect={sair} danger>Sair</DropdownItem>
      </DropdownContent>
    </Dropdown>
  )
}

function Shell() {
  const [menuMobile, setMenuMobile] = useState(false)
  const [editor, setEditor] = useState<{ id: string | null; novo?: Partial<Conteudo> } | null>(null)
  const { perfilId } = usePerfilAtivo()
  const { session } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const senhaTemporaria = !!session?.user.user_metadata?.senha_temporaria
  useRealtimeBase()

  return (
    <EditorContext.Provider value={{ abrir: (id, novo) => setEditor({ id, novo }) }}>
      <div className="flex h-screen overflow-hidden">
        <div className="hidden lg:block"><Sidebar /></div>
        {menuMobile && (
          <div className="fixed inset-0 z-40 lg:hidden">
            <div className="absolute inset-0 bg-black/60" onClick={() => setMenuMobile(false)} />
            <div className="relative h-full w-fit"><Sidebar onNavigate={() => setMenuMobile(false)} /></div>
            <button className="absolute right-4 top-4 rounded-lg bg-surface-3 p-2" onClick={() => setMenuMobile(false)}><X className="h-5 w-5" /></button>
          </div>
        )}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex h-16 shrink-0 items-center gap-3 border-b border-line bg-bg/70 px-4 backdrop-blur-xl md:px-8">
            <button className="rounded-lg p-2 text-ink-muted lg:hidden" onClick={() => setMenuMobile(true)}><Menu className="h-5 w-5" /></button>
            <PerfilSwitcher />
            <div className="flex-1" />
            <Button onClick={() => setEditor({ id: null, novo: { perfil_id: perfilId } })} className="hidden sm:inline-flex">
              <Plus className="h-4 w-4" /> Novo conteúdo
            </Button>
            <Button size="icon" onClick={() => setEditor({ id: null, novo: { perfil_id: perfilId } })} className="sm:hidden"><Plus className="h-4 w-4" /></Button>
            <Notificacoes />
            <UserMenu />
          </header>
          {senhaTemporaria && location.pathname !== '/minha-conta' && (
            <button onClick={() => navigate('/minha-conta')}
              className="flex items-center justify-center gap-2 border-b border-yellow-500/30 bg-yellow-500/10 px-4 py-2 text-sm text-yellow-200 hover:bg-yellow-500/15">
              <KeyRound className="h-4 w-4" /> Você está usando uma senha temporária. <b className="underline">Defina sua senha</b>
            </button>
          )}
          <main key={location.pathname} className="flex-1 overflow-y-auto">
            <div className="mx-auto w-full max-w-[1600px] animate-fade-up px-4 py-6 md:px-8 md:py-8">
              <Outlet />
            </div>
          </main>
        </div>
      </div>
      {editor && <ConteudoEditor id={editor.id} novo={editor.novo} onClose={() => setEditor(null)} onCriado={(id) => setEditor({ id })} />}
    </EditorContext.Provider>
  )
}

export default function AppLayout() {
  return <PerfilAtivoProvider><Shell /></PerfilAtivoProvider>
}
