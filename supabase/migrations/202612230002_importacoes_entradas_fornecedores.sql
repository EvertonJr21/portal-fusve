-- 202612230002 — Histórico de importações, entradas de cada OC e fornecedores que faltavam
-- (item 150 do backlog)
--
-- 1. `importacoes`: uma linha por relatório importado (quem, quando, arquivo e o
--    que mudou). Só leitura depois de gravada.
-- 2. `oc_entradas`: cada entrada do MV com a sua data. Antes a OC guardava só a
--    última data e os números juntos num texto.
-- 3. Cadastra os fornecedores citados em OCs que não estavam em `forns` e
--    preenche o código nas OCs que só tinham o nome.
--
-- Pode rodar mais de uma vez. Não apaga nada.

begin;

-- ── 1. Histórico de importações ────────────────────────────────────────────

create table if not exists public.importacoes (
  id           bigint generated always as identity primary key,
  tipo         text not null check (tipo in ('ocs', 'sols', 'acompanhamento')),
  situacao     text not null check (situacao in ('concluida', 'com_erros', 'erro', 'outro_hospital')),
  origem       text not null default 'tela' check (origem in ('tela', 'programa')),
  hospital_id  text not null check (hospital_id in ('huv', 'mkr')),
  arquivos     text[] not null default '{}',
  novas        integer not null default 0,
  atualizadas  integer not null default 0,
  sem_mudanca  integer not null default 0,
  ignoradas    integer not null default 0,
  falhas       integer not null default 0,
  resumo       text not null default '',
  detalhes     text[] not null default '{}',
  user_id      uuid default auth.uid() references auth.users(id) on delete set null,
  user_email   text not null default coalesce(auth.jwt() ->> 'email', ''),
  created_at   timestamptz not null default now()
);

create index if not exists idx_importacoes_hospital_data on public.importacoes (hospital_id, created_at desc);
create index if not exists idx_importacoes_user on public.importacoes (user_id);

alter table public.importacoes enable row level security;
alter table public.importacoes force row level security;

drop policy if exists "importacoes_select" on public.importacoes;
create policy "importacoes_select" on public.importacoes for select to authenticated
  using ((select public.is_admin()) or (user_id = (select auth.uid()) and (select public.pode_ver_modulo('ocs'))));

drop policy if exists "importacoes_insert" on public.importacoes;
create policy "importacoes_insert" on public.importacoes for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.pode_editar_modulo('ocs')));

revoke all on public.importacoes from anon, authenticated;
grant select, insert on public.importacoes to authenticated;

-- ── 2. Entradas de cada OC ─────────────────────────────────────────────────

create table if not exists public.oc_entradas (
  oc_id       bigint not null references public.ocs(id) on delete cascade,
  numero      text not null,
  -- Nula só no que veio de antes desta tabela: a data não tinha sido guardada.
  data        date,
  created_at  timestamptz not null default now(),
  primary key (oc_id, numero)
);

alter table public.oc_entradas enable row level security;
alter table public.oc_entradas force row level security;

-- Quem vê ou altera a OC vê ou altera as entradas dela.
drop policy if exists "oc_entradas_select" on public.oc_entradas;
create policy "oc_entradas_select" on public.oc_entradas for select to authenticated
  using ((select public.is_admin()) or ((select public.pode_ver_modulo('ocs')) and exists (
    select 1 from public.ocs o where o.id = oc_entradas.oc_id and o.owner_id = (select auth.uid()))));

drop policy if exists "oc_entradas_insert" on public.oc_entradas;
create policy "oc_entradas_insert" on public.oc_entradas for insert to authenticated
  with check ((select public.is_admin()) or ((select public.pode_editar_modulo('ocs')) and exists (
    select 1 from public.ocs o where o.id = oc_entradas.oc_id and o.owner_id = (select auth.uid()))));

drop policy if exists "oc_entradas_update" on public.oc_entradas;
create policy "oc_entradas_update" on public.oc_entradas for update to authenticated
  using ((select public.is_admin()) or ((select public.pode_editar_modulo('ocs')) and exists (
    select 1 from public.ocs o where o.id = oc_entradas.oc_id and o.owner_id = (select auth.uid()))))
  with check ((select public.is_admin()) or ((select public.pode_editar_modulo('ocs')) and exists (
    select 1 from public.ocs o where o.id = oc_entradas.oc_id and o.owner_id = (select auth.uid()))));

