-- Item 125 do backlog — revisão de back end (10/12/2026).
--
-- Achados do verificador do Supabase (as mesmas checagens do Advisor), rodado
-- numa cópia local do banco montada a partir de todas as migrations deste
-- repositório. Nenhum dado é alterado; só regras de acesso, permissões de
-- funções e um índice/chave.
--
-- 1. Regras antigas `auth_<tabela>` (liberam tudo pra qualquer conta logada):
--    a reconstrução de 202608300001 cria com esse nome; a 202609220005 só
--    apagou as `authenticated_<tabela>`. Se alguma existir em produção, ela se
--    soma (OR) às regras de dono e anula o isolamento entre usuários. Aqui são
--    apagadas por garantia (não faz nada se não existirem).
-- 2. Desempenho das regras de acesso (lint "auth_rls_initplan"): as 52 regras
--    chamavam auth.uid(), is_admin() e pode_ver/editar_modulo() uma vez POR
--    LINHA. Envolvidas em (select ...), o Postgres calcula uma vez por consulta.
--    Mesma regra de acesso, só a forma de avaliação.
-- 3. Funções de gatilho (trigger) não precisam ser chamáveis pela API:
--    retirado o EXECUTE de public/anon/authenticated. Os gatilhos continuam
--    disparando normalmente (o Postgres só confere essa permissão ao criar o
--    gatilho).
-- 4. PDFs no Storage: qualquer conta logada podia listar, baixar e APAGAR o
--    PDF de parecer/contrato de outra conta. Agora segue o mesmo dono da
--    linha (parecer pelo código na pasta, contrato pelo id na pasta), com
--    admin vendo tudo.
-- 5. Índice da chave estrangeira links_consulta_pareceres.criado_por e chave
--    primária em marcas_sugeridas (estava sem nenhuma desde 202609220005).
-- 6. Extensão unaccent sai do schema public (lint "extension_in_public");
--    não é usada por nenhuma função ou tela hoje.
--
-- Rollback: recriar as regras com o texto das migrations anteriores.

begin;

-- ── 1. Regras antigas que liberam tudo ─────────────────────────────────
drop policy if exists "auth_ocs" on public.ocs;
drop policy if exists "auth_sols" on public.sols;
drop policy if exists "auth_forns" on public.forns;
drop policy if exists "auth_hist_oc" on public.hist_oc;
drop policy if exists "auth_pareceres" on public.pareceres;
drop policy if exists "auth_contratos" on public.contratos;
drop policy if exists "auth_contrato_produtos" on public.contrato_produtos;

-- ── 2. Regras de acesso avaliadas uma vez por consulta ────────────────
drop policy if exists "admin_auditoria_select" on public.admin_auditoria;
create policy "admin_auditoria_select" on public.admin_auditoria for select
  using ((select public.is_admin()));

drop policy if exists "contrato_comodatos_delete" on public.contrato_comodatos;
create policy "contrato_comodatos_delete" on public.contrato_comodatos for delete
  using (((select public.is_admin()) OR ((EXISTS ( SELECT 1
   FROM public.contratos c
  WHERE ((c.id = contrato_comodatos.contrato_id) AND (c.owner_id = (select auth.uid()))))) AND (select public.pode_editar_modulo('contratos')))));

drop policy if exists "contrato_comodatos_insert" on public.contrato_comodatos;
create policy "contrato_comodatos_insert" on public.contrato_comodatos for insert
  with check (((select public.is_admin()) OR ((EXISTS ( SELECT 1
   FROM public.contratos c
  WHERE ((c.id = contrato_comodatos.contrato_id) AND (c.owner_id = (select auth.uid()))))) AND (select public.pode_editar_modulo('contratos')))));

