-- Módulo Cotações (item 120 do backlog do CLAUDE.md).
--
-- O módulo não tem tabela própria nesta fase: lê o PDF da Solicitação de
-- Compras e gera a planilha numa função da Vercel, sem gravar nada no banco.
-- Esta migration só libera o módulo nas permissões:
--   1. conta nova passa a nascer com 'cotacoes' liberado (ver + editar),
--      junto dos 4 módulos de antes;
--   2. contas que já existem ganham 'cotacoes' liberado agora.
-- Idempotente: pode rodar de novo sem duplicar nada.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email)
  values (new.id, new.email)
  on conflict (id) do nothing;

  insert into public.permissoes_modulo (user_id, modulo, pode_ver, pode_editar)
  select new.id, m.modulo, true, true
  from (values ('ocs'), ('pareceres'), ('contratos'), ('opmes'), ('cotacoes')) as m(modulo)
  on conflict (user_id, modulo) do nothing;

  return new;
end;
$$;

insert into public.permissoes_modulo (user_id, modulo, pode_ver, pode_editar)
select p.id, 'cotacoes', true, true
from public.profiles p
on conflict (user_id, modulo) do nothing;

-- Verificação: uma linha de 'cotacoes' por conta.
-- select p.email, pm.pode_ver, pm.pode_editar
-- from public.profiles p
-- left join public.permissoes_modulo pm on pm.user_id = p.id and pm.modulo = 'cotacoes';
