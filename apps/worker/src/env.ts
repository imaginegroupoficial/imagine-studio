function req(k: string): string {
  const v = process.env[k]
  if (!v) throw new Error(`Variável de ambiente ausente: ${k}`)
  return v
}

export const env = {
  supabaseUrl: req('SUPABASE_URL'),
  serviceKey: req('SUPABASE_SERVICE_ROLE_KEY'),
  databaseUrl: req('DATABASE_URL'),
  tokenKey: req('TOKEN_ENCRYPTION_KEY'),
  igLoginMode: (process.env.IG_LOGIN_MODE ?? 'unificado') as 'unificado' | 'instagram',
  metaAppId: process.env.META_APP_ID ?? '',
  metaAppSecret: process.env.META_APP_SECRET ?? '',
  igConfigId: process.env.IG_LOGIN_CONFIG_ID ?? '',
  igAppId: process.env.INSTAGRAM_APP_ID ?? '',
  igAppSecret: process.env.INSTAGRAM_APP_SECRET ?? '',
  igRedirect: process.env.INSTAGRAM_REDIRECT_URI ?? '',
  igApiVersion: process.env.IG_API_VERSION ?? 'v27.0',
  appUrl: process.env.APP_URL ?? 'https://studio.imaginegroup.com.br',
  port: Number(process.env.PORT ?? 3000),
}