drop policy if exists "contrato_comodatos_select" on public.contrato_comodatos;
create policy "contrato_comodatos_select" on public.contrato_comodatos for select
  using (((select public.is_admin()) OR ((EXISTS ( SELECT 1
   FROM public.contratos c
  WHERE ((c.id = contrato_comodatos.contrato_id) AND (c.owner_id = (select auth.uid()))))) AND (select public.pode_ver_modulo('contratos')))));

drop policy if exists "contrato_comodatos_update" on public.contrato_comodatos;
create policy "contrato_comodatos_update" on public.contrato_comodatos for update
  using (((select public.is_admin()) OR ((EXISTS ( SELECT 1
   FROM public.contratos c
  WHERE ((c.id = contrato_comodatos.contrato_id) AND (c.owner_id = (select auth.uid()))))) AND (select public.pode_editar_modulo('contratos')))));

drop policy if exists "contrato_produtos_delete" on public.contrato_produtos;
create policy "contrato_produtos_delete" on public.contrato_produtos for delete
  using (((select public.is_admin()) OR ((EXISTS ( SELECT 1
   FROM public.contratos c
  WHERE ((c.id = contrato_produtos.contrato_id) AND (c.owner_id = (select auth.uid()))))) AND (select public.pode_editar_modulo('contratos')))));

drop policy if exists "contrato_produtos_insert" on public.contrato_produtos;
create policy "contrato_produtos_insert" on public.contrato_produtos for insert
  with check (((select public.is_admin()) OR (select public.pode_editar_modulo('contratos'))));

drop policy if exists "contrato_produtos_select" on public.contrato_produtos;
create policy "contrato_produtos_select" on public.contrato_produtos for select
  using (((select public.is_admin()) OR ((EXISTS ( SELECT 1
   FROM public.contratos c
  WHERE ((c.id = contrato_produtos.contrato_id) AND (c.owner_id = (select auth.uid()))))) AND (select public.pode_ver_modulo('contratos')))));

drop policy if exists "contrato_produtos_update" on public.contrato_produtos;
create policy "contrato_produtos_update" on public.contrato_produtos for update
  using (((select public.is_admin()) OR ((EXISTS ( SELECT 1
   FROM public.contratos c
  WHERE ((c.id = contrato_produtos.contrato_id) AND (c.owner_id = (select auth.uid()))))) AND (select public.pode_editar_modulo('contratos')))));

drop policy if exists "contratos_delete" on public.contratos;
create policy "contratos_delete" on public.contratos for delete
  using (((select public.is_admin()) OR ((owner_id = (select auth.uid())) AND (select public.pode_editar_modulo('contratos')))));

drop policy if exists "contratos_insert" on public.contratos;
create policy "contratos_insert" on public.contratos for insert
  with check (((select public.is_admin()) OR (select public.pode_editar_modulo('contratos'))));

drop policy if exists "contratos_select" on public.contratos;
create policy "contratos_select" on public.contratos for select
  using (((select public.is_admin()) OR ((owner_id = (select auth.uid())) AND (select public.pode_ver_modulo('contratos')))));

drop policy if exists "contratos_update" on public.contratos;
create policy "contratos_update" on public.contratos for update
  using (((select public.is_admin()) OR ((owner_id = (select auth.uid())) AND (select public.pode_editar_modulo('contratos')))))
  with check (((select public.is_admin()) OR ((owner_id = (select auth.uid())) AND (select public.pode_editar_modulo('contratos')))));

drop policy if exists "erros_app_delete" on public.erros_app;
create policy "erros_app_delete" on public.erros_app for delete
  using ((select public.is_admin()));

drop policy if exists "erros_app_insert" on public.erros_app;
create policy "erros_app_insert" on public.erros_app for insert
  with check (((select auth.uid()) IS NOT NULL));

drop policy if exists "erros_app_select" on public.erros_app;
create policy "erros_app_select" on public.erros_app for select
  using ((select public.is_admin()));

