-- =====================================================================
-- IMAGINE STUDIO :: migration inicial
-- Banco: banco.imaginegroup.com.br (Supabase self-hosted, compartilhado)
-- Todas as tabelas usam o prefixo studio_ para não colidir com outros apps
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------
create or replace function studio_touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ---------------------------------------------------------------------
-- 1. EQUIPE
-- ---------------------------------------------------------------------
create table if not exists studio_membros (
  user_id      uuid primary key references auth.users(id) on delete cascade,
  nome         text not null,
  email        text not null,
  avatar_url   text,
  papel        text not null default 'social'
               check (papel in ('admin','gestor','social','designer','editor','videomaker')),
  ativo        boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create or replace function studio_is_membro()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from studio_membros where user_id = auth.uid() and ativo);
$$;

create or replace function studio_is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from studio_membros
                 where user_id = auth.uid() and ativo and papel in ('admin','gestor'));
$$;

-- ---------------------------------------------------------------------
-- 2. PERFIS (artistas / clientes)
-- ---------------------------------------------------------------------
create table if not exists studio_perfis (
  id            uuid primary key default gen_random_uuid(),
  nome          text not null,
  slug          text not null unique,
  avatar_url    text,
  cor           text not null default '#6D28D9',
  descricao     text,
  nicho         text,
  tom_de_voz    text,
  publico_alvo  text,
  hashtags_padrao text[] not null default '{}',
  -- frequência padrão por formato, ex: {"reels":4,"carrossel":2,"post":1,"story":7} por semana
  frequencia    jsonb not null default '{}'::jsonb,
  -- horários preferidos, ex: {"seg":["12:00","19:00"], ...}
  horarios      jsonb not null default '{}'::jsonb,
  ativo         boolean not null default true,
  created_by    uuid references auth.users(id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table if not exists studio_perfil_membros (
  perfil_id  uuid not null references studio_perfis(id) on delete cascade,
  user_id    uuid not null references studio_membros(user_id) on delete cascade,
  funcao     text,
  primary key (perfil_id, user_id)
);

create table if not exists studio_linhas_editoriais (
  id          uuid primary key default gen_random_uuid(),
  perfil_id   uuid not null references studio_perfis(id) on delete cascade,
  nome        text not null,
  descricao   text,
  cor         text not null default '#64748B',
  peso        int not null default 1,       -- usado pelo gerador de cronograma
  ordem       int not null default 0,
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 3. CONTAS SOCIAIS (multi-rede; MVP só instagram)
-- ---------------------------------------------------------------------
create table if not exists studio_contas_sociais (
  id              uuid primary key default gen_random_uuid(),
  perfil_id       uuid not null references studio_perfis(id) on delete cascade,
  rede            text not null check (rede in ('instagram','tiktok','youtube','facebook','linkedin','x')),
  external_id     text not null,
  username        text,
  nome_exibicao   text,
  avatar_url      text,
  tipo_conta      text,                     -- BUSINESS / CREATOR ...
  seguidores      int,
  status          text not null default 'conectada'
                  check (status in ('conectada','expirada','erro','desconectada')),
  ultimo_erro     text,
  ultima_sync_em  timestamptz,
  metadata        jsonb not null default '{}'::jsonb,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (rede, external_id)
);

-- Tokens ficam numa tabela separada SEM policies: só o service role (worker) lê.
create table if not exists studio_contas_tokens (
  conta_id          uuid primary key references studio_contas_sociais(id) on delete cascade,
  access_token_enc  text not null,          -- criptografado no worker (AES-256-GCM)
  refresh_token_enc text,
  expira_em         timestamptz,
  escopos           text[] not null default '{}',
  updated_at        timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 4. CONTEÚDOS
-- ---------------------------------------------------------------------
create table if not exists studio_conteudos (
  id                   uuid primary key default gen_random_uuid(),
  perfil_id            uuid not null references studio_perfis(id) on delete cascade,
  linha_editorial_id   uuid references studio_linhas_editoriais(id) on delete set null,
  cronograma_id        uuid,
  titulo               text not null,
  etapa                text not null default 'ideia'
                       check (etapa in ('ideia','roteiro','gravacao','edicao','aprovacao',
                                        'ajustes','aprovado','agendado','publicado','arquivado')),
  formato              text not null default 'reels'
                       check (formato in ('reels','post','carrossel','story')),
  briefing             text,
  roteiro              text,
  copy                 text,
  hashtags             text[] not null default '{}',
  primeiro_comentario  text,
  referencias          jsonb not null default '[]'::jsonb,   -- [{url, titulo}]
  data_publicacao      timestamptz,
  publicacao_manual    boolean not null default false,       -- música em alta, sticker etc.
  responsavel_id       uuid references studio_membros(user_id) on delete set null,
  prioridade           text not null default 'media' check (prioridade in ('baixa','media','alta','urgente')),
  ordem_kanban         double precision not null default 0,
  created_by           uuid references auth.users(id),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
create index if not exists studio_conteudos_perfil_data_idx on studio_conteudos (perfil_id, data_publicacao);
create index if not exists studio_conteudos_etapa_idx on studio_conteudos (etapa);

create table if not exists studio_conteudo_midias (
  id             uuid primary key default gen_random_uuid(),
  conteudo_id    uuid not null references studio_conteudos(id) on delete cascade,
  tipo           text not null check (tipo in ('imagem','video')),
  storage_path   text not null,
  url_publica    text not null,
  thumbnail_url  text,
  largura        int,
  altura         int,
  duracao_seg    numeric,
  tamanho_bytes  bigint,
  mime_type      text,
  is_capa        boolean not null default false,
  ordem          int not null default 0,
  created_at     timestamptz not null default now()
);

-- histórico de versões da copy / mídia (o que mudou entre aprovações)
create table if not exists studio_conteudo_versoes (
  id           uuid primary key default gen_random_uuid(),
  conteudo_id  uuid not null references studio_conteudos(id) on delete cascade,
  numero       int not null,
  snapshot     jsonb not null,               -- copy, hashtags, midias no momento
  autor_id     uuid references auth.users(id),
  created_at   timestamptz not null default now(),
  unique (conteudo_id, numero)
);

-- em quais contas/redes o conteúdo sai e com quais opções
create table if not exists studio_conteudo_destinos (
  id            uuid primary key default gen_random_uuid(),
  conteudo_id   uuid not null references studio_conteudos(id) on delete cascade,
  conta_id      uuid not null references studio_contas_sociais(id) on delete cascade,
  rede          text not null,
  formato       text not null,
  -- opções específicas da rede, ex instagram:
  -- {"share_to_feed":true,"cover_offset_ms":1200,"user_tags":[...],"location_id":"...","collaborators":[...]}
  opcoes        jsonb not null default '{}'::jsonb,
  created_at    timestamptz not null default now(),
  unique (conteudo_id, conta_id)
);

-- ---------------------------------------------------------------------
-- 5. PUBLICAÇÃO (fila consumida pelo worker)
-- ---------------------------------------------------------------------
create table if not exists studio_publicacoes (
  id              uuid primary key default gen_random_uuid(),
  destino_id      uuid not null references studio_conteudo_destinos(id) on delete cascade,
  conteudo_id     uuid not null references studio_conteudos(id) on delete cascade,
  conta_id        uuid not null references studio_contas_sociais(id) on delete cascade,
  agendado_para   timestamptz not null,
  status          text not null default 'agendado'
                  check (status in ('agendado','processando','publicado','erro','cancelado','manual_pendente','manual_feito')),
  tentativas      int not null default 0,
  container_id    text,                      -- id do container de mídia do instagram
  external_id     text,                      -- id do post publicado
  permalink       text,
  erro            text,
  publicado_em    timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists studio_publicacoes_fila_idx on studio_publicacoes (status, agendado_para);

-- ---------------------------------------------------------------------
-- 6. APROVAÇÃO POR LINK (sem login)
-- ---------------------------------------------------------------------
create table if not exists studio_aprovacoes (
  id               uuid primary key default gen_random_uuid(),
  token            text not null unique default encode(gen_random_bytes(24), 'hex'),
  perfil_id        uuid not null references studio_perfis(id) on delete cascade,
  titulo           text,                      -- ex "Conteúdos da semana 12/01"
  mensagem         text,
  expira_em        timestamptz not null default now() + interval '14 days',
  criado_por       uuid references auth.users(id),
  created_at       timestamptz not null default now()
);

create table if not exists studio_aprovacao_itens (
  id               uuid primary key default gen_random_uuid(),
  aprovacao_id     uuid not null references studio_aprovacoes(id) on delete cascade,
  conteudo_id      uuid not null references studio_conteudos(id) on delete cascade,
  versao_numero    int,
  status           text not null default 'pendente'
                   check (status in ('pendente','aprovado','ajustes')),
  comentario       text,
  nome_aprovador   text,
  respondido_em    timestamptz,
  unique (aprovacao_id, conteudo_id)
);

-- ---------------------------------------------------------------------
-- 7. DEMANDAS
-- ---------------------------------------------------------------------
create table if not exists studio_demandas (
  id              uuid primary key default gen_random_uuid(),
  perfil_id       uuid references studio_perfis(id) on delete cascade,
  conteudo_id     uuid references studio_conteudos(id) on delete set null,
  titulo          text not null,
  descricao       text,
  tipo            text not null default 'geral'
                  check (tipo in ('geral','design','video','copy','gravacao','captacao','relatorio','outro')),
  status          text not null default 'a_fazer'
                  check (status in ('a_fazer','fazendo','revisao','concluida','cancelada')),
  prioridade      text not null default 'media' check (prioridade in ('baixa','media','alta','urgente')),
  responsavel_id  uuid references studio_membros(user_id) on delete set null,
  prazo           timestamptz,
  etiquetas       text[] not null default '{}',
  checklist       jsonb not null default '[]'::jsonb,   -- [{texto, feito}]
  ordem_kanban    double precision not null default 0,
  concluida_em    timestamptz,
  created_by      uuid references auth.users(id),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists studio_demandas_resp_idx on studio_demandas (responsavel_id, status);

create table if not exists studio_anexos (
  id            uuid primary key default gen_random_uuid(),
  demanda_id    uuid references studio_demandas(id) on delete cascade,
  conteudo_id   uuid references studio_conteudos(id) on delete cascade,
  nome          text not null,
  storage_path  text not null,
  url           text not null,
  mime_type     text,
  tamanho_bytes bigint,
  autor_id      uuid references auth.users(id),
  created_at    timestamptz not null default now(),
  check (demanda_id is not null or conteudo_id is not null)
);

create table if not exists studio_comentarios (
  id            uuid primary key default gen_random_uuid(),
  demanda_id    uuid references studio_demandas(id) on delete cascade,
  conteudo_id   uuid references studio_conteudos(id) on delete cascade,
  autor_id      uuid references auth.users(id),
  autor_externo text,                         -- nome do cliente quando vem do link de aprovação
  texto         text not null,
  created_at    timestamptz not null default now(),
  check (demanda_id is not null or conteudo_id is not null)
);

-- ---------------------------------------------------------------------
-- 8. CRONOGRAMAS
-- ---------------------------------------------------------------------
create table if not exists studio_cronogramas (
  id           uuid primary key default gen_random_uuid(),
  perfil_id    uuid not null references studio_perfis(id) on delete cascade,
  inicio       date not null,
  fim          date not null,
  -- regras usadas: frequência, horários, distribuição de linhas editoriais
  regras       jsonb not null default '{}'::jsonb,
  observacoes  text,
  criado_por   uuid references auth.users(id),
  created_at   timestamptz not null default now()
);
alter table studio_conteudos
  drop constraint if exists studio_conteudos_cronograma_fk,
  add constraint studio_conteudos_cronograma_fk
  foreign key (cronograma_id) references studio_cronogramas(id) on delete set null;

-- ---------------------------------------------------------------------
-- 9. MÉTRICAS
-- ---------------------------------------------------------------------
create table if not exists studio_metricas_conta_diario (
  conta_id          uuid not null references studio_contas_sociais(id) on delete cascade,
  data              date not null,
  seguidores        int,
  novos_seguidores  int,
  alcance           int,
  visualizacoes     int,
  contas_engajadas  int,
  interacoes        int,
  visitas_perfil    int,
  cliques_link      int,
  extras            jsonb not null default '{}'::jsonb,
  primary key (conta_id, data)
);

-- todos os posts da conta (publicados pelo Studio ou não): usados na grade e nos rankings
create table if not exists studio_posts (
  id              uuid primary key default gen_random_uuid(),
  conta_id        uuid not null references studio_contas_sociais(id) on delete cascade,
  external_id     text not null,
  publicacao_id   uuid references studio_publicacoes(id) on delete set null,
  conteudo_id     uuid references studio_conteudos(id) on delete set null,
  tipo            text,                       -- REELS / IMAGE / CAROUSEL_ALBUM / STORY
  legenda         text,
  media_url       text,
  thumbnail_url   text,
  permalink       text,
  publicado_em    timestamptz,
  visualizacoes   int,
  alcance         int,
  curtidas        int,
  comentarios     int,
  salvamentos     int,
  compartilhamentos int,
  interacoes      int,
  tempo_medio_seg numeric,
  extras          jsonb not null default '{}'::jsonb,
  metricas_em     timestamptz,
  created_at      timestamptz not null default now(),
  unique (conta_id, external_id)
);
create index if not exists studio_posts_conta_data_idx on studio_posts (conta_id, publicado_em desc);

create table if not exists studio_publico (
  conta_id    uuid not null references studio_contas_sociais(id) on delete cascade,
  coletado_em date not null,
  dimensao    text not null check (dimensao in ('idade_genero','cidade','pais')),
  dados       jsonb not null,
  primary key (conta_id, coletado_em, dimensao)
);

-- ---------------------------------------------------------------------
-- 10. ATIVIDADES E NOTIFICAÇÕES
-- ---------------------------------------------------------------------
create table if not exists studio_atividades (
  id          bigserial primary key,
  perfil_id   uuid references studio_perfis(id) on delete cascade,
  entidade    text not null,                 -- conteudo / demanda / publicacao / aprovacao
  entidade_id uuid not null,
  acao        text not null,                 -- criou / moveu / aprovou / publicou / erro ...
  detalhes    jsonb not null default '{}'::jsonb,
  autor_id    uuid references auth.users(id),
  autor_externo text,
  created_at  timestamptz not null default now()
);
create index if not exists studio_atividades_entidade_idx on studio_atividades (entidade, entidade_id, created_at desc);

create table if not exists studio_notificacoes (
  id          bigserial primary key,
  user_id     uuid not null references studio_membros(user_id) on delete cascade,
  titulo      text not null,
  corpo       text,
  link        text,
  lida        boolean not null default false,
  created_at  timestamptz not null default now()
);
create index if not exists studio_notificacoes_user_idx on studio_notificacoes (user_id, lida, created_at desc);

-- ---------------------------------------------------------------------
-- Triggers de updated_at
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['studio_membros','studio_perfis','studio_contas_sociais',
                           'studio_conteudos','studio_publicacoes','studio_demandas']
  loop
    execute format('drop trigger if exists %I_touch on %I', t, t);
    execute format('create trigger %I_touch before update on %I
                    for each row execute function studio_touch_updated_at()', t, t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- RLS: equipe interna (studio_membros ativos) acessa tudo;
-- tokens sem policy (só service role); anon só via funções abaixo.
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['studio_perfis','studio_perfil_membros','studio_linhas_editoriais',
    'studio_contas_sociais','studio_conteudos','studio_conteudo_midias','studio_conteudo_versoes',
    'studio_conteudo_destinos','studio_publicacoes','studio_aprovacoes','studio_aprovacao_itens',
    'studio_demandas','studio_anexos','studio_comentarios','studio_cronogramas',
    'studio_metricas_conta_diario','studio_posts','studio_publico','studio_atividades']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists %I on %I', t || '_equipe', t);
    execute format('create policy %I on %I for all to authenticated
                    using (studio_is_membro()) with check (studio_is_membro())', t || '_equipe', t);
  end loop;
end $$;

alter table studio_contas_tokens enable row level security;

alter table studio_membros enable row level security;
drop policy if exists studio_membros_ler on studio_membros;
create policy studio_membros_ler on studio_membros for select to authenticated using (studio_is_membro());
drop policy if exists studio_membros_admin on studio_membros;
create policy studio_membros_admin on studio_membros for all to authenticated
  using (studio_is_admin()) with check (studio_is_admin());
drop policy if exists studio_membros_proprio on studio_membros;
create policy studio_membros_proprio on studio_membros for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

alter table studio_notificacoes enable row level security;
drop policy if exists studio_notificacoes_dono on studio_notificacoes;
create policy studio_notificacoes_dono on studio_notificacoes for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------------------------------------------------------------------
-- Funções públicas do link de aprovação (anon)
-- ---------------------------------------------------------------------
create or replace function studio_aprovacao_ver(p_token text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare a studio_aprovacoes; resultado jsonb;
begin
  select * into a from studio_aprovacoes where token = p_token;
  if a.id is null then raise exception 'link_invalido'; end if;
  if a.expira_em < now() then raise exception 'link_expirado'; end if;

  select jsonb_build_object(
    'titulo', a.titulo,
    'mensagem', a.mensagem,
    'expira_em', a.expira_em,
    'perfil', (select jsonb_build_object('nome', p.nome, 'avatar_url', p.avatar_url, 'cor', p.cor,
                 'username', (select username from studio_contas_sociais c
                              where c.perfil_id = p.id and c.rede = 'instagram' limit 1),
                 'conta_avatar', (select avatar_url from studio_contas_sociais c
                              where c.perfil_id = p.id and c.rede = 'instagram' limit 1))
               from studio_perfis p where p.id = a.perfil_id),
    'itens', coalesce((
      select jsonb_agg(jsonb_build_object(
        'conteudo_id', c.id,
        'titulo', c.titulo,
        'formato', c.formato,
        'copy', c.copy,
        'hashtags', c.hashtags,
        'data_publicacao', c.data_publicacao,
        'status', i.status,
        'comentario', i.comentario,
        'respondido_em', i.respondido_em,
        'midias', coalesce((select jsonb_agg(jsonb_build_object(
                    'tipo', m.tipo, 'url', m.url_publica, 'thumbnail_url', m.thumbnail_url,
                    'largura', m.largura, 'altura', m.altura) order by m.ordem)
                  from studio_conteudo_midias m where m.conteudo_id = c.id), '[]'::jsonb)
      ) order by c.data_publicacao nulls last)
      from studio_aprovacao_itens i join studio_conteudos c on c.id = i.conteudo_id
      where i.aprovacao_id = a.id), '[]'::jsonb)
  ) into resultado;
  return resultado;
end $$;

create or replace function studio_aprovacao_responder(
  p_token text, p_conteudo_id uuid, p_status text, p_comentario text, p_nome text)
returns void language plpgsql security definer set search_path = public as $$
declare a studio_aprovacoes;
begin
  if p_status not in ('aprovado','ajustes') then raise exception 'status_invalido'; end if;
  if p_status = 'ajustes' and coalesce(trim(p_comentario),'') = '' then
    raise exception 'comentario_obrigatorio';
  end if;
  select * into a from studio_aprovacoes where token = p_token;
  if a.id is null or a.expira_em < now() then raise exception 'link_invalido'; end if;

  update studio_aprovacao_itens
     set status = p_status, comentario = p_comentario,
         nome_aprovador = left(p_nome, 120), respondido_em = now()
   where aprovacao_id = a.id and conteudo_id = p_conteudo_id;
  if not found then raise exception 'item_invalido'; end if;

  update studio_conteudos
     set etapa = case when p_status = 'aprovado' then 'aprovado' else 'ajustes' end
   where id = p_conteudo_id;

  if coalesce(trim(p_comentario),'') <> '' then
    insert into studio_comentarios (conteudo_id, autor_externo, texto)
    values (p_conteudo_id, coalesce(nullif(trim(p_nome),''), 'Cliente'), p_comentario);
  end if;

  insert into studio_atividades (perfil_id, entidade, entidade_id, acao, detalhes, autor_externo)
  values (a.perfil_id, 'conteudo', p_conteudo_id,
          case when p_status = 'aprovado' then 'aprovou' else 'pediu_ajustes' end,
          jsonb_build_object('comentario', p_comentario), p_nome);

  -- notifica responsáveis do perfil
  insert into studio_notificacoes (user_id, titulo, corpo, link)
  select pm.user_id,
         case when p_status = 'aprovado' then 'Conteúdo aprovado' else 'Ajustes solicitados' end,
         (select titulo from studio_conteudos where id = p_conteudo_id),
         '/conteudos/' || p_conteudo_id
    from studio_perfil_membros pm where pm.perfil_id = a.perfil_id;
end $$;

revoke all on function studio_aprovacao_ver(text) from public;
revoke all on function studio_aprovacao_responder(text, uuid, text, text, text) from public;
grant execute on function studio_aprovacao_ver(text) to anon, authenticated;
grant execute on function studio_aprovacao_responder(text, uuid, text, text, text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- Realtime (kanban, calendário e notificações ao vivo)
-- ---------------------------------------------------------------------
do $$
begin
  begin alter publication supabase_realtime add table studio_conteudos;    exception when others then null; end;
  begin alter publication supabase_realtime add table studio_demandas;     exception when others then null; end;
  begin alter publication supabase_realtime add table studio_publicacoes;  exception when others then null; end;
  begin alter publication supabase_realtime add table studio_notificacoes; exception when others then null; end;
  begin alter publication supabase_realtime add table studio_comentarios;  exception when others then null; end;
end $$;

-- ---------------------------------------------------------------------
-- Storage: bucket público (o Instagram precisa baixar a mídia por URL)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit)
values ('studio-midias', 'studio-midias', true, 1073741824)   -- 1 GB por arquivo
on conflict (id) do nothing;

insert into storage.buckets (id, name, public, file_size_limit)
values ('studio-anexos', 'studio-anexos', false, 524288000)
on conflict (id) do nothing;

drop policy if exists studio_midias_equipe on storage.objects;
create policy studio_midias_equipe on storage.objects for all to authenticated
  using (bucket_id in ('studio-midias','studio-anexos') and studio_is_membro())
  with check (bucket_id in ('studio-midias','studio-anexos') and studio_is_membro());
