"""Teste sob pressão das funções Python (item 125): entradas ruins ou extremas
nunca podem virar erro 500, conexão derrubada ou planilha corrompida."""
import http.client
import importlib.util
import io
import json
import sys
import threading
import zipfile
from http.server import HTTPServer
from pathlib import Path

import openpyxl
import pytest
from reportlab.pdfgen import canvas

API = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(API / "_lib"))

from cotacao_xlsx import CotacaoInvalida, gerar_cotacao  # noqa: E402
from solicitacao_pdf import MAX_PAGINAS, LayoutNaoSuportado, ler_solicitacoes  # noqa: E402

BASE = {"numero": 12345, "solicitante": "Teste", "centro_custos": "HOSPITAL FICTICIO",
        "itens": [{"seq": 1, "descricao": "ITEM FICTICIO", "quantidade": 2, "unidade": "UND"}]}


def com_item(**campos):
    return {**BASE, "itens": [{**BASE["itens"][0], **campos}]}


def test_texto_que_comeca_com_igual_nao_vira_formula():
    dados = gerar_cotacao({**com_item(descricao='=HYPERLINK("http://exemplo","clique")'),
                           "solicitante": "=1+1", "fornecedores": ["=CMD()"], "itens": [
                               {"seq": 1, "descricao": '=HYPERLINK("http://exemplo","clique")', "quantidade": 1,
                                "unidade": "UND", "precos": [1]}]})
    ws = openpyxl.load_workbook(io.BytesIO(dados)).active
    assert ws["B6"].value.startswith("=") and ws["B6"].data_type == "s"
    assert ws["B3"].data_type == "s" and ws["E4"].data_type == "s"
    with zipfile.ZipFile(io.BytesIO(dados)) as z:
        xml = z.read("xl/worksheets/sheet1.xml").decode()
    assert "<f>HYPERLINK" not in xml and "<f>1+1" not in xml and "<f>CMD" not in xml


def test_caracter_de_controle_e_removido():
    ws = openpyxl.load_workbook(io.BytesIO(gerar_cotacao(com_item(descricao="LUVA\x00 M\x07")))).active
    assert ws["B6"].value == "LUVA M"


@pytest.mark.parametrize("qtd", [float("nan"), float("inf"), "muito", True, None, 0, -1])
def test_quantidade_invalida(qtd):
    with pytest.raises(CotacaoInvalida):
        gerar_cotacao(com_item(quantidade=qtd))


@pytest.mark.parametrize("numero", ["abc", -3, 0, 1.5, 10**40, float("nan"), None, True])
def test_numero_invalido(numero):
    with pytest.raises(CotacaoInvalida):
        gerar_cotacao({**BASE, "numero": numero})


@pytest.mark.parametrize("itens", ["x", [1], [None], {"a": 1}])
def test_itens_em_formato_errado(itens):
    with pytest.raises(CotacaoInvalida):
        gerar_cotacao({**BASE, "itens": itens})


def test_preco_nan_recusado():
    with pytest.raises(CotacaoInvalida):
        gerar_cotacao({**com_item(precos=[float("nan")]), "fornecedores": ["Alfa"]})


def test_pdf_com_paginas_demais():
    saida = io.BytesIO()
    c = canvas.Canvas(saida)
    for _ in range(MAX_PAGINAS + 1):
        c.showPage()
    c.save()
    with pytest.raises(LayoutNaoSuportado, match="limite"):
        ler_solicitacoes(saida.getvalue())


# ── Funções HTTP de verdade, rodando localmente ──────────────────────────

def _servidor(arquivo):
    spec = importlib.util.spec_from_file_location(arquivo.stem.replace("-", "_"), arquivo)
    modulo = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(modulo)
    srv = HTTPServer(("127.0.0.1", 0), modulo.handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


@pytest.fixture(scope="module")
def portas():
    srvs = {nome: _servidor(API / f"{nome}.py") for nome in ("extrair-solicitacoes", "gerar-cotacao")}
    yield {nome: s.server_address[1] for nome, s in srvs.items()}
    for s in srvs.values():
        s.shutdown()


def _post(porta, corpo: bytes, tamanho=None):
    c = http.client.HTTPConnection("127.0.0.1", porta, timeout=30)
    c.putrequest("POST", "/")
    c.putheader("Content-Length", str(len(corpo)) if tamanho is None else tamanho)
    c.endheaders()
    c.send(corpo)
    r = c.getresponse()
    return r.status, r.read()


@pytest.mark.parametrize("corpo,tamanho,status", [
    (b"", None, 400),
    (b"%PDF", "abc", 400),
    (b"texto qualquer", None, 422),
    (b"%PDF-1.4\n1 0 obj", None, 422),
])
def test_http_extrair(portas, corpo, tamanho, status):
    assert _post(portas["extrair-solicitacoes"], corpo, tamanho)[0] == status


@pytest.mark.parametrize("corpo,status", [
    (b"{oi", 400),
    (b"\xff\xfe{}", 400),
    (b"[]", 400),
    (json.dumps({**BASE, "itens": [1]}).encode(), 422),
    (b'{"numero":1,"itens":[{"seq":1,"descricao":"a","quantidade":NaN,"unidade":"UND"}]}', 422),
    (json.dumps({"solicitacoes": [BASE, BASE]}).encode(), 422),
    (json.dumps({**BASE, "numero": "12345"}).encode(), 200),
])
def test_http_gerar(portas, corpo, status):
    assert _post(portas["gerar-cotacao"], corpo)[0] == status