drop policy if exists "hist_oc_delete" on public.hist_oc;
create policy "hist_oc_delete" on public.hist_oc for delete
  using (((select public.is_admin()) OR ((EXISTS ( SELECT 1
   FROM public.ocs o
  WHERE ((o.id = hist_oc.oc_id) AND (o.owner_id = (select auth.uid()))))) AND (select public.pode_editar_modulo('ocs')))));

drop policy if exists "hist_oc_insert" on public.hist_oc;
create policy "hist_oc_insert" on public.hist_oc for insert
  with check (((select public.is_admin()) OR (select public.pode_editar_modulo('ocs'))));

drop policy if exists "hist_oc_select" on public.hist_oc;
create policy "hist_oc_select" on public.hist_oc for select
  using (((select public.is_admin()) OR ((EXISTS ( SELECT 1
   FROM public.ocs o
  WHERE ((o.id = hist_oc.oc_id) AND (o.owner_id = (select auth.uid()))))) AND (select public.pode_ver_modulo('ocs')))));

drop policy if exists "hist_oc_update" on public.hist_oc;
create policy "hist_oc_update" on public.hist_oc for update
  using (((select public.is_admin()) OR ((EXISTS ( SELECT 1
   FROM public.ocs o
  WHERE ((o.id = hist_oc.oc_id) AND (o.owner_id = (select auth.uid()))))) AND (select public.pode_editar_modulo('ocs')))));

drop policy if exists "historico_alteracoes_select" on public.historico_alteracoes;
create policy "historico_alteracoes_select" on public.historico_alteracoes for select
  using (((select public.is_admin()) OR (user_id = (select auth.uid())) OR ((tabela = 'ocs'::text) AND (EXISTS ( SELECT 1
   FROM public.ocs o
  WHERE (((o.id)::text = historico_alteracoes.registro_id) AND (o.owner_id = (select auth.uid())))))) OR ((tabela = 'contratos'::text) AND (EXISTS ( SELECT 1
   FROM public.contratos c
  WHERE (((c.id)::text = historico_alteracoes.registro_id) AND (c.owner_id = (select auth.uid()))))))));

drop policy if exists "links_consulta_insert" on public.links_consulta_pareceres;
create policy "links_consulta_insert" on public.links_consulta_pareceres for insert
  with check ((select public.is_admin()));

drop policy if exists "links_consulta_select" on public.links_consulta_pareceres;
create policy "links_consulta_select" on public.links_consulta_pareceres for select
  using ((select public.is_admin()));

drop policy if exists "links_consulta_update" on public.links_consulta_pareceres;
create policy "links_consulta_update" on public.links_consulta_pareceres for update
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

drop policy if exists "marcas_sugeridas_delete" on public.marcas_sugeridas;
create policy "marcas_sugeridas_delete" on public.marcas_sugeridas for delete
  using (((select public.is_admin()) OR ((owner_id = (select auth.uid())) AND (select public.pode_editar_modulo('pareceres')))));

drop policy if exists "marcas_sugeridas_insert" on public.marcas_sugeridas;
create policy "marcas_sugeridas_insert" on public.marcas_sugeridas for insert
  with check (((select public.is_admin()) OR (select public.pode_editar_modulo('pareceres'))));

drop policy if exists "marcas_sugeridas_select" on public.marcas_sugeridas;
create policy "marcas_sugeridas_select" on public.marcas_sugeridas for select
  using (((select public.is_admin()) OR ((owner_id = (select auth.uid())) AND (select public.pode_ver_modulo('pareceres')))));

drop policy if exists "marcas_sugeridas_update" on public.marcas_sugeridas;
create policy "marcas_sugeridas_update" on public.marcas_sugeridas for update
  using (((select public.is_admin()) OR ((owner_id = (select auth.uid())) AND (select public.pode_editar_modulo('pareceres')))))
  with check (((select public.is_admin()) OR ((owner_id = (select auth.uid())) AND (select public.pode_editar_modulo('pareceres')))));

