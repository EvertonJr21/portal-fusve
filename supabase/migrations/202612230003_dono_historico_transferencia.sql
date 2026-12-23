-- 202612230003 — Dono conferido ao inserir, histórico em todos os módulos e
-- transferência de registros numa transação só (item 151 do backlog)
--
-- 1. As regras de INSERT conferiam a permissão no módulo, mas não de quem era o
--    registro: pela API dava para criar uma OC no nome de outra conta, ou pôr
--    produto, PDF ou cobrança num contrato, parecer ou OC de outra pessoa.
-- 2. Pareceres, OPME, solicitações e fornecedores passam a ter histórico de
--    alterações, como OCs e contratos já tinham. O nome do paciente nunca é
--    copiado para o histórico: fica registrado só que ele mudou.
-- 3. Transferir os registros de uma conta para outra vira uma operação única:
--    ou passa tudo, ou não passa nada.
-- 4. A situação "Atendida Parcialmente" das solicitações vira "Parcialmente
--    Atendida", o nome usado no resto do portal (1 registro em 23/12/2026).
--
-- Pode rodar mais de uma vez. Não apaga nenhum registro.
--
-- Para desfazer:
--   regras (1): voltar o "with check" para
--     (select public.is_admin()) or (select public.pode_editar_modulo('<modulo>'))
--   (2): drop trigger if exists trg_hist_pareceres on public.pareceres;
--        drop trigger if exists trg_hist_parecer_anexos on public.parecer_anexos;
--        drop trigger if exists trg_hist_opmes on public.opmes;
--        drop trigger if exists trg_hist_sols on public.sols;
--        drop trigger if exists trg_hist_forns on public.forns;
--   (3): drop function if exists public.transferir_registros(uuid, uuid);

begin;

-- ── 1. Quem insere só insere no próprio nome (admin, em qualquer um) ───────

-- `owner_id` nasce como auth.uid() (default da coluna) e o portal nunca o envia,
-- então nada muda para quem usa as telas.
drop policy if exists "ocs_insert" on public.ocs;
create policy "ocs_insert" on public.ocs for insert to authenticated
  with check ((select public.is_admin())
    or (owner_id = (select auth.uid()) and (select public.pode_editar_modulo('ocs'))));

drop policy if exists "sols_insert" on public.sols;
create policy "sols_insert" on public.sols for insert to authenticated
  with check ((select public.is_admin())
    or (owner_id = (select auth.uid()) and (select public.pode_editar_modulo('ocs'))));

drop policy if exists "pareceres_insert" on public.pareceres;
create policy "pareceres_insert" on public.pareceres for insert to authenticated
  with check ((select public.is_admin())
    or (owner_id = (select auth.uid()) and (select public.pode_editar_modulo('pareceres'))));

drop policy if exists "contratos_insert" on public.contratos;
create policy "contratos_insert" on public.contratos for insert to authenticated
  with check ((select public.is_admin())
    or (owner_id = (select auth.uid()) and (select public.pode_editar_modulo('contratos'))));

drop policy if exists "opmes_insert" on public.opmes;
create policy "opmes_insert" on public.opmes for insert to authenticated
  with check ((select public.is_admin())
    or (owner_id = (select auth.uid()) and (select public.pode_editar_modulo('opmes'))));

drop policy if exists "marcas_sugeridas_insert" on public.marcas_sugeridas;
create policy "marcas_sugeridas_insert" on public.marcas_sugeridas for insert to authenticated
  with check ((select public.is_admin())
    or (owner_id = (select auth.uid()) and (select public.pode_editar_modulo('pareceres'))));

-- Tabelas sem dono próprio: vale o dono do registro principal.
drop policy if exists "hist_oc_insert" on public.hist_oc;
create policy "hist_oc_insert" on public.hist_oc for insert to authenticated
  with check ((select public.is_admin())
    or ((select public.pode_editar_modulo('ocs')) and exists (
      select 1 from public.ocs o where o.id = hist_oc.oc_id and o.owner_id = (select auth.uid()))));

drop policy if exists "contrato_produtos_insert" on public.contrato_produtos;
create policy "contrato_produtos_insert" on public.contrato_produtos for insert to authenticated
  with check ((select public.is_admin())
    or ((select public.pode_editar_modulo('contratos')) and exists (
      select 1 from public.contratos c where c.id = contrato_produtos.contrato_id and c.owner_id = (select auth.uid()))));

