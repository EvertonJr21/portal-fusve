-- 202612220001 — Proteção do cadastro de fornecedores + data de alteração (item 141)
--
-- 1) Fornecedores: a regra única "todo logado pode tudo" virou quatro.
--    Ver continua liberado pra todos (cadastro compartilhado, usado em todos os
--    módulos). Criar e alterar exige permissão de editar no módulo OCs, onde fica
--    a tela de cadastro. Apagar de vez só admin — o botão "Excluir" do portal
--    não usa isso: ele só marca `deleted_at`, que é uma alteração.
-- 2) `updated_at` passa a mudar sozinho nas 9 tabelas que tinham a coluna sem o
--    gatilho (a "última alteração" do OPME mostrava sempre a data do cadastro).
-- 3) `permissoes_modulo`: a regra de escrita do admin deixa de valer também pra
--    leitura, que já tem regra própria (aviso do Advisor). O acesso não muda.
--
-- Não altera nem apaga dado. Pode rodar mais de uma vez.
-- Rollback: recriar "authenticated_forns" (202609170001) e
-- "permissoes_modulo_admin_write" (202612100001).

begin;

drop policy if exists "authenticated_forns" on public.forns;
drop policy if exists "forns_select" on public.forns;
drop policy if exists "forns_insert" on public.forns;
drop policy if exists "forns_update" on public.forns;
drop policy if exists "forns_delete" on public.forns;

create policy "forns_select" on public.forns for select to authenticated
  using ((select auth.uid()) is not null);
create policy "forns_insert" on public.forns for insert to authenticated
  with check ((select public.is_admin()) or (select public.pode_editar_modulo('ocs')));
create policy "forns_update" on public.forns for update to authenticated
  using ((select public.is_admin()) or (select public.pode_editar_modulo('ocs')))
  with check ((select public.is_admin()) or (select public.pode_editar_modulo('ocs')));
create policy "forns_delete" on public.forns for delete to authenticated
  using ((select public.is_admin()));

drop policy if exists "permissoes_modulo_admin_write" on public.permissoes_modulo;
drop policy if exists "permissoes_modulo_insert" on public.permissoes_modulo;
drop policy if exists "permissoes_modulo_update" on public.permissoes_modulo;
drop policy if exists "permissoes_modulo_delete" on public.permissoes_modulo;

create policy "permissoes_modulo_insert" on public.permissoes_modulo for insert
  with check ((select public.is_admin()));
create policy "permissoes_modulo_update" on public.permissoes_modulo for update
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "permissoes_modulo_delete" on public.permissoes_modulo for delete
  using ((select public.is_admin()));

do $$
declare t text;
begin
  foreach t in array array['pareceres', 'parecer_anexos', 'contratos', 'contrato_produtos',
    'contrato_comodatos', 'opmes', 'marcas_sugeridas', 'profiles', 'permissoes_modulo']
  loop
    execute format('drop trigger if exists %I on public.%I', t || '_updated_at', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.update_updated_at()',
      t || '_updated_at', t);
  end loop;
end $$;

commit;

-- Verificação (deve trazer 4 linhas: forns_delete, forns_insert, forns_select, forns_update):
--   select policyname from pg_policies where tablename = 'forns' order by 1;
