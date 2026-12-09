import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "_lib"))
sys.path.insert(0, str(Path(__file__).resolve().parent))

from solicitacao_pdf import LayoutNaoSuportado, ler_solicitacoes  # noqa: E402
from gerar_pdf_ficticio import gerar  # noqa: E402


def test_le_cabecalho_itens_e_continuacao():
    pdf = gerar([{
        "numero": 90001, "solicitante": "FULANA DE TAL", "setor": "SETOR TESTE - HUV",
        "itens": [
            (2, 111, ["LUVA PROCEDIMENTO", "TAMANHO M"], "CAIXA", "12,00"),
            (1, 222, ["SERINGA 10ML × LUER – LOCK"], "UNIDADE", "1.200,00"),
            (3, 333, ["FRASCO"], "FRASCO", "2,50"),
        ],
    }])
    [s] = ler_solicitacoes(pdf)
    assert s["numero"] == 90001
    assert s["solicitante"] == "FULANA DE TAL"
    assert s["centro_custos"] == "FUSVE - HUV/CIS"
    assert [i["seq"] for i in s["itens"]] == [1, 2, 3]  # ordenado por Seq
    i1, i2, i3 = s["itens"]
    assert i1["descricao"] == "SERINGA 10ML X LUER - LOCK"
    assert (i1["quantidade"], i1["unidade"]) == (1200, "UND")
    assert i2["descricao"] == "LUVA PROCEDIMENTO TAMANHO M"  # sem o código, juntado até o Rateio
    assert (i2["quantidade"], i2["unidade"]) == (12, "CX")
    assert (i3["quantidade"], i3["unidade"]) == (2.5, "FRASCO")


def test_centro_de_custos_hmk():
    pdf = gerar([{"numero": 1, "solicitante": "X", "setor": "Y",
                  "itens": [(1, 9, ["ITEM"], "UNIDADE", "1,00")]}], centro="HOSPITAL MARIO KROEFF")
    assert ler_solicitacoes(pdf)[0]["centro_custos"] == "HOSPITAL MARIO KROEFF"


def test_varias_solicitacoes_e_varias_paginas():
    itens = [(n, 1000 + n, [f"PRODUTO {n}"], "UNIDADE", "1,00") for n in range(1, 31)]
    pdf = gerar([
        {"numero": 10, "solicitante": "A", "setor": "S", "itens": itens},
        {"numero": 11, "solicitante": "B", "setor": "S", "itens": itens[:2]},
    ], itens_por_pagina=8)
    sols = ler_solicitacoes(pdf)
    assert [s["numero"] for s in sols] == [10, 11]
    assert len(sols[0]["itens"]) == 30
    assert sols[0]["itens"][-1]["descricao"] == "PRODUTO 30"
    assert len(sols[1]["itens"]) == 2


def test_texto_sobreposto_nao_duplica():
    pdf = gerar([{"numero": 5, "solicitante": "A", "setor": "S",
                  "itens": [(1, 7, ["ENDOPROTESE DE AORTA", "TORACICA RETA 30MM"], "UNIDADE", "1,00")]}],
                sobrepor=True)
    assert ler_solicitacoes(pdf)[0]["itens"][0]["descricao"] == "ENDOPROTESE DE AORTA TORACICA RETA 30MM"


def test_recusa_outro_layout():
    from reportlab.pdfgen import canvas
    import io
    buf = io.BytesIO()
    c = canvas.Canvas(buf)
    c.drawString(50, 800, "Relatório de Solicitações Pendentes")
    c.save()
    with pytest.raises(LayoutNaoSuportado):
        ler_solicitacoes(buf.getvalue())


def test_recusa_arquivo_que_nao_e_pdf():
    with pytest.raises(LayoutNaoSuportado):
        ler_solicitacoes(b"isto nao e um pdf")
