import io
import sys
from pathlib import Path

import openpyxl
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "_lib"))

from cotacao_xlsx import CAPACIDADE, CotacaoInvalida, gerar_cotacao, validar_xlsx  # noqa: E402


def _sol(n=3, **extra):
    base = {"numero": 90001, "solicitante": "FULANA", "centro_custos": "HOSPITAL MARIO KROEFF",
            "itens": [{"seq": i, "descricao": f"PRODUTO {i}", "quantidade": i, "unidade": "CX"} for i in range(1, n + 1)]}
    base.update(extra)
    return base


def _abrir(dados):
    return openpyxl.load_workbook(io.BytesIO(dados)).active


def test_preenche_cabecalho_e_itens():
    ws = _abrir(gerar_cotacao(_sol()))
    assert (ws["B2"].value, ws["D2"].value, ws["B3"].value) == ("HOSPITAL MARIO KROEFF", 90001, "FULANA")
    assert [ws.cell(r, 2).value for r in (6, 7, 8)] == ["PRODUTO 1", "PRODUTO 2", "PRODUTO 3"]
    assert [ws.cell(r, 3).value for r in (6, 7, 8)] == [1, 2, 3]
    assert ws["D6"].value == "CX"
    # usadas visíveis, demais ocultas
    assert not ws.row_dimensions[8].hidden and ws.row_dimensions[9].hidden and ws.row_dimensions[155].hidden
    # preços, fornecedores e rodapé em branco
    assert all(ws.cell(r, c).value is None for r in (4, 6, 161, 164) for c in range(5, 35))
    # fórmulas preservadas
    assert ws["AI6"].value.startswith("=SMALL(Tabela3")
    assert ws["E157"].value.startswith("=SUMPRODUCT((E6:E156)")


def test_estrutura_valida_e_capacidade_maxima():
    dados = gerar_cotacao(_sol(CAPACIDADE))
    validar_xlsx(dados)
    ws = _abrir(dados)
    assert ws.tables["Tabela3"].ref == "A5:AL155"
    assert not ws.row_dimensions[155].hidden


def test_centro_de_custos_padrao():
    ws = _abrir(gerar_cotacao(_sol(centro_custos="")))
    assert ws["B2"].value == "FUSVE - HUV/CIS"


@pytest.mark.parametrize("sol", [
    _sol(CAPACIDADE + 1),
    _sol(0),
    _sol(numero="abc"),
    {**_sol(1), "itens": [{"descricao": "X", "quantidade": 0, "unidade": "UND"}]},
    {**_sol(1), "itens": [{"descricao": " ", "quantidade": 1, "unidade": "UND"}]},
])
def test_recusa_dados_invalidos(sol):
    with pytest.raises(CotacaoInvalida):
        gerar_cotacao(sol)