drop policy if exists "parecer_anexos_insert" on public.parecer_anexos;
create policy "parecer_anexos_insert" on public.parecer_anexos for insert to authenticated
  with check ((select public.is_admin())
    or ((select public.pode_editar_modulo('pareceres')) and exists (
      select 1 from public.pareceres p where p.cod = parecer_anexos.parecer_cod and p.owner_id = (select auth.uid()))));

-- ── 2. Histórico de alterações ─────────────────────────────────────────────

-- Igual à de antes, com duas novidades: aceita tabela cuja chave é `cod`
-- (pareceres) e coluna com "~" na frente, da qual só se registra que mudou.
create or replace function public.registrar_alteracao()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  arg     text;
  col     text;
  oculta  boolean;
  v_old   jsonb := to_jsonb(old);
  v_new   jsonb := to_jsonb(new);
  v_email text;
begin
  foreach arg in array tg_argv loop
    oculta := left(arg, 1) = '~';
    col := ltrim(arg, '~');
    if (v_old ->> col) is distinct from (v_new ->> col) then
      if v_email is null then
        v_email := coalesce((select p.email from public.profiles p where p.id = auth.uid()), '');
      end if;
      insert into public.historico_alteracoes (tabela, registro_id, campo, de, para, user_id, user_email)
      values (tg_table_name, coalesce(v_new ->> 'id', v_new ->> 'cod'), col,
              case when oculta then null else v_old ->> col end,
              case when oculta then null else v_new ->> col end,
              auth.uid(), v_email);
    end if;
  end loop;
  return new;
end;
$$;

-- PDF anexado, removido ou devolvido a uma marca: entra no histórico do parecer.
create or replace function public.registrar_alteracao_anexo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_campo text;
  v_nome  text := new.marca || ' — ' || new.nome_arquivo;
begin
  if tg_op = 'INSERT' then
    v_campo := 'pdf_anexado';
  elsif (old.deleted_at is null) <> (new.deleted_at is null) then
    v_campo := case when new.deleted_at is null then 'pdf_anexado' else 'pdf_removido' end;
  else
    return new;
  end if;
  insert into public.historico_alteracoes (tabela, registro_id, campo, de, para, user_id, user_email)
  values ('pareceres', new.parecer_cod, v_campo, null, v_nome, auth.uid(),
          coalesce((select p.email from public.profiles p where p.id = auth.uid()), ''));
  return new;
end;
$$;

revoke all on function public.registrar_alteracao() from public, anon, authenticated;
revoke all on function public.registrar_alteracao_anexo() from public, anon, authenticated;

drop trigger if exists trg_hist_ocs on public.ocs;
create trigger trg_hist_ocs after update on public.ocs
  for each row execute function public.registrar_alteracao(
    'sit', 'data_solic_date', 'fornecedor_nome', 'previsao_forn_date', 'previsao_forn2_date',
    'data_entrega_real_date', 'data_parcial_date', 'motivo_atraso', 'solicitacao_id', 'deleted_at');

drop trigger if exists trg_hist_contratos on public.contratos;
create trigger trg_hist_contratos after update on public.contratos
  for each row execute function public.registrar_alteracao(
    'titulo', 'status', 'fornecedor_nome', 'vigencia_inicio', 'vigencia_fim', 'prazo_medio_dias',
    'condicao_pagamento', 'pdf_nome', 'deleted_at');

drop trigger if exists trg_hist_pareceres on public.pareceres;
create trigger trg_hist_pareceres after update on public.pareceres
  for each row execute function public.registrar_alteracao(
    'padrao', 'permitidas', 'restritas', 'proibidas', 'requisito_tecnico', 'observacao',
    'responsavel', 'data_parecer_date', 'fornecedor_padrao_id', 'deleted_at');

drop trigger if exists trg_hist_parecer_anexos on public.parecer_anexos;
create trigger trg_hist_parecer_anexos after insert or update on public.parecer_anexos
  for each row execute function public.registrar_alteracao_anexo();

drop trigger if exists trg_hist_opmes on public.opmes;
create trigger trg_hist_opmes after update on public.opmes
  for each row execute function public.registrar_alteracao(
    '~paciente', 'data_cirurgia', 'fornecedor_id', 'status', 'hospital_id', 'deleted_at');

drop trigger if exists trg_hist_sols on public.sols;
create trigger trg_hist_sols after update on public.sols
  for each row execute function public.registrar_alteracao(
    'sit', 'data_date', 'produto', 'qtd', 'motivo', 'solicitante', 'deleted_at');

