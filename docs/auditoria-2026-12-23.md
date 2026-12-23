# Auditoria técnica do Portal FUSVE — 23/12/2026

Cada ponto foi confirmado no código e no banco (só leitura) nesta data. Prioridades: P0 parar tudo, P1 perda ou erro de dado / acesso, P2 proteção e rastreio, P3 acabamento.
Situação: **feito** (testado), **migration** (feito, vale depois que o SQL rodar), **republicar** (feito, vale depois de republicar a função no Supabase), **aberto**.

## Arquitetura
React + TypeScript → hooks (TanStack Query) → repositories → Supabase com RLS; duas funções Python na Vercel (Cotações); seis Edge Functions; programa local que opera o MV. A separação está sendo seguida e não há motivo para reorganizar pastas ou trocar de estrutura.

## Diagnóstico

| P | Onde | Problema e impacto | Solução | Risco da mudança | Como saber que está certo | Situação |
|---|---|---|---|---|---|---|
| P0 | — | Nenhum encontrado | — | — | — | — |
| P1 | RLS de inclusão das 9 tabelas de dados | O banco conferia a permissão no módulo, mas não de quem era o registro: uma conta podia criar OC em nome de outra, ou pôr produto/PDF em contrato/parecer alheio | Inclusão exige ser o dono (ou admin) | Baixo | Conta comum é recusada ao gravar em nome de outra | migration |
| P1 | todos os repositories | Alteração recusada pelo banco volta "0 linhas" sem erro, e o portal dizia "atualizada" | `exigirGravacao()` confere as linhas gravadas | Baixo | Aparece "Nada foi gravado" | feito |
| P1 | Nova OC / Nova solicitação / Novo fornecedor | Número que já existia era sobrescrito em silêncio; no fornecedor, apagava e-mail e WhatsApp | Cadastro novo só inclui; OC excluída oferece "Restaurar" | Baixo | Mensagem "Já existe…" e o registro antigo intacto | feito |
| P1 | Editar OC | Gravava a linha inteira e desfazia o que uma importação tivesse gravado com o formulário aberto | Grava só o que mudou | Baixo | Entrega importada continua lá depois de salvar | feito |
| P1 | Importar: Acompanhamento | Gravava sem prévia, parava no primeiro erro e o PDF trocava vínculo existente | Prévia do conjunto; uma OC com erro não para as outras; vínculo e data manual são mantidos e a diferença é mostrada | Médio | Nada gravado antes de confirmar | feito |
| P1 | Importar: OCs e Solicitações | Comparava com a lista da tela, que podia estar velha | Lê o banco na hora | Baixo | — | feito |
| P2 | `historico_alteracoes` | Pareceres, OPME, solicitações e fornecedores não tinham registro de quem mudou | Gatilhos e "Histórico de alterações" nas páginas (o nome do paciente nunca é copiado) | Baixo | Alteração aparece na página do registro | migration |
| P2 | Transferir registros entre contas | Cinco gravações soltas; falha no meio deixava metade transferida | `transferir_registros()` numa transação | Baixo | Tudo ou nada | migration |
| P2 | Edge Functions de admin | Admin suspenso ainda podia criar, excluir ou trocar senha | Conferem também a suspensão | Baixo | Resposta de acesso negado | republicar |
| P2 | `/api/extrair-solicitacoes`, `/api/gerar-cotacao` | Qualquer um na internet podia usar | Exigem sessão do portal | Médio | Sem login responde 401 | feito |
| P2 | `vercel.json` | Política de segurança não limitava scripts nem destinos | `script-src`, `connect-src`, `form-action` | Médio | Testes de tela rodam com ela | feito |
| P2 | Validação da importação | 31/02 era aceito; "Atendida Parcialmente" virava "Aberta" | Data precisa existir; situação traduzida | Baixo | — | feito (dado antigo: migration) |
| P2 | Prévia de OCs/Solicitações | Não dizia por que a linha ficou de fora, nem das repetidas ou excluídas antes | Motivos e números na prévia | Baixo | — | feito |
| P3 | Registro da entrega na OC | Aceitava data futura ou anterior à OC | Barrada ao digitar | Baixo | — | feito |
| P3 | Fornecedores | Mesmo CNPJ em códigos diferentes sem aviso | Aviso com link na página do fornecedor | Nenhum | — | feito |
| P3 | Acessibilidade (axe, 23 telas, claro e escuro) | Listas sem rótulo para leitor de tela | Rótulos | Nenhum | Zero lista sem rótulo; contraste sem falhas | feito |
| P3 | Calendário de OPME | Dia clicável com botões dentro | Rever com o arrastar | Médio | — | aberto |
| P3 | PDF do contrato | Se a gravação falhar depois do envio, o arquivo fica sem dono | Remover o arquivo no erro, como nos pareceres | Baixo | — | aberto |

## Já resolvido antes, conferido agora
Datas em `date`/`timestamptz`; entradas parciais em `oc_entradas` (nenhuma sem data); nenhum PDF em base64; Storage privado com limite de 20 MB; contrato salvo numa transação; planilhas com SheetJS 0.20.3; RLS ligado em todas as tabelas; cobertura de índices adequada ao tamanho.

## Não recomendado agora
- **Chave estrangeira OC → solicitação**: 853 OCs citam solicitações que nunca foram importadas; a regra recusaria OC de verdade.
- **Juntar fornecedores pelo CNPJ**: são códigos diferentes no MV; juntar quebraria a importação seguinte. Há 135 CNPJs repetidos, e em 4 deles mais de um código tem OC.
- **Acesso por hospital**: hoje quem autoriza é o banco, por dono e módulo. O hospital salvo no navegador só filtra a tela. Criar permissão por hospital só faz sentido se alguém não puder ver o outro.
- **Paginação no servidor, novas pastas, biblioteca de componentes**: custo sem ganho no volume atual (~2.900 OCs).

## Dados para conferir (nada foi alterado)
```sql
-- OCs com entrada anterior à data da OC (7)
select id, hospital_id, data_solic_date, data_entrega_real_date, entrada_mv from ocs
where deleted_at is null and data_entrega_real_date < data_solic_date order by id;

-- Mesmo CNPJ com mais de um código usado em OC (4 grupos)
select regexp_replace(f.cnpj, '\D', '', 'g') cnpj, array_agg(distinct f.id) codigos from forns f
where f.deleted_at is null and f.cnpj <> '' and exists (select 1 from ocs o where o.fornecedor_id = f.id and o.deleted_at is null)
group by 1 having count(distinct f.id) > 1;
```

## Decisão pendente
Solicitação que já existe não muda de situação na importação (só campos vazios são preenchidos). Avançar a situação, como nas OCs, é regra de negócio: depende do Everton.
