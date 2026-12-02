-- 202612020001 — Consulta pública de pareceres (item 116 do backlog)
--
-- Pedido do Everton: compartilhar os pareceres técnicos com médicos por um
-- link aberto, sem login, só leitura, mostrando TODOS os pareceres (de todos
-- os compradores). O link leva um token aleatório; sem token válido não vem
-- nada. O admin cria e revoga os links em /admin/links.
--
-- 1. Garante requisito_tecnico (mesmo ALTER da 202611060002 — idempotente;
--    se ela não tiver rodado, salvar parecer falhava com "Erro ao salvar").
-- 2. Tabela links_consulta_pareceres (só admin lê/cria/revoga).
-- 3. Função consulta_pareceres(token) — security definer, liberada pra anon:
--    valida o token e devolve pareceres + lista de PDFs por marca. Não abre
--    as tabelas pra anon (sem token, nada sai).
-- Os PDFs são entregues pela Edge Function consulta-pareceres-pdf (o bucket
-- é privado; só o service_role gera a URL assinada).

alter table public.pareceres
  add column if not exists requisito_tecnico text not null default '';

create table if not exists public.links_consulta_pareceres (
  id            uuid primary key default gen_random_uuid(),
  token         text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  nome          text not null default '',
  criado_por    uuid references auth.users(id) on delete set null default auth.uid(),
  criado_em     timestamptz not null default now(),
  revogado_em   timestamptz,
  ultimo_acesso timestamptz,
  acessos       integer not null default 0
);

alter table public.links_consulta_pareceres enable row level security;
alter table public.links_consulta_pareceres force row level security;

drop policy if exists links_consulta_select on public.links_consulta_pareceres;
drop policy if exists links_consulta_insert on public.links_consulta_pareceres;
drop policy if exists links_consulta_update on public.links_consulta_pareceres;
create policy links_consulta_select on public.links_consulta_pareceres for select using (public.is_admin());
create policy links_consulta_insert on public.links_consulta_pareceres for insert with check (public.is_admin());
create policy links_consulta_update on public.links_consulta_pareceres for update using (public.is_admin()) with check (public.is_admin());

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
        'pdfGeral', p.pdf_path is not null
      ) order by p.nome)
      from public.pareceres p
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

-- Verificação: deve trazer 1 linha (a função) e 0 erros.
-- select proname from pg_proc where proname = 'consulta_pareceres';