drop policy if exists "ocs_delete" on public.ocs;
create policy "ocs_delete" on public.ocs for delete
  using (((select public.is_admin()) OR ((owner_id = (select auth.uid())) AND (select public.pode_editar_modulo('ocs')))));

drop policy if exists "ocs_insert" on public.ocs;
create policy "ocs_insert" on public.ocs for insert
  with check (((select public.is_admin()) OR (select public.pode_editar_modulo('ocs'))));

drop policy if exists "ocs_select" on public.ocs;
create policy "ocs_select" on public.ocs for select
  using (((select public.is_admin()) OR ((owner_id = (select auth.uid())) AND (select public.pode_ver_modulo('ocs')))));

drop policy if exists "ocs_update" on public.ocs;
create policy "ocs_update" on public.ocs for update
  using (((select public.is_admin()) OR ((owner_id = (select auth.uid())) AND (select public.pode_editar_modulo('ocs')))))
  with check (((select public.is_admin()) OR ((owner_id = (select auth.uid())) AND (select public.pode_editar_modulo('ocs')))));

drop policy if exists "opmes_delete" on public.opmes;
create policy "opmes_delete" on public.opmes for delete
  using (((select public.is_admin()) OR ((owner_id = (select auth.uid())) AND (select public.pode_editar_modulo('opmes')))));

drop policy if exists "opmes_insert" on public.opmes;
create policy "opmes_insert" on public.opmes for insert
  with check (((select public.is_admin()) OR (select public.pode_editar_modulo('opmes'))));

drop policy if exists "opmes_select" on public.opmes;
create policy "opmes_select" on public.opmes for select
  using (((select public.is_admin()) OR ((owner_id = (select auth.uid())) AND (select public.pode_ver_modulo('opmes')))));

drop policy if exists "opmes_update" on public.opmes;
create policy "opmes_update" on public.opmes for update
  using (((select public.is_admin()) OR ((owner_id = (select auth.uid())) AND (select public.pode_editar_modulo('opmes')))))
  with check (((select public.is_admin()) OR ((owner_id = (select auth.uid())) AND (select public.pode_editar_modulo('opmes')))));

drop policy if exists "parecer_anexos_delete" on public.parecer_anexos;
create policy "parecer_anexos_delete" on public.parecer_anexos for delete
  using (((select public.is_admin()) OR ((EXISTS ( SELECT 1
   FROM public.pareceres pa
  WHERE ((pa.cod = parecer_anexos.parecer_cod) AND (pa.owner_id = (select auth.uid()))))) AND (select public.pode_editar_modulo('pareceres')))));

drop policy if exists "parecer_anexos_insert" on public.parecer_anexos;
create policy "parecer_anexos_insert" on public.parecer_anexos for insert
  with check (((select public.is_admin()) OR (select public.pode_editar_modulo('pareceres'))));

drop policy if exists "parecer_anexos_select" on public.parecer_anexos;
create policy "parecer_anexos_select" on public.parecer_anexos for select
  using (((select public.is_admin()) OR ((EXISTS ( SELECT 1
   FROM public.pareceres pa
  WHERE ((pa.cod = parecer_anexos.parecer_cod) AND (pa.owner_id = (select auth.uid()))))) AND (select public.pode_ver_modulo('pareceres')))));

drop policy if exists "parecer_anexos_update" on public.parecer_anexos;
create policy "parecer_anexos_update" on public.parecer_anexos for update
  using (((select public.is_admin()) OR ((EXISTS ( SELECT 1
   FROM public.pareceres pa
  WHERE ((pa.cod = parecer_anexos.parecer_cod) AND (pa.owner_id = (select auth.uid()))))) AND (select public.pode_editar_modulo('pareceres')))));

drop policy if exists "pareceres_delete" on public.pareceres;
create policy "pareceres_delete" on public.pareceres for delete
  using (((select public.is_admin()) OR ((owner_id = (select auth.uid())) AND (select public.pode_editar_modulo('pareceres')))));

