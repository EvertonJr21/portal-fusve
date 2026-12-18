-- 202612180001 — Fornecedor padrão no parecer técnico (item 134 do backlog)
--
-- Pedido do Everton (18/12/2026): em alguns produtos a marca aprovada é
-- comprada sempre de um distribuidor com acordo comercial (ex.: marca
-- Sispack, fornecedor padrão Star Medical). Campo opcional — só aparece na
-- tela quando preenchido. Aponta pro cadastro de fornecedores (`forns`,
-- compartilhado entre os usuários).
--
-- Aditiva: nenhuma linha existente muda. O app só envia a coluna quando o
-- fornecedor padrão é alterado no formulário, então salvar parecer continua
-- funcionando mesmo antes desta migration rodar.

alter table public.pareceres
  add column if not exists fornecedor_padrao_id integer
  references public.forns(id) on delete set null;

-- Regra de back end: chave estrangeira sempre com índice.
create index if not exists idx_pareceres_fornecedor_padrao
  on public.pareceres(fornecedor_padrao_id);

-- Verificação (deve trazer 1 linha):
--   select column_name, data_type from information_schema.columns
--    where table_schema = 'public' and table_name = 'pareceres'
--      and column_name = 'fornecedor_padrao_id';
