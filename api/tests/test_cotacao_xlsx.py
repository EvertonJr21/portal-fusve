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


def test_rodape_com_condicoes_editadas_e_campos_extras():
    condicoes = [
        {"rotulo": "Data Entrega", "valor": "20/12/2026"},
        {"rotulo": "Frete R$", "valor": "150,50"},
        {"rotulo": "Forma Pagto", "valor": "28 dias"},
        {"rotulo": "Disponibilidade", "valor": ""},
        {"rotulo": "Marca", "valor": ""},
        {"rotulo": "Medida", "valor": "10 cm"},
    ]
    dados = gerar_cotacao(_sol(condicoes=condicoes))
    validar_xlsx(dados)
    ws = _abrir(dados)
    assert [ws.cell(r, 3).value for r in range(161, 167)] == [
        "Data Entrega", "Frete R$", "Forma Pagto", "Disponibilidade", "Marca", "Medida"]
    assert ws["E161"].value.strftime("%d/%m/%Y") == "20/12/2026" and ws["E161"].number_format == "dd/mm/yyyy"
    assert ws["E162"].value == 150.5 and ws["AH162"].value == 150.5  # número: entra no total
    assert ws["F163"].value == "28 dias" and ws["E164"].value is None
    assert ws["E166"].value == "10 cm"
    assert not ws.row_dimensions[166].hidden and ws.row_dimensions[167].hidden
    assert ws["E157"].value.endswith("IF(ISNUMBER(E162),E162,0)")


def test_frete_fica_sempre_na_162_e_linhas_sem_uso_somem():
    ws = _abrir(gerar_cotacao(_sol(condicoes=[{"rotulo": "Marca", "valor": "X"}, {"rotulo": "Frete", "valor": "CIF"}])))
    assert (ws["C161"].value, ws["E161"].value) == ("Marca", "X")
    assert (ws["C162"].value, ws["E162"].value) == ("Frete", "CIF")
    assert ws.row_dimensions[163].hidden and ws.row_dimensions[164].hidden


def test_sem_condicoes_mantem_rodape_do_modelo():
    ws = _abrir(gerar_cotacao(_sol()))
    assert [ws.cell(r, 3).value for r in range(161, 165)] == ["Data Entrega", "Frete R$", "Forma Pagto", "Disponibilidade"]
    assert ws.row_dimensions[165].hidden


@pytest.mark.parametrize("condicoes", [
    "x",
    [{"rotulo": "", "valor": "sem nome"}],
    [{"rotulo": f"C{i}", "valor": ""} for i in range(10)],
])
def test_recusa_condicoes_invalidas(condicoes):
    with pytest.raises(CotacaoInvalida):
        gerar_cotacao(_sol(condicoes=condicoes))
