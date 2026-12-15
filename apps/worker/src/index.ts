import express, { type NextFunction, type Request, type Response } from 'express'
import cors from 'cors'
import cron from 'node-cron'
import crypto from 'node:crypto'
import { env } from './env.js'
import { pool, sb } from './db.js'
import { assinarState, lerState } from './crypto.js'
import { conector } from './conectores/index.js'
import { salvarTokens, renovarTokensProximos } from './contas.js'
import { processarFila } from './jobs/publicar.js'
import { sincronizarConta, sincronizarTodas } from './jobs/metricas.js'

const app = express()
app.use(cors({ origin: [env.appUrl, /localhost:\d+$/] }))
app.use(express.json({ limit: '1mb' }))

type Req = Request & { userId?: string; papel?: string }

/* ------------------------------------------------------------------ auth: JWT do Supabase + membro ativo */
async function auth(req: Req, res: Response, next: NextFunction) {
  const token = req.headers.authorization?.replace(/^Bearer /, '')
  if (!token) return res.status(401).json({ erro: 'Não autenticado' })
  const { data, error } = await sb.auth.getUser(token)
  if (error || !data.user) return res.status(401).json({ erro: 'Sessão inválida' })
  const { data: m } = await sb.from('studio_membros').select('papel, ativo').eq('user_id', data.user.id).maybeSingle()
  if (!m?.ativo) return res.status(403).json({ erro: 'Sem acesso ao Studio' })
  req.userId = data.user.id
  req.papel = m.papel
  next()
}

const h = (fn: (req: Req, res: Response) => Promise<unknown>) => (req: Req, res: Response) =>
  fn(req, res).catch((e) => { console.error(e); res.status(500).json({ erro: (e as Error).message }) })

app.get('/saude', async (_req, res) => {
  const r = await pool.query('select 1').then(() => 'ok').catch((e) => e.message)
  res.json({ ok: true, banco: r, hora: new Date().toISOString() })
})

/* ------------------------------------------------------------------ OAuth Instagram */
app.get('/oauth/instagram/inicio', auth, h(async (req, res) => {
  const perfilId = String(req.query.perfil_id ?? '')
  if (!perfilId) return res.status(400).json({ erro: 'perfil_id obrigatório' })
  if (env.igLoginMode === 'instagram' ? !env.igAppId : !(env.metaAppId && env.igConfigId)) return res.status(500).json({ erro: 'App da Meta não configurado no .env do worker' })
  const state = assinarState({ perfil_id: perfilId, user_id: req.userId! })
  res.json({ url: conector('instagram').urlAutorizacao(state) })
}))

app.get('/oauth/instagram/callback', async (req, res) => {
  let perfilId = ''
  try {
    if (req.query.error) throw new Error(String(req.query.error_description ?? req.query.error))
    const st = lerState(String(req.query.state ?? ''))
    perfilId = st.perfil_id!
    const ig = conector('instagram')
    const tokens = await ig.trocarCodigo(String(req.query.code ?? ''))
    const ids = tokens.contas?.length ? tokens.contas : [tokens.external_id]
    for (const igId of ids) {
      const perfil = await ig.perfil(tokens, igId)
      if (perfil.tipo_conta && !['BUSINESS', 'MEDIA_CREATOR', 'CREATOR'].includes(perfil.tipo_conta)) {
        throw new Error('A conta precisa ser profissional (Empresa ou Criador de conteúdo)')
      }
      const { data: conta, error } = await sb.from('studio_contas_sociais').upsert({
        perfil_id: perfilId, rede: 'instagram', external_id: perfil.external_id, username: perfil.username,
        nome_exibicao: perfil.nome_exibicao, avatar_url: perfil.avatar_url, tipo_conta: perfil.tipo_conta,
        seguidores: perfil.seguidores, status: 'conectada', ultimo_erro: null,
      }, { onConflict: 'rede,external_id' }).select().single()
      if (error) throw new Error(error.message)
      await salvarTokens(conta.id, tokens)
      sincronizarConta(conta.id, { dias: 30, publico: true }).catch((e) => console.error('[sync inicial]', e.message))
    }
    res.redirect(`${env.appUrl}/perfis/${perfilId}?conectado=1`)
  } catch (e) {
    console.error('[oauth]', (e as Error).message)
    res.redirect(`${env.appUrl}/perfis/${perfilId}?erro=${encodeURIComponent((e as Error).message)}`)
  }
})