drop trigger if exists trg_hist_forns on public.forns;
create trigger trg_hist_forns after update on public.forns
  for each row execute function public.registrar_alteracao(
    'nome', 'cnpj', 'contato_nome', 'email', 'wpp', 'deleted_at');

-- Lê o histórico quem fez a alteração, o dono do registro e o admin. Fornecedor
-- não tem dono: vê quem tem acesso às OCs.
drop policy if exists "historico_alteracoes_select" on public.historico_alteracoes;
create policy "historico_alteracoes_select" on public.historico_alteracoes for select to authenticated
  using (
    (select public.is_admin())
    or (
      (select public.conta_ativa())
      and (
        user_id = (select auth.uid())
        or (tabela = 'forns' and (select public.pode_ver_modulo('ocs')))
        or (tabela = 'ocs' and exists (
          select 1 from public.ocs o where o.id::text = historico_alteracoes.registro_id and o.owner_id = (select auth.uid())))
        or (tabela = 'sols' and exists (
          select 1 from public.sols s where s.id::text = historico_alteracoes.registro_id and s.owner_id = (select auth.uid())))
        or (tabela = 'pareceres' and exists (
          select 1 from public.pareceres p where p.cod = historico_alteracoes.registro_id and p.owner_id = (select auth.uid())))
        or (tabela = 'opmes' and exists (
          select 1 from public.opmes m where m.id::text = historico_alteracoes.registro_id and m.owner_id = (select auth.uid())))
        or (tabela = 'contratos' and exists (
          select 1 from public.contratos c where c.id::text = historico_alteracoes.registro_id and c.owner_id = (select auth.uid())))
      )
    )
  );

-- ── 3. Transferir registros entre contas ───────────────────────────────────

-- Roda com o acesso de quem chamou, e só admin passa. Qualquer erro desfaz tudo.
create or replace function public.transferir_registros(p_de uuid, p_para uuid)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_total integer := 0;
  v_n     integer;
  v_tab   text;
begin
  if not public.is_admin() then
    raise exception 'Só administradores podem transferir registros.' using errcode = '42501';
  end if;
  if p_de is null or p_para is null or p_de = p_para then
    raise exception 'Escolha duas contas diferentes.' using errcode = '22023';
  end if;
  if not exists (select 1 from public.profiles where id = p_para) then
    raise exception 'A conta de destino não existe.' using errcode = '22023';
  end if;
  foreach v_tab in array array['ocs', 'sols', 'pareceres', 'contratos', 'opmes'] loop
    execute format('update public.%I set owner_id = $1 where owner_id = $2', v_tab) using p_para, p_de;
    get diagnostics v_n = row_count;
    v_total := v_total + v_n;
  end loop;
  -- Fora de uso desde o item 148, mas também impede excluir a conta. Categoria
  -- que o destino já tem fica com quem está.
  update public.marcas_sugeridas m set owner_id = p_para
   where m.owner_id = p_de
     and not exists (select 1 from public.marcas_sugeridas x where x.owner_id = p_para and x.cat = m.cat);
  return v_total;
end;
$$;

revoke all on function public.transferir_registros(uuid, uuid) from public, anon;
grant execute on function public.transferir_registros(uuid, uuid) to authenticated;

-- ── 4. Situação de solicitação fora do padrão ──────────────────────────────

update public.sols set sit = 'Parcialmente Atendida' where sit = 'Atendida Parcialmente';

commit;

-- Avisa a API para enxergar a função nova sem esperar.
notify pgrst, 'reload schema';

-- Conferência: as quatro colunas têm que vir "true".
select
  (select count(*) = 9 from pg_policies
    where schemaname = 'public' and cmd = 'INSERT' and with_check like '%owner_id%'
      and tablename in ('ocs','sols','pareceres','contratos','opmes','marcas_sugeridas','hist_oc','contrato_produtos','parecer_anexos')) as dono_conferido,
  (select count(*) = 7 from pg_trigger where not tgisinternal and tgname in
    ('trg_hist_ocs','trg_hist_contratos','trg_hist_pareceres','trg_hist_parecer_anexos','trg_hist_opmes','trg_hist_sols','trg_hist_forns')) as historico,
  to_regprocedure('public.transferir_registros(uuid,uuid)') is not null as transferencia,
  not exists (select 1 from public.sols where sit = 'Atendida Parcialmente') as situacao_padrao;
