-- =====================================================================
-- IMAGINE STUDIO :: só administradores mudam função e acesso de alguém
-- (a policy "studio_membros_proprio" deixa cada um editar o próprio nome e foto)
-- =====================================================================
create or replace function studio_protege_membro()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- auth.uid() nulo = chamada do worker (service role)
  if auth.uid() is not null and not studio_is_admin()
     and (new.papel is distinct from old.papel or new.ativo is distinct from old.ativo or new.email is distinct from old.email) then
    raise exception 'Só administradores podem alterar função, e-mail ou acesso';
  end if;
  return new;
end $$;

drop trigger if exists studio_membros_protege on studio_membros;
create trigger studio_membros_protege before update on studio_membros
  for each row execute function studio_protege_membro();
