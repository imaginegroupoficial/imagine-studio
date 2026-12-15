import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './hooks/useAuth'
import { PageLoader } from './components/ui'
import AppLayout from './components/layout/AppLayout'
import Login from './pages/Login'
import SemAcesso from './pages/SemAcesso'

const Dashboard = lazy(() => import('./pages/Dashboard'))
const Conteudos = lazy(() => import('./pages/Conteudos'))
const Calendario = lazy(() => import('./pages/Calendario'))
const Cronograma = lazy(() => import('./pages/Cronograma'))
const Demandas = lazy(() => import('./pages/Demandas'))
const Aprovacoes = lazy(() => import('./pages/Aprovacoes'))
const Publicacoes = lazy(() => import('./pages/Publicacoes'))
const Metricas = lazy(() => import('./pages/Metricas'))
const Perfis = lazy(() => import('./pages/Perfis'))
const PerfilDetalhe = lazy(() => import('./pages/PerfilDetalhe'))
const Equipe = lazy(() => import('./pages/Equipe'))
const Grade = lazy(() => import('./pages/Grade'))
const AprovarPublico = lazy(() => import('./pages/AprovarPublico'))
const MinhaConta = lazy(() => import('./pages/MinhaConta'))

function Protegido({ children }: { children: React.ReactNode }) {
  const { session, carregando, semAcesso } = useAuth()
  if (carregando) return <div className="flex h-screen items-center justify-center"><PageLoader /></div>
  if (!session) return <Navigate to="/login" replace />
  if (semAcesso) return <SemAcesso />
  return <>{children}</>
}

export default function App() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/aprovar/:token" element={<AprovarPublico />} />
        <Route element={<Protegido><AppLayout /></Protegido>}>
          <Route index element={<Dashboard />} />
          <Route path="conteudos" element={<Conteudos />} />
          <Route path="conteudos/:id" element={<Conteudos />} />
          <Route path="calendario" element={<Calendario />} />
          <Route path="cronograma" element={<Cronograma />} />
          <Route path="grade" element={<Grade />} />
          <Route path="demandas" element={<Demandas />} />
          <Route path="aprovacoes" element={<Aprovacoes />} />
          <Route path="publicacoes" element={<Publicacoes />} />
          <Route path="metricas" element={<Metricas />} />
          <Route path="perfis" element={<Perfis />} />
          <Route path="perfis/:id" element={<PerfilDetalhe />} />
          <Route path="equipe" element={<Equipe />} />
          <Route path="minha-conta" element={<MinhaConta />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  )
}
