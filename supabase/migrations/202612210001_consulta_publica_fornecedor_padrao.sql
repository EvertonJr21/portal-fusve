-- 202612210001 — Fornecedor padrão no link dos médicos (item 138 do backlog)
--
-- Pedido do Everton (21/12/2026): o link aberto dos pareceres
-- (/consulta/pareceres/<token>) também mostra o fornecedor padrão do produto
-- (item 134). A função pública passa a devolver só o NOME do fornecedor
-- (`fornecedorPadrao`) — nada de e-mail, WhatsApp, CNPJ ou contrato.
--
-- Recria `consulta_pareceres` com o mesmo comportamento de antes (validação
-- do token, contagem de acessos, mesmos campos) + o nome do fornecedor.
-- Garante a coluna do item 134 (mesmo ALTER idempotente da 202612180001),
-- então roda certo mesmo se aquela ainda não tiver rodado.
-- Rollback: rodar de novo a função da 202612020001.

alter table public.pareceres
  add column if not exists fornecedor_padrao_id integer
  references public.forns(id) on delete set null;

create index if not exists idx_pareceres_fornecedor_padrao
  on public.pareceres(fornecedor_padrao_id);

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
    ), '[]'::jsonb),
    'anexos', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.id, 'cod', a.parecer_cod, 'categoria', a.categoria,
        'marca', a.marca, 'nome', a.nome_arquivo
      ))
      from public.parecer_anexos a
      where a.deleted_at is null
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.consulta_pareceres(text) from public;
grant execute on function public.consulta_pareceres(text) to anon, authenticated;

-- Verificação (deve trazer os pareceres que têm fornecedor padrão, com o nome):
--   select p.cod, f.nome from public.pareceres p
--     join public.forns f on f.id = p.fornecedor_padrao_id;