/* ------------------------------------------------------------------ contas */
app.post('/contas/:id/sincronizar', auth, h(async (req, res) => {
  await sincronizarConta(req.params.id!, { dias: 30, publico: true })
  res.json({ ok: true })
}))

app.delete('/contas/:id', auth, h(async (req, res) => {
  await sb.from('studio_contas_tokens').delete().eq('conta_id', req.params.id!)
  await sb.from('studio_contas_sociais').update({ status: 'desconectada' }).eq('id', req.params.id!)
  await sb.from('studio_publicacoes').update({ status: 'cancelado', erro: 'Conta desconectada' }).eq('conta_id', req.params.id!).eq('status', 'agendado')
  res.json({ ok: true })
}))

/* ------------------------------------------------------------------ equipe */
app.post('/equipe', auth, h(async (req, res) => {
  if (!['admin', 'gestor'].includes(req.papel!)) return res.status(403).json({ erro: 'Só administradores' })
  const { nome, email, papel } = req.body as { nome: string; email: string; papel: string }
  if (!nome || !email) return res.status(400).json({ erro: 'Nome e e-mail obrigatórios' })
  const mail = email.trim().toLowerCase()
  const { rows } = await pool.query<{ id: string }>('select id from auth.users where lower(email) = $1 limit 1', [mail])
  let userId = rows[0]?.id
  let senha: string | undefined
  if (!userId) {
    senha = crypto.randomBytes(6).toString('base64url') + 'A1!'
    const { data, error } = await sb.auth.admin.createUser({ email: mail, password: senha, email_confirm: true, user_metadata: { nome, senha_temporaria: true } })
    if (error) return res.status(400).json({ erro: error.message })
    userId = data.user.id
  }
  const { error } = await sb.from('studio_membros').upsert({ user_id: userId, nome, email: mail, papel: papel || 'social', ativo: true })
  if (error) return res.status(400).json({ erro: error.message })
  res.json({ ok: true, senha_temporaria: senha })
}))

app.post('/equipe/:id/senha', auth, h(async (req, res) => {
  if (!['admin', 'gestor'].includes(req.papel!)) return res.status(403).json({ erro: 'Só administradores' })
  const uid = req.params.id!
  if (uid === req.userId) return res.status(400).json({ erro: 'Para trocar a sua senha, use Minha conta' })
  const { data: m } = await sb.from('studio_membros').select('user_id').eq('user_id', uid).maybeSingle()
  if (!m) return res.status(404).json({ erro: 'Pessoa não faz parte da equipe do Studio' })
  const senha = crypto.randomBytes(6).toString('base64url') + 'A1!'
  const { data: u } = await sb.auth.admin.getUserById(uid)
  const { error } = await sb.auth.admin.updateUserById(uid, {
    password: senha, user_metadata: { ...(u.user?.user_metadata ?? {}), senha_temporaria: true },
  })
  if (error) return res.status(400).json({ erro: error.message })
  res.json({ ok: true, senha_temporaria: senha })
}))

/* ------------------------------------------------------------------ agendamentos */
cron.schedule('* * * * *', () => { processarFila() })
cron.schedule('17 */6 * * *', () => { sincronizarTodas({ dias: 3 }) })
cron.schedule('10 3 * * *', () => { sincronizarTodas({ dias: 30, publico: true }) })
cron.schedule('40 4 * * *', () => { renovarTokensProximos() })

app.listen(env.port, () => console.log(`Imagine Studio worker na porta ${env.port}`))
