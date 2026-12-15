# Imagine Studio

Plataforma de gestão de social media da Imagine: conteúdos, calendário, cronogramas, grade do feed, demandas, preview, aprovação por link, publicação automática e métricas. O MVP usa só o Instagram, mas a arquitetura já está pronta para outras redes.

## Estrutura

```
imagine-studio/
├── apps/
│   ├── web/                     React + Vite + TS + Tailwind (servido por nginx)
│   │   └── src/
│   │       ├── pages/           Dashboard, Conteúdos, Calendário, Cronograma, Grade, Demandas,
│   │       │                    Aprovações, AprovarPublico, Publicações, Métricas, Perfis, Equipe
│   │       ├── components/      ui, layout, preview (Reels/Feed/Story/Grade), conteudo (editor)
│   │       └── redes/registry.ts   regras por rede (formatos, limites, validação)
│   └── worker/                  Node + TS + Express + node-cron
│       └── src/
│           ├── conectores/      tipos.ts (contrato) + instagram.ts
│           ├── jobs/            publicar.ts (fila) e metricas.ts (sync)
│           └── index.ts         rotas e agendamentos
├── supabase/migrations/         001_imagine_studio.sql, 002_gatilhos.sql
├── docker-compose.yml
└── .env.example
```

## Domínios

| Serviço | URL |
|---|---|
| App | https://studio.imaginegroup.com.br |
| Link de aprovação | https://studio.imaginegroup.com.br/aprovar/:token |
| Worker (OAuth e API) | https://studio-api.imaginegroup.com.br |
| Banco, auth, storage, realtime | https://banco.imaginegroup.com.br |

## Como funciona

**Front** fala direto com o Supabase (CRUD, upload, realtime) e chama o worker só para conectar contas, sincronizar métricas e adicionar pessoas à equipe.

**Worker**
- `GET /oauth/instagram/inicio` e `GET /oauth/instagram/callback`: conectam a conta, trocam por token de longa duração e salvam criptografado (AES-256-GCM) em `studio_contas_tokens`
- `POST /contas/:id/sincronizar`, `DELETE /contas/:id`, `POST /equipe`, `GET /saude`
- A cada minuto: pega as publicações vencidas com `FOR UPDATE SKIP LOCKED` e publica. Erro temporário tenta de novo até 3 vezes; erro definitivo notifica a equipe
- A cada 6 horas: métricas dos últimos dias e posts
- 03:10: sincronização completa (30 dias, posts e público)
- 04:40: renova tokens que vencem em menos de 10 dias
- Conteúdo com "publicação manual" ligado: no horário, notifica o responsável em vez de publicar

## Banco

Tabelas com prefixo `studio_` no schema public do Supabase compartilhado. Só usuários com linha ativa em `studio_membros` acessam. O cliente não tem login: o link de aprovação usa as funções `studio_aprovacao_ver` e `studio_aprovacao_responder`, liberadas para `anon`.

Mídias ficam no bucket público `studio-midias` (o Instagram baixa a mídia pela URL na hora de publicar). Anexos ficam no bucket privado `studio-anexos`.

## Deploy (console da Hostinger)

1. **Banco**: rodar `001_imagine_studio.sql` e depois `002_gatilhos.sql` no SQL Editor do Supabase (banco.imaginegroup.com.br)
2. **Primeiro admin**: criar seu usuário no Auth do Supabase (se ainda não existir) e rodar
   `insert into studio_membros (user_id, nome, email, papel) select id, 'Igor Pereira', email, 'admin' from auth.users where email = 'SEU_EMAIL';`
3. **DNS**: apontar `studio` e `studio-api` para o IP da VPS
4. **Código**: `cd /docker && git clone <repo> imagine-studio && cd imagine-studio && cp .env.example .env`
5. **.env**: preencher as chaves (o `TOKEN_ENCRYPTION_KEY` sai de `openssl rand -hex 32`)
6. **Subir**: `docker compose up -d --build`
7. **Testar**: `curl https://studio-api.imaginegroup.com.br/saude`

## App da Meta (Instagram)

Apps criados agora usam o **API setup with Unified login** (`IG_LOGIN_MODE=unificado`). O app precisa pertencer a um portfólio empresarial (o da Imagine).

1. developers.facebook.com → Meus apps → Criar app, vinculado ao portfólio empresarial da Imagine
2. Caso de uso: **Gerenciar mensagens e conteúdo no Instagram** → Personalizar → aba **API setup with Unified login**
3. Permissões: `instagram_basic`, `instagram_content_publish`, `instagram_manage_comments`, `instagram_manage_insights`
4. Passo 1 da aba: criar a configuração com o redirect `https://studio-api.imaginegroup.com.br/oauth/instagram/callback`, copiar a Login URL e pegar o `config_id` dela para `IG_LOGIN_CONFIG_ID`
5. Configurações do app → Básico: copiar o ID do app e a chave secreta para `META_APP_ID` e `META_APP_SECRET`
6. Funções do app → adicionar as contas dos artistas como **Testadores do Instagram** (cada conta aceita o convite no Instagram em Configurações → Apps e sites). Em modo de desenvolvimento funciona sem revisão da Meta

Se o app for antigo e tiver o **API setup with Instagram login**, use `IG_LOGIN_MODE=instagram` com `INSTAGRAM_APP_ID` e `INSTAGRAM_APP_SECRET`.

## Adicionar uma rede nova

1. `apps/worker/src/conectores/<rede>.ts` implementando `Conector`
2. Registrar em `conectores/index.ts`
3. Marcar `disponivel: true` e definir os formatos em `apps/web/src/redes/registry.ts`
4. (opcional) Componente de preview em `components/preview`
