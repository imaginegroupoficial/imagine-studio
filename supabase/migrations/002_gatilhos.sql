-- =====================================================================
-- IMAGINE STUDIO :: gatilhos de consistência
-- =====================================================================

-- Se a data de um conteúdo agendado mudar (ex.: arrastado no calendário),
-- a fila de publicação acompanha.
create or replace function studio_sync_agendamento()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.data_publicacao is distinct from old.data_publicacao and new.data_publicacao is not null then
    update studio_publicacoes
       set agendado_para = new.data_publicacao
     where conteudo_id = new.id and status in ('agendado', 'erro');
  end if;
  -- arquivar cancela o que estiver na fila
  if new.etapa = 'arquivado' and old.etapa <> 'arquivado' then
    update studio_publicacoes set status = 'cancelado'
     where conteudo_id = new.id and status in ('agendado', 'erro', 'manual_pendente');
  end if;
  return new;
end $$;

drop trigger if exists studio_conteudos_agendamento on studio_conteudos;
create trigger studio_conteudos_agendamento after update on studio_conteudos
  for each row execute function studio_sync_agendamento();

-- Notifica o responsável quando alguém o atribui a um conteúdo
create or replace function studio_notificar_responsavel()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.responsavel_id is not null and new.responsavel_id is distinct from old.responsavel_id
     and new.responsavel_id <> coalesce(auth.uid(), '00000000-0000-0000-0000-000000000000'::uuid) then
    insert into studio_notificacoes (user_id, titulo, corpo, link)
    values (new.responsavel_id, 'Novo conteúdo com você', new.titulo, '/conteudos/' || new.id);
  end if;
  return new;
end $$;

drop trigger if exists studio_conteudos_responsavel on studio_conteudos;
create trigger studio_conteudos_responsavel after update on studio_conteudos
  for each row execute function studio_notificar_responsavel();
