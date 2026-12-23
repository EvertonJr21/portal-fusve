-- 202612230001 — Conta suspensa, parecer recuperável e contrato salvo de uma vez
-- (item 149 do backlog)
--
-- 1. Conta suspensa perde o acesso na hora. Antes, a suspensão só impedia
--    entrar de novo: quem já estava com o portal aberto continuava usando até
--    a sessão vencer. As regras de acesso passam a conferir `profiles.suspensa`.
-- 2. Excluir parecer deixa de apagar a linha (e os PDFs das marcas, que iam
--    junto): vira `deleted_at`, como no resto do portal.
-- 3. Contrato, produtos e comodatos são gravados numa transação só.
-- 4. Os PDFs guardados aceitam só PDF, com até 20 MB.
--
-- Pode rodar mais de uma vez. Não apaga nem altera nenhum registro.

begin;

-- ── 1. Conta suspensa ──────────────────────────────────────────────────────

create or replace function public.conta_ativa()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (
    select 1 from public.profiles where id = auth.uid() and suspensa
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and not suspensa
  );
$$;

create or replace function public.pode_ver_modulo(p_modulo text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_admin() or (public.conta_ativa() and exists (
    select 1 from public.permissoes_modulo
    where user_id = auth.uid() and modulo = p_modulo and pode_ver
  ));
$$;

create or replace function public.pode_editar_modulo(p_modulo text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_admin() or (public.conta_ativa() and exists (
    select 1 from public.permissoes_modulo
    where user_id = auth.uid() and modulo = p_modulo and pode_editar
  ));
$$;

-- As duas regras de leitura que não passavam por essas funções.
drop policy if exists "forns_select" on public.forns;
create policy "forns_select" on public.forns for select
  using ((select auth.uid()) is not null and (select public.conta_ativa()));

drop policy if exists "historico_alteracoes_select" on public.historico_alteracoes;
create policy "historico_alteracoes_select" on public.historico_alteracoes for select
  using (
    (select public.is_admin())
    or (
      (select public.conta_ativa())
      and (
        user_id = (select auth.uid())
        or (tabela = 'ocs' and exists (
          select 1 from public.ocs o
          where o.id::text = historico_alteracoes.registro_id and o.owner_id = (select auth.uid())
        ))
        or (tabela = 'contratos' and exists (
          select 1 from public.contratos c
          where c.id::text = historico_alteracoes.registro_id and c.owner_id = (select auth.uid())
        ))
      )
    )
  );

-- ── 2. Parecer recuperável ─────────────────────────────────────────────────

alter table public.pareceres add column if not exists deleted_at timestamptz;

-- O código do produto é a chave da tabela. Se outra conta excluiu o parecer
-- desse código, a linha continua lá e impediria cadastrar um novo: esta função
-- entrega a linha excluída para quem está cadastrando, em branco. Só mexe em
-- parecer já excluído. Devolve true se havia um.
create or replace function public.assumir_parecer_excluido(p_cod text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.pode_editar_modulo('pareceres') then
    return false;
  end if;
  update public.pareceres
     set owner_id = auth.uid(), fornecedor_padrao_id = null, pdf_path = null, pdf_data_url = null
   where cod = p_cod and deleted_at is not null and owner_id is distinct from auth.uid();
  if not found then
    return false;
  end if;
  update public.parecer_anexos set deleted_at = now()
   where parecer_cod = p_cod and deleted_at is null;
  return true;
end;
$$;

revoke all on function public.assumir_parecer_excluido(text) from public, anon;
grant execute on function public.assumir_parecer_excluido(text) to authenticated;

-- Link dos médicos: igual à 202612210001, sem os pareceres excluídos.
create or replace function public.consulta_pareceres(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id   uuid;
  v_nome text;
begin
  select id, nome into v_id, v_nome
    from public.links_consulta_pareceres
   where token = p_token and revogado_em is null;
  if v_id is null then
    raise exception 'link_invalido' using errcode = 'P0001';
  end if;

  update public.links_consulta_pareceres
     set acessos = acessos + 1, ultimo_acesso = now()
   where id = v_id;

  return jsonb_build_object(
    'nome', v_nome,
    'pareceres', coalesce((
      select jsonb_agg(jsonb_build_object(
        'cod', p.cod, 'nome', p.nome, 'cat', p.cat,
        'padrao', p.padrao, 'permitidas', p.permitidas,
        'restritas', p.restritas, 'proibidas', p.proibidas,
        'requisito', p.requisito_tecnico, 'observacao', p.observacao,
        'responsavel', p.responsavel, 'data', p.data_parecer_date,
        'pdfGeral', p.pdf_path is not null,
        'fornecedorPadrao', f.nome
      ) order by p.nome)
      from public.pareceres p
      left join public.forns f on f.id = p.fornecedor_padrao_id
      where p.deleted_at is null
    ), '[]'::jsonb),
    'anexos', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.id, 'cod', a.parecer_cod, 'categoria', a.categoria,
        'marca', a.marca, 'nome', a.nome_arquivo
      ))
      from public.parecer_anexos a
      join public.pareceres p on p.cod = a.parecer_cod and p.deleted_at is null
      where a.deleted_at is null
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.consulta_pareceres(text) from public;
grant execute on function public.consulta_pareceres(text) to anon, authenticated;

-- ── 3. Contrato salvo de uma vez ───────────────────────────────────────────

-- Roda com o acesso de quem chamou (security invoker): valem as mesmas regras
-- de sempre. Qualquer erro desfaz tudo. `owner_id` e o PDF ficam de fora de
-- propósito (o dono nasce pelo default da coluna; o PDF é gravado à parte).
create or replace function public.salvar_contrato_completo(
  p_contrato            jsonb,
  p_produtos            jsonb  default '[]'::jsonb,
  p_produtos_removidos  uuid[] default '{}',
  p_comodatos           jsonb  default '[]'::jsonb,
  p_comodatos_removidos uuid[] default '{}'
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid := (p_contrato ->> 'id')::uuid;
begin
  if v_id is null then
    raise exception 'Contrato sem identificação.' using errcode = '22023';
  end if;

  insert into public.contratos as c (
    id, titulo, tipo, status, fornecedor_nome, fornecedor_cnpj, contato_nome, contato_email,
    contato_whatsapp, frete_tipo, prazo_medio_dias, origem_embarque, tolerancia_atraso_dias,
    horario_cutoff, gatilho_desconto, reajuste_regra, condicao_pagamento, vigencia_inicio,
    vigencia_fim, aviso_renovacao_dias, renovacao_automatica, hospital_id, classificacao, observacoes
  )
  select
    id, titulo, tipo, status, fornecedor_nome, fornecedor_cnpj, contato_nome, contato_email,
    contato_whatsapp, frete_tipo, prazo_medio_dias, origem_embarque, tolerancia_atraso_dias,
    horario_cutoff, gatilho_desconto, reajuste_regra, condicao_pagamento, vigencia_inicio,
    vigencia_fim, aviso_renovacao_dias, renovacao_automatica, hospital_id, classificacao, observacoes
  from jsonb_populate_record(null::public.contratos, p_contrato)
  on conflict (id) do update set
    titulo = excluded.titulo, tipo = excluded.tipo, status = excluded.status,
    fornecedor_nome = excluded.fornecedor_nome, fornecedor_cnpj = excluded.fornecedor_cnpj,
    contato_nome = excluded.contato_nome, contato_email = excluded.contato_email,
    contato_whatsapp = excluded.contato_whatsapp, frete_tipo = excluded.frete_tipo,
    prazo_medio_dias = excluded.prazo_medio_dias, origem_embarque = excluded.origem_embarque,
    tolerancia_atraso_dias = excluded.tolerancia_atraso_dias, horario_cutoff = excluded.horario_cutoff,
    gatilho_desconto = excluded.gatilho_desconto, reajuste_regra = excluded.reajuste_regra,
    condicao_pagamento = excluded.condicao_pagamento, vigencia_inicio = excluded.vigencia_inicio,
    vigencia_fim = excluded.vigencia_fim, aviso_renovacao_dias = excluded.aviso_renovacao_dias,
    renovacao_automatica = excluded.renovacao_automatica, hospital_id = excluded.hospital_id,
    classificacao = excluded.classificacao, observacoes = excluded.observacoes;

  -- O contrato de cada linha é sempre o deste salvamento, não o que veio na linha.
  insert into public.contrato_produtos as cp (
    id, contrato_id, sku, descricao, cod_soulmv, preco_unitario, unidade, moq,
    capacidade_fornecimento, capacidade_periodo, meio_pagamento
  )
  select
    id, v_id, sku, descricao, cod_soulmv, preco_unitario, unidade, moq,
    capacidade_fornecimento, capacidade_periodo, meio_pagamento
  from jsonb_populate_recordset(null::public.contrato_produtos, coalesce(p_produtos, '[]'::jsonb))
  on conflict (id) do update set
    sku = excluded.sku, descricao = excluded.descricao, cod_soulmv = excluded.cod_soulmv,
    preco_unitario = excluded.preco_unitario, unidade = excluded.unidade, moq = excluded.moq,
    capacidade_fornecimento = excluded.capacidade_fornecimento,
    capacidade_periodo = excluded.capacidade_periodo, meio_pagamento = excluded.meio_pagamento
  where cp.contrato_id = v_id;

  update public.contrato_produtos set deleted_at = now()
   where contrato_id = v_id and id = any (coalesce(p_produtos_removidos, '{}')) and deleted_at is null;

  insert into public.contrato_comodatos as cc (
    id, contrato_id, equipamento, fabricante_modelo, numero_serie, patrimonio, quantidade,
    local_instalacao, data_instalacao, valor_estimado, observacao
  )
  select
    id, v_id, equipamento, fabricante_modelo, numero_serie, patrimonio, quantidade,
    local_instalacao, data_instalacao, valor_estimado, observacao
  from jsonb_populate_recordset(null::public.contrato_comodatos, coalesce(p_comodatos, '[]'::jsonb))
  on conflict (id) do update set
    equipamento = excluded.equipamento, fabricante_modelo = excluded.fabricante_modelo,
    numero_serie = excluded.numero_serie, patrimonio = excluded.patrimonio,
    quantidade = excluded.quantidade, local_instalacao = excluded.local_instalacao,
    data_instalacao = excluded.data_instalacao, valor_estimado = excluded.valor_estimado,
    observacao = excluded.observacao, updated_at = now()
  where cc.contrato_id = v_id;

  update public.contrato_comodatos set deleted_at = now()
   where contrato_id = v_id and id = any (coalesce(p_comodatos_removidos, '{}')) and deleted_at is null;
end;
$$;

revoke all on function public.salvar_contrato_completo(jsonb, jsonb, uuid[], jsonb, uuid[]) from public, anon;
grant execute on function public.salvar_contrato_completo(jsonb, jsonb, uuid[], jsonb, uuid[]) to authenticated;

-- ── 4. Limite dos PDFs guardados (20 MB, só PDF) ───────────────────────────

update storage.buckets
   set file_size_limit = 20971520, allowed_mime_types = array['application/pdf']
 where id in ('pareceres-pdfs', 'contratos-pdfs');

commit;

-- Avisa a API para enxergar a coluna e as funções novas sem esperar.
notify pgrst, 'reload schema';

-- Conferência: as quatro colunas têm que vir "true".
select
  to_regprocedure('public.conta_ativa()') is not null as conta_suspensa,
  exists (select 1 from information_schema.columns
           where table_schema = 'public' and table_name = 'pareceres' and column_name = 'deleted_at') as parecer_recuperavel,
  to_regprocedure('public.salvar_contrato_completo(jsonb,jsonb,uuid[],jsonb,uuid[])') is not null as contrato_de_uma_vez,
  (select bool_and(file_size_limit = 20971520) from storage.buckets
    where id in ('pareceres-pdfs', 'contratos-pdfs')) as limite_pdf;
