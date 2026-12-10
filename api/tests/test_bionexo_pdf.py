import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "_lib"))
sys.path.insert(0, str(Path(__file__).resolve().parent))

from bionexo_pdf import e_relatorio_bionexo, ler_bionexo  # noqa: E402
from solicitacao_pdf import LayoutNaoSuportado  # noqa: E402
from gerar_bionexo_ficticio import gerar  # noqa: E402
from gerar_pdf_ficticio import gerar as gerar_soulmv  # noqa: E402

ITENS = [
    {"codigo": "90001", "nome": "LUVA FICTICIA TAM M", "embalagem": "Caixa", "qtd": 100, "respostas": [
        {"fornecedor": ["Alfa Comercio", "de Produtos Ltda"], "item": "LUVA M", "marca": "MARCA A",
         "embalagem": "1 - CX", "qtd": 100, "preco": "12,5000", "total": "1.250,00", "obs": "VALIDADE 2031"},
        {"fornecedor": ["Beta Hospitalar"], "item": "LUVA M PROC", "marca": "MARCA B",
         "embalagem": "1 - CX", "qtd": 100, "preco": "11,9000", "total": "1.190,00"},
    ]},
    {"codigo": "90002", "nome": "SERINGA FICTICIA 10ML", "embalagem": "Unidade", "qtd": 500, "respostas": [
        {"fornecedor": ["Beta Hospitalar"], "item": "SERINGA 10ML", "marca": "MARCA C",
         "embalagem": "100 - UN", "qtd": 500, "preco": "0,3500", "total": "175,00"},
    ]},
]


def test_le_itens_e_respostas():
    pdf = gerar(12345, ITENS)
    assert e_relatorio_bionexo(pdf)
    r = ler_bionexo(pdf)
    assert r["numero"] == 12345
    assert r["centro_custos"] == "HOSPITAL FICTICIO"
    assert r["bionexo"]["forma_pagamento"] == "30 ddl - Boleto"
    assert [(i["codigo"], i["quantidade"], i["unidade"]) for i in r["itens"]] == [("90001", 100, "CX"), ("90002", 500, "UND")]
    resp = r["bionexo"]["respostas"]
    assert len(resp) == 3
    a = resp[0]
    assert a["seq"] == 1 and a["fornecedor"] == "Alfa Comercio de Produtos Ltda"
    assert a["marca"] == "MARCA A" and a["preco"] == 12.5 and a["total"] == 1250
    assert a["observacao"] == "VALIDADE 2031"
    assert resp[1]["observacao"] == ""
    assert resp[2]["seq"] == 2 and resp[2]["preco"] == 0.35


def test_relatorio_do_soulmv_nao_e_bionexo():
    pdf = gerar_soulmv([{"numero": 1, "solicitante": "X", "setor": "Y", "itens": [(1, 10, ["ITEM"], "UNIDADE", "1")]}])
    assert not e_relatorio_bionexo(pdf)
    with pytest.raises(LayoutNaoSuportado):
        ler_bionexo(pdf)
