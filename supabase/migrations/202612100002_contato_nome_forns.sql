-- Item 130 do backlog: nome de quem atende a cobrança no fornecedor, usado na
-- saudação da mensagem de WhatsApp ("Oii, Ana, bom dia! Tudo bem?").
-- Aditiva e idempotente. Nenhuma regra de acesso muda (forns continua compartilhado).

alter table public.forns add column if not exists contato_nome text;

-- Verificação: deve trazer 1 linha.
-- select column_name, data_type from information_schema.columns
--  where table_schema = 'public' and table_name = 'forns' and column_name = 'contato_nome';