drop policy if exists "pareceres_insert" on public.pareceres;
create policy "pareceres_insert" on public.pareceres for insert
  with check (((select public.is_admin()) OR (select public.pode_editar_modulo('pareceres'))));

drop policy if exists "pareceres_select" on public.pareceres;
create policy "pareceres_select" on public.pareceres for select
  using (((select public.is_admin()) OR ((owner_id = (select auth.uid())) AND (select public.pode_ver_modulo('pareceres')))));

drop policy if exists "pareceres_update" on public.pareceres;
create policy "pareceres_update" on public.pareceres for update
  using (((select public.is_admin()) OR ((owner_id = (select auth.uid())) AND (select public.pode_editar_modulo('pareceres')))))
  with check (((select public.is_admin()) OR ((owner_id = (select auth.uid())) AND (select public.pode_editar_modulo('pareceres')))));

drop policy if exists "permissoes_modulo_admin_write" on public.permissoes_modulo;
create policy "permissoes_modulo_admin_write" on public.permissoes_modulo for all
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

drop policy if exists "permissoes_modulo_select" on public.permissoes_modulo;
create policy "permissoes_modulo_select" on public.permissoes_modulo for select
  using (((user_id = (select auth.uid())) OR (select public.is_admin())));

drop policy if exists "profiles_select" on public.profiles;
create policy "profiles_select" on public.profiles for select
  using (((id = (select auth.uid())) OR (select public.is_admin())));

drop policy if exists "profiles_update_admin" on public.profiles;
create policy "profiles_update_admin" on public.profiles for update
  using ((select public.is_admin()));

drop policy if exists "sols_delete" on public.sols;
create policy "sols_delete" on public.sols for delete
  using (((select public.is_admin()) OR ((owner_id = (select auth.uid())) AND (select public.pode_editar_modulo('ocs')))));

drop policy if exists "sols_insert" on public.sols;
create policy "sols_insert" on public.sols for insert
  with check (((select public.is_admin()) OR (select public.pode_editar_modulo('ocs'))));

drop policy if exists "sols_select" on public.sols;
create policy "sols_select" on public.sols for select
  using (((select public.is_admin()) OR ((owner_id = (select auth.uid())) AND (select public.pode_ver_modulo('ocs')))));

drop policy if exists "sols_update" on public.sols;
create policy "sols_update" on public.sols for update
  using (((select public.is_admin()) OR ((owner_id = (select auth.uid())) AND (select public.pode_editar_modulo('ocs')))))
  with check (((select public.is_admin()) OR ((owner_id = (select auth.uid())) AND (select public.pode_editar_modulo('ocs')))));


-- ── 3. Funções de gatilho fora da API ─────────────────────────────────
revoke execute on function public.update_updated_at() from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.registrar_alteracao() from public, anon, authenticated;
revoke execute on function public.registrar_alteracao_produto() from public, anon, authenticated;
revoke execute on function public.audit_permissoes() from public, anon, authenticated;
revoke execute on function public.audit_profiles() from public, anon, authenticated;

-- ── 4. PDFs do Storage seguem o dono do registro ──────────────────────
-- Mesma limpeza de `sanitizarParaStorage()` (src/repositories/parecerRepository.ts),
-- que monta a 1ª pasta do caminho a partir do código do parecer.
create or replace function public.pasta_storage(texto text)
returns text language sql immutable set search_path = '' as $$
  select regexp_replace(regexp_replace(normalize(texto, NFD), '[̀-ͯ]', '', 'g'), '[^a-zA-Z0-9._-]', '_', 'g')
$$;

create or replace function public.pode_pdf_parecer(caminho text, editar boolean)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_admin() or (
    (case when editar then public.pode_editar_modulo('pareceres') else public.pode_ver_modulo('pareceres') end)
    and exists (
      select 1 from public.pareceres p
      where public.pasta_storage(p.cod) = split_part(caminho, '/', 1)
        and p.owner_id = auth.uid()
    )
  )
