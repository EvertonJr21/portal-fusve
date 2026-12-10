"""Preenche a planilha de cotação da FUSVE a partir de uma solicitação (item 120).

gerar_cotacao(solicitacao) -> bytes do .xlsx, a partir de modelo_cotacao.xlsx
(montado por api/tools/montar_modelo_cotacao.py). Regras:
- só openpyxl; nunca LibreOffice, nunca inserir/apagar linha;
- cabeçalho: B2 centro de custos, D2 nº da solicitação, B3 solicitante;
- itens nas linhas 6..155 (A nº do item, B descrição, C quantidade, D unidade);
  as linhas usadas ficam visíveis e as demais ocultas (row_dimensions.hidden);
- preços (E..AH) e nomes de fornecedor (linha 4) ficam em branco;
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
import re
import unicodedata
import zipfile
from pathlib import Path
from xml.etree import ElementTree

import openpyxl

MODELO = Path(__file__).resolve().parent / "modelo_cotacao.xlsx"
PRIMEIRA, ULTIMA = 6, 155
CAPACIDADE = ULTIMA - PRIMEIRA + 1  # 150
REF_TABELA = "A5:AL155"
CENTRO_CUSTOS_PADRAO = "FUSVE - HUV/CIS"
LINHA_FRETE = 162
LINHAS_CONDICAO = [161, 163, 164, 165, 166, 167, 168, 169, 170]  # sem a do frete
COLS_FORNECEDOR = range(5, 35)  # E..AH


class CotacaoInvalida(ValueError):
    """Dados da solicitação que não cabem ou não fazem sentido na planilha."""


def _texto(v, limite: int = 500) -> str:
    s = re.sub(r"\s+", " ", str(v or "")).strip()
    return s[:limite]


def _quantidade(v):
    try:
        q = float(str(v).replace(",", "."))
    except (TypeError, ValueError):
        raise CotacaoInvalida(f"Quantidade inválida: {v!r}") from None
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
        ws.cell(r, 3).value = rotulo
        v = _valor_condicao(valor, e_frete)
        for col in COLS_FORNECEDOR:
            cel = ws.cell(r, col)
            cel.value = v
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


def gerar_cotacao(solicitacao: dict) -> bytes:
    numero = solicitacao.get("numero")
    try:
        numero = int(numero)
    except (TypeError, ValueError):
        raise CotacaoInvalida("Número da solicitação inválido.") from None
    itens = solicitacao.get("itens") or []
    if not itens:
        raise CotacaoInvalida("A solicitação não tem nenhum item.")
    if len(itens) > CAPACIDADE:
        raise CotacaoInvalida(f"A planilha comporta até {CAPACIDADE} itens; esta solicitação tem {len(itens)}.")

    wb = openpyxl.load_workbook(MODELO)
    ws = wb.active
    ws["B2"].value = _texto(solicitacao.get("centro_custos")) or CENTRO_CUSTOS_PADRAO
    ws["D2"].value = numero
    ws["B3"].value = _texto(solicitacao.get("solicitante"))

    for i in range(CAPACIDADE):
        r = PRIMEIRA + i
        if i < len(itens):
            it = itens[i]
            descricao = _texto(it.get("descricao"))
            if not descricao:
                raise CotacaoInvalida(f"O item {i + 1} está sem descrição.")
            ws.cell(r, 1).value = i + 1
            ws.cell(r, 2).value = descricao
            ws.cell(r, 3).value = _quantidade(it.get("quantidade"))
            ws.cell(r, 4).value = _texto(it.get("unidade"), 10).upper() or "UND"
            ws.row_dimensions[r].hidden = False
        else:
            ws.cell(r, 1).value = i + 1
            ws.cell(r, 2).value = None
            ws.cell(r, 3).value = None
            ws.cell(r, 4).value = "UND"
            ws.row_dimensions[r].hidden = True

    if solicitacao.get("condicoes") is not None:
        _preencher_rodape(ws, solicitacao["condicoes"])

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
                ElementTree.fromstring(z.read(nome))  # XML bem formado
    wb = openpyxl.load_workbook(io.BytesIO(dados))
    ws = wb.active
    tabela = ws.tables["Tabela3"]
    if tabela.ref != REF_TABELA:
        raise ValueError(f"Tabela3 com intervalo inesperado: {tabela.ref}")
    cabecalhos = [ws.cell(5, c).value for c in range(1, len(tabela.tableColumns) + 1)]
    nomes = [c.name for c in tabela.tableColumns]
    if cabecalhos != nomes:
        raise ValueError("Cabeçalhos da Tabela3 diferentes dos nomes das colunas.")
