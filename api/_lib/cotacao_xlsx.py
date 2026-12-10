"""Preenche a planilha de cotação da FUSVE a partir de uma solicitação (item 120).

gerar_cotacao(solicitacao) -> bytes do .xlsx, a partir de modelo_cotacao.xlsx
(montado por api/tools/montar_modelo_cotacao.py). Regras:
- só openpyxl; nunca LibreOffice, nunca inserir/apagar linha;
- cabeçalho: B2 centro de custos, D2 nº da solicitação, B3 solicitante;
- itens nas linhas 6..155 (A nº do item, B descrição, C quantidade, D unidade);
  as linhas usadas ficam visíveis e as demais ocultas (row_dimensions.hidden);
- fornecedores (item 122, relatório do Bionexo): "fornecedores" = até 8 nomes,
  nas 8 colunas de preço visíveis do modelo (E..I e AF..AH — J..AE seguem
  ocultas e vazias, pra planilha caber numa página); cada item traz "precos",
  uma lista alinhada com "fornecedores" (null = não cotou). Sem fornecedores,
  preços e nomes ficam em branco (fase 1);
- "respostas" (opcional): aba "Respostas" com todas as respostas recebidas —
  marca, embalagem, preço e observação de cada fornecedor, por item;
- rodapé (item 121): "condicoes" = [{"rotulo", "valor"}] vira as linhas
  161..170 (rótulo em C, valor repetido em todas as colunas de fornecedor
  E..AH — cada fornecedor pode ser corrigido depois na própria planilha).
  O campo de frete fica sempre na linha 162 (a fórmula do total soma E162);
  os outros ocupam 161, 163, 164, 165... na ordem recebida, e as linhas que
  sobram ficam ocultas. Sem "condicoes", o rodapé do modelo fica como está;
- fórmulas e cabeçalhos da Tabela3 não são tocados;
- validar_xlsx() confere o arquivo gerado (XML bem formado, Tabela3 = A5:AL155,
  cabeçalhos iguais aos nomes das colunas da tabela).
"""
from __future__ import annotations

import datetime as dt
import io
import math
import re
import unicodedata
import zipfile
from pathlib import Path
from xml.etree import ElementTree

import openpyxl
from openpyxl.cell.cell import ILLEGAL_CHARACTERS_RE

MODELO = Path(__file__).resolve().parent / "modelo_cotacao.xlsx"
PRIMEIRA, ULTIMA = 6, 155
CAPACIDADE = ULTIMA - PRIMEIRA + 1  # 150
REF_TABELA = "A5:AL155"
CENTRO_CUSTOS_PADRAO = "FUSVE - HUV/CIS"
LINHA_FRETE = 162
LINHAS_CONDICAO = [161, 163, 164, 165, 166, 167, 168, 169, 170]  # sem a do frete
COLS_FORNECEDOR = range(5, 35)  # E..AH
COLS_VISIVEIS = [5, 6, 7, 8, 9, 32, 33, 34]  # E..I e AF..AH (J..AE ocultas no modelo)
MAX_FORNECEDORES = len(COLS_VISIVEIS)
ABA_RESPOSTAS = "Respostas"


class CotacaoInvalida(ValueError):
    """Dados da solicitação que não cabem ou não fazem sentido na planilha."""


NUMERO_MAX = 99_999_999


def _texto(v, limite: int = 500) -> str:
    if isinstance(v, (dict, list)):
        v = ""
    s = ILLEGAL_CHARACTERS_RE.sub("", str(v or ""))  # caractere de controle quebra o .xlsx
    s = re.sub(r"\s+", " ", s).strip()
    return s[:limite]


def _escrever(cel, valor) -> None:
    """Grava na célula sem deixar texto virar fórmula (item 125).

    O openpyxl trata todo texto que começa com "=" como fórmula: uma descrição
    vinda do PDF como '=HYPERLINK(...)' viraria fórmula ativa na planilha.
    """
    cel.value = valor
    if isinstance(valor, str) and valor.startswith("="):
        cel.data_type = "s"


def _finito(v, erro: str) -> float:
    if isinstance(v, bool):
        raise CotacaoInvalida(erro)
    try:
        n = float(str(v).replace(",", "."))
    except (TypeError, ValueError):
        raise CotacaoInvalida(erro) from None
    if not math.isfinite(n):  # NaN e infinito corrompem o arquivo
        raise CotacaoInvalida(erro)
    return n


def _quantidade(v):
    q = _finito(v, f"Quantidade inválida: {v!r}")
    if q <= 0:
        raise CotacaoInvalida("A quantidade de todo item precisa ser maior que zero.")
    return int(q) if q.is_integer() else q