drop policy if exists "oc_entradas_delete" on public.oc_entradas;
create policy "oc_entradas_delete" on public.oc_entradas for delete to authenticated
  using ((select public.is_admin()) or ((select public.pode_editar_modulo('ocs')) and exists (
    select 1 from public.ocs o where o.id = oc_entradas.oc_id and o.owner_id = (select auth.uid()))));

revoke all on public.oc_entradas from anon, authenticated;
grant select, insert, update, delete on public.oc_entradas to authenticated;

-- Grava as entradas lidas de um relatório: [{"oc_id":1,"numero":"2","data":"2026-01-31"}].
-- Para cada OC citada, fica o que está no relatório (entrada estornada no MV sai).
-- Devolve quantas entraram ou mudaram de data.
create or replace function public.gravar_entradas_oc(p_entradas jsonb)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_total integer;
begin
  delete from public.oc_entradas e
   using (select distinct (x ->> 'oc_id')::bigint as oc_id from jsonb_array_elements(p_entradas) x) a
   where e.oc_id = a.oc_id
     and not exists (
       select 1 from jsonb_array_elements(p_entradas) y
        where (y ->> 'oc_id')::bigint = e.oc_id and y ->> 'numero' = e.numero);

  with gravadas as (
    insert into public.oc_entradas (oc_id, numero, data)
    select distinct on (1, 2) (x ->> 'oc_id')::bigint, x ->> 'numero', (x ->> 'data')::date
      from jsonb_array_elements(p_entradas) x
     order by 1, 2
    on conflict (oc_id, numero) do update set data = excluded.data
      where public.oc_entradas.data is distinct from excluded.data
    returning 1
  )
  select count(*) into v_total from gravadas;
  return v_total;
end;
$$;

revoke all on function public.gravar_entradas_oc(jsonb) from public, anon;
grant execute on function public.gravar_entradas_oc(jsonb) to authenticated;

-- O que já foi importado. A data guardada na OC é a da última entrada, então só
-- ela é conhecida; as anteriores ganham data ao importar o Acompanhamento de novo.
insert into public.oc_entradas (oc_id, numero, data)
select o.id, trim(n.numero),
       case when n.ordem = n.total and o.data_entrega_origem = 'mv' then o.data_entrega_real_date end
  from public.ocs o
  cross join lateral (
    select numero, ordem, count(*) over () as total
      from unnest(string_to_array(o.entrada_mv, ',')) with ordinality as t(numero, ordem)
  ) n
 where coalesce(trim(o.entrada_mv), '') <> '' and trim(n.numero) <> ''
on conflict (oc_id, numero) do nothing;

-- ── 3. Fornecedores que faltavam ───────────────────────────────────────────

-- OC cancelada não conta: uma delas é de um fornecedor de teste do Bionexo.
insert into public.forns (id, nome, email, wpp)
select distinct on (o.fornecedor_id) o.fornecedor_id, upper(trim(o.fornecedor_nome)), '', ''
  from public.ocs o
 where o.fornecedor_id > 0
   and coalesce(trim(o.fornecedor_nome), '') <> ''
   and o.deleted_at is null
   and o.sit is distinct from 'Cancelada'
   and not exists (select 1 from public.forns f where f.id = o.fornecedor_id)
 order by o.fornecedor_id, o.id desc
on conflict (id) do nothing;

-- OC só com o nome: recebe o código quando existe um único fornecedor com esse nome.
update public.ocs o
   set fornecedor_id = u.id
  from (
    select upper(trim(nome)) as nome, min(id) as id
      from public.forns where deleted_at is null
     group by 1 having count(*) = 1
  ) u
 where o.fornecedor_id is null and upper(trim(o.fornecedor_nome)) = u.nome;

commit;

-- Conferência: as quatro colunas devem dar true.
select
  to_regclass('public.importacoes') is not null as historico,
  exists (select 1 from public.oc_entradas) as entradas,
  not exists (
    select 1 from public.ocs o
     where o.fornecedor_id > 0 and o.deleted_at is null and o.sit is distinct from 'Cancelada'
       and not exists (select 1 from public.forns f where f.id = o.fornecedor_id)) as fornecedores,
  not has_table_privilege('anon', 'public.oc_entradas', 'select') as fechado;
