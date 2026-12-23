# Portal FUSVE

Gestão de compras hospitalares do HUV e do HMK: ordens de compra, pareceres técnicos, contratos, OPME e cotações.

- No ar em https://portal-fusve.vercel.app. Todo push na `main` publica sozinho.
- React, TypeScript, Vite e Tailwind; banco, login e arquivos no Supabase; funções em Python na Vercel (`api/`).
- Regras do projeto, tabelas e histórico de decisões: [`CLAUDE.md`](CLAUDE.md). Leia antes de mudar qualquer coisa.

## Rodar no computador

Precisa de Node 22.

```bash
npm ci
cp .env.example .env.local   # preencha com os dados do Supabase
npm run dev
```

O `.env.local` nunca vai para o repositório. O portal local fala com o banco real: o que você gravar vale. As cotações só funcionam no site publicado, porque dependem das funções em Python.

## Conferir antes de publicar

| Comando | O que faz |
|---|---|
| `npm run lint` | regras de código |
| `npx tsc -b --noEmit` | tipos |
| `npm test` | contas, leitura de relatórios e gravação (rápido, sem navegador) |
| `npm run e2e -- --trace off` | telas no navegador, com um Supabase de mentira |
| `npm run build` | versão de produção |
| `python -m pytest -q api/tests` | funções em Python (antes: `pip install -r requirements.txt -r api/requirements-dev.txt`) |

Na primeira vez do `e2e`, rode `npx playwright install chromium`. Todos esses comandos também rodam no GitHub a cada push na `main`.

Testes e capturas usam só dados fictícios. Relatório, PDF ou nome de fornecedor real nunca entra no repositório.

## Banco

O esquema está em `supabase/migrations/`, um arquivo por mudança ([como funciona](supabase/migrations/README.md)). O código novo precisa continuar funcionando enquanto a migration não roda.

1. Abra o arquivo no GitHub e copie pelo botão **Raw**. Copiar de outro lugar já cortou um script no meio.
2. Cole no SQL Editor do Supabase e rode.
3. Olhe a conferência do fim do arquivo.

As Edge Functions estão em `supabase/functions/` e são publicadas pelo painel do Supabase, com o mesmo nome da pasta.

## Cópia de segurança

O plano gratuito do Supabase não faz backup. Um administrador gera a cópia em **Administração → Backup**: um .zip com todas as tabelas e os PDFs. Guarde fora do computador do trabalho. A restauração é manual.

## Atualização das OCs pelo MV

`ferramentas/atualizar-ocs/` é o programa instalado no computador de quem importa. Ele gera o relatório no MV e envia pela tela **OCs → Importar relatórios**. Dois cuidados:

- Ele encontra os botões pelos textos da tela. Se mudar `Importar.tsx` ou `UploadCard.tsx`, rode `npm run e2e`: `tests/e2e/importacao.spec.ts` usa os mesmos textos.
- Os arquivos dessa pasta vão para o site, no botão "Baixar programa". Nunca coloque senha neles.

## Pastas

```
src/pages          telas, por módulo
src/components     peças das telas
src/hooks          dados e estado (TanStack Query)
src/repositories   todo acesso ao banco
src/utils          contas e regras, com os testes ao lado
src/relatorios     PDFs
api                funções em Python (cotações)
supabase           migrations e Edge Functions
tests/e2e          testes no navegador
scripts/design     capturas de tela para revisão visual
```