def _sem_acento(s: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn").lower()


def _e_frete(rotulo: str) -> bool:
    return _sem_acento(rotulo).startswith("frete")


def _valor_condicao(texto: str, frete: bool):
    """Texto digitado -> valor da célula: número no frete, data em DD/MM/AAAA."""
    if not texto:
        return None
    if frete:
        limpo = texto.replace("R$", "").strip().replace(".", "").replace(",", ".")
        if re.fullmatch(r"\d+(\.\d+)?", limpo):
            return float(limpo)
    m = re.fullmatch(r"(\d{2})/(\d{2})/(\d{4})", texto)
    if m:
        try:
            return dt.datetime(int(m[3]), int(m[2]), int(m[1]))
        except ValueError:
            pass
    return texto


def _preencher_rodape(ws, condicoes) -> None:
    if not isinstance(condicoes, list):
        raise CotacaoInvalida("Condições da cotação em formato inválido.")
    frete = None
    outras = []
    for c in condicoes:
        if not isinstance(c, dict):
            raise CotacaoInvalida("Condições da cotação em formato inválido.")
        rotulo = _texto(c.get("rotulo"), 40)
        valor = _texto(c.get("valor"), 200)
        if not rotulo:
            if valor:
                raise CotacaoInvalida("Toda condição com valor precisa de um nome (ex.: Marca).")
            continue
        if frete is None and _e_frete(rotulo):
            frete = (rotulo, valor)
        else:
            outras.append((rotulo, valor))
    if len(outras) > len(LINHAS_CONDICAO):
        raise CotacaoInvalida(f"O rodapé comporta até {len(LINHAS_CONDICAO) + 1} campos (contando o frete).")

    def escrever(r, rotulo, valor, e_frete):
        _escrever(ws.cell(r, 3), rotulo)
        v = _valor_condicao(valor, e_frete)
        for col in COLS_FORNECEDOR:
            cel = ws.cell(r, col)
            _escrever(cel, v)
            if isinstance(v, dt.datetime):
                cel.number_format = "dd/mm/yyyy"
            elif isinstance(v, str):
                cel.number_format = "@"
        ws.row_dimensions[r].hidden = False

    escrever(LINHA_FRETE, *(frete or ("Frete R$", "")), True)
    for i, r in enumerate(LINHAS_CONDICAO):
        if i < len(outras):
            escrever(r, *outras[i], False)
        else:
            ws.cell(r, 3).value = None
            for col in COLS_FORNECEDOR:
                ws.cell(r, col).value = None
            ws.row_dimensions[r].hidden = True


def _preco(v):
    if v is None or v == "":
        return None
    p = _finito(v, f"Preço inválido: {v!r}")
    if p < 0:
        raise CotacaoInvalida("Preço negativo.")
    return p


def _numero_ou_texto(v):
    if isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v):
        return v
    return _texto(v, 60) or None


def _aba_respostas(wb, respostas) -> None:
    from openpyxl.styles import Alignment, Border, Font, PatternFill, Side

    if not isinstance(respostas, list):
        raise CotacaoInvalida("Respostas em formato inválido.")
    ws = wb.create_sheet(ABA_RESPOSTAS)
    colunas = [("Item", 6), ("Código", 9), ("Produto solicitado", 34), ("Fornecedor", 30), ("Marca", 26),
               ("Produto ofertado", 36), ("Embalagem", 18), ("Qtd.", 8), ("Preço unit. (R$)", 13),
               ("Total (R$)", 13), ("Na planilha", 10), ("Status", 12), ("Observação do fornecedor", 44)]
    fino = Side(style="thin", color="BFBFBF")
    borda = Border(top=fino, bottom=fino, left=fino, right=fino)
    for c, (nome, larg) in enumerate(colunas, 1):
        cel = ws.cell(1, c, nome)
        cel.font = Font(bold=True, color="FFFFFF")
        cel.fill = PatternFill("solid", fgColor="0F63AD")
        cel.alignment = Alignment(vertical="center", wrap_text=True)
        cel.border = borda
        ws.column_dimensions[cel.column_letter].width = larg
    for r, resp in enumerate(respostas, 2):
        if not isinstance(resp, dict):
            raise CotacaoInvalida("Respostas em formato inválido.")
        valores = [_numero_ou_texto(resp.get("item")), _texto(resp.get("codigo"), 30), _texto(resp.get("produto")),
                   _texto(resp.get("fornecedor"), 200), _texto(resp.get("marca")), _texto(resp.get("ofertado")),
                   _texto(resp.get("embalagem"), 200), _numero_ou_texto(resp.get("quantidade")), _preco(resp.get("preco")),
                   _preco(resp.get("total")), "Sim" if resp.get("na_planilha") else "Não",
                   _texto(resp.get("status"), 60), _texto(resp.get("observacao"), 1000)]
        for c, v in enumerate(valores, 1):
            cel = ws.cell(r, c)
            _escrever(cel, v if v != "" else None)
            cel.alignment = Alignment(vertical="top", wrap_text=True)
            cel.border = borda
            if c in (9, 10):
                cel.number_format = '"R$" #,##0.00##'
        if resp.get("menor"):
            for c in range(1, len(colunas) + 1):
                ws.cell(r, c).fill = PatternFill("solid", fgColor="E2F5EC")
    ws.freeze_panes = "A2"
    ws.auto_filter.ref = f"A1:{ws.cell(1, len(colunas)).column_letter}{max(len(respostas) + 1, 2)}"
    ws.print_title_rows = "1:1"
    ws.page_setup.orientation = "landscape"
    ws.page_setup.paperSize = ws.PAPERSIZE_A4
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.page_setup.fitToWidth = 1
    ws.page_setup.fitToHeight = 0


