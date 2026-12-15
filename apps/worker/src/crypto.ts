import crypto from 'node:crypto'
import { env } from './env.js'

const KEY = Buffer.from(env.tokenKey, 'hex')
if (KEY.length !== 32) throw new Error('TOKEN_ENCRYPTION_KEY precisa ter 64 caracteres hex (openssl rand -hex 32)')

/** AES-256-GCM: iv(12) + tag(16) + dados, em base64. */
export function cifrar(texto: string): string {
  const iv = crypto.randomBytes(12)
  const c = crypto.createCipheriv('aes-256-gcm', KEY, iv)
  const dados = Buffer.concat([c.update(texto, 'utf8'), c.final()])
  return Buffer.concat([iv, c.getAuthTag(), dados]).toString('base64')
}

export function decifrar(b64: string): string {
  const buf = Buffer.from(b64, 'base64')
  const d = crypto.createDecipheriv('aes-256-gcm', KEY, buf.subarray(0, 12))
  d.setAuthTag(buf.subarray(12, 28))
  return Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString('utf8')
}

/** state do OAuth assinado com HMAC para evitar CSRF e carregar o perfil_id. */
export function assinarState(dados: Record<string, string>): string {
  const corpo = Buffer.from(JSON.stringify({ ...dados, t: Date.now() })).toString('base64url')
  const sig = crypto.createHmac('sha256', KEY).update(corpo).digest('base64url')
  return `${corpo}.${sig}`
}

export function lerState(state: string): Record<string, string> {
  const [corpo, sig] = state.split('.')
  if (!corpo || !sig) throw new Error('state inválido')
  const esperado = crypto.createHmac('sha256', KEY).update(corpo).digest('base64url')
  if (sig.length !== esperado.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(esperado))) throw new Error('state inválido')
  const d = JSON.parse(Buffer.from(corpo, 'base64url').toString()) as Record<string, string> & { t: number }
  if (Date.now() - Number(d.t) > 15 * 60_000) throw new Error('state expirado')
  return d
}