$$;

create or replace function public.pode_pdf_contrato(caminho text, editar boolean)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_admin() or (
    (case when editar then public.pode_editar_modulo('contratos') else public.pode_ver_modulo('contratos') end)
    and exists (
      select 1 from public.contratos c
      where c.id::text = split_part(caminho, '/', 1)
        and c.owner_id = auth.uid()
    )
  )
$$;

revoke execute on function public.pode_pdf_parecer(text, boolean) from public, anon;
revoke execute on function public.pode_pdf_contrato(text, boolean) from public, anon;
grant execute on function public.pode_pdf_parecer(text, boolean) to authenticated;
grant execute on function public.pode_pdf_contrato(text, boolean) to authenticated;

drop policy if exists "auth_select_pareceres_pdfs" on storage.objects;
drop policy if exists "auth_insert_pareceres_pdfs" on storage.objects;
drop policy if exists "auth_update_pareceres_pdfs" on storage.objects;
drop policy if exists "auth_delete_pareceres_pdfs" on storage.objects;
create policy "auth_select_pareceres_pdfs" on storage.objects for select to authenticated
  using (bucket_id = 'pareceres-pdfs' and public.pode_pdf_parecer(name, false));
create policy "auth_insert_pareceres_pdfs" on storage.objects for insert to authenticated
  with check (bucket_id = 'pareceres-pdfs' and public.pode_pdf_parecer(name, true));
create policy "auth_update_pareceres_pdfs" on storage.objects for update to authenticated
  using (bucket_id = 'pareceres-pdfs' and public.pode_pdf_parecer(name, true));
create policy "auth_delete_pareceres_pdfs" on storage.objects for delete to authenticated
  using (bucket_id = 'pareceres-pdfs' and public.pode_pdf_parecer(name, true));

drop policy if exists "auth_select_contratos_pdfs" on storage.objects;
drop policy if exists "auth_insert_contratos_pdfs" on storage.objects;
drop policy if exists "auth_update_contratos_pdfs" on storage.objects;
drop policy if exists "auth_delete_contratos_pdfs" on storage.objects;
create policy "auth_select_contratos_pdfs" on storage.objects for select to authenticated
  using (bucket_id = 'contratos-pdfs' and public.pode_pdf_contrato(name, false));
create policy "auth_insert_contratos_pdfs" on storage.objects for insert to authenticated
  with check (bucket_id = 'contratos-pdfs' and public.pode_pdf_contrato(name, true));
create policy "auth_update_contratos_pdfs" on storage.objects for update to authenticated
  using (bucket_id = 'contratos-pdfs' and public.pode_pdf_contrato(name, true));
create policy "auth_delete_contratos_pdfs" on storage.objects for delete to authenticated
  using (bucket_id = 'contratos-pdfs' and public.pode_pdf_contrato(name, true));

-- ── 5. Índice e chave primária ────────────────────────────────────────
create index if not exists idx_links_consulta_pareceres_criado_por
  on public.links_consulta_pareceres(criado_por);

alter table public.marcas_sugeridas add column if not exists id uuid not null default gen_random_uuid();
do $$ begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.marcas_sugeridas'::regclass and contype = 'p') then
    alter table public.marcas_sugeridas add constraint marcas_sugeridas_pkey primary key (id);
  end if;
end $$;

-- ── 6. unaccent fora do public ────────────────────────────────────────
create schema if not exists extensions;
do $$ begin
  if exists (select 1 from pg_extension where extname = 'unaccent' and extnamespace = 'public'::regnamespace) then
    alter extension unaccent set schema extensions;
  end if;
end $$;

commit;

-- Verificação (deve voltar 0 linhas):
-- select tablename, policyname from pg_policies
-- where schemaname = 'public' and policyname in
--   ('auth_ocs','auth_sols','auth_forns','auth_hist_oc','auth_pareceres','auth_contratos','auth_contrato_produtos');