def gerar_cotacao(solicitacao: dict) -> bytes:
    erro_numero = "Número da solicitação inválido."
    n = _finito(solicitacao.get("numero"), erro_numero)
    if not n.is_integer() or not 0 < n <= NUMERO_MAX:
        raise CotacaoInvalida(erro_numero)
    numero = int(n)
    itens = solicitacao.get("itens") or []
    if not isinstance(itens, list) or not all(isinstance(it, dict) for it in itens):
        raise CotacaoInvalida("Itens em formato inválido.")
    if not itens:
        raise CotacaoInvalida("A solicitação não tem nenhum item.")
    if len(itens) > CAPACIDADE:
        raise CotacaoInvalida(f"A planilha comporta até {CAPACIDADE} itens; esta solicitação tem {len(itens)}.")

    fornecedores = solicitacao.get("fornecedores") or []
    if not isinstance(fornecedores, list):
        raise CotacaoInvalida("Fornecedores em formato inválido.")
    if len(fornecedores) > MAX_FORNECEDORES:
        raise CotacaoInvalida(f"A planilha comporta até {MAX_FORNECEDORES} fornecedores; foram enviados {len(fornecedores)}.")
    fornecedores = [_texto(f, 200) for f in fornecedores]
    if any(not f for f in fornecedores):
        raise CotacaoInvalida("Há fornecedor sem nome.")

    wb = openpyxl.load_workbook(MODELO)
    ws = wb.active
    _escrever(ws["B2"], _texto(solicitacao.get("centro_custos")) or CENTRO_CUSTOS_PADRAO)
    ws["D2"].value = numero
    _escrever(ws["B3"], _texto(solicitacao.get("solicitante")))

    for i in range(CAPACIDADE):
        r = PRIMEIRA + i
        if i < len(itens):
            it = itens[i]
            descricao = _texto(it.get("descricao"))
            if not descricao:
                raise CotacaoInvalida(f"O item {i + 1} está sem descrição.")
            ws.cell(r, 1).value = i + 1
            _escrever(ws.cell(r, 2), descricao)
            ws.cell(r, 3).value = _quantidade(it.get("quantidade"))
            _escrever(ws.cell(r, 4), _texto(it.get("unidade"), 10).upper() or "UND")
            ws.row_dimensions[r].hidden = False
            precos = it.get("precos") or []
            if not isinstance(precos, list) or len(precos) > len(fornecedores):
                raise CotacaoInvalida(f"Os preços do item {i + 1} não batem com os fornecedores.")
            for col, v in zip(COLS_VISIVEIS, precos, strict=False):
                ws.cell(r, col).value = _preco(v)
        else:
            ws.cell(r, 1).value = i + 1
            ws.cell(r, 2).value = None
            ws.cell(r, 3).value = None
            ws.cell(r, 4).value = "UND"
            ws.row_dimensions[r].hidden = True

    for col, nome in zip(COLS_VISIVEIS, fornecedores, strict=False):
        _escrever(ws.cell(4, col), nome)
    if fornecedores:
        ws.row_dimensions[4].height = 48  # nomes longos quebram em até 4 linhas

    if solicitacao.get("condicoes") is not None:
        _preencher_rodape(ws, solicitacao["condicoes"])

    if solicitacao.get("respostas"):
        _aba_respostas(wb, solicitacao["respostas"])
        wb.active = 0

    saida = io.BytesIO()
    wb.save(saida)
    dados = saida.getvalue()
    validar_xlsx(dados)
    return dados


def validar_xlsx(dados: bytes) -> None:
    """Confere a estrutura do arquivo gerado; lança ValueError se algo quebrou."""
    with zipfile.ZipFile(io.BytesIO(dados)) as z:
        for nome in z.namelist():
            if nome.endswith(".xml") or nome.endswith(".rels"):
                ElementTree.fromstring(z.read(nome))  # noqa: S314 — XML que nós mesmos geramos, não vem de fora
    wb = openpyxl.load_workbook(io.BytesIO(dados))
    ws = wb.worksheets[0]
    tabela = ws.tables["Tabela3"]
    if tabela.ref != REF_TABELA:
        raise ValueError(f"Tabela3 com intervalo inesperado: {tabela.ref}")
    cabecalhos = [ws.cell(5, c).value for c in range(1, len(tabela.tableColumns) + 1)]
    nomes = [c.name for c in tabela.tableColumns]
    if cabecalhos != nomes:
        raise ValueError("Cabeçalhos da Tabela3 diferentes dos nomes das colunas.")
