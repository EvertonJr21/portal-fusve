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


# ---- item 122: fornecedores e respostas do Bionexo ----
FORN = [f"FORNECEDOR {i}" for i in range(1, 9)]


def test_fornecedores_nas_8_colunas_visiveis_e_precos():
    itens = [{"seq": 1, "descricao": "A", "quantidade": 2, "unidade": "UND", "precos": [1.5, None, "2,25"]},
             {"seq": 2, "descricao": "B", "quantidade": 1, "unidade": "UND", "precos": []}]
    dados = gerar_cotacao(_sol(itens=itens, fornecedores=FORN))
    validar_xlsx(dados)
    ws = _abrir(dados)
    assert [ws.cell(4, c).value for c in (5, 6, 7, 8, 9, 32, 33, 34)] == FORN
    assert all(ws.cell(4, c).value is None for c in range(10, 32))  # J..AE ocultas e vazias
    assert (ws["E6"].value, ws["F6"].value, ws["G6"].value) == (1.5, None, 2.25)
    assert ws["E7"].value is None
    assert ws["AI6"].value.startswith("=SMALL(Tabela3")  # fórmulas intactas


def test_recusa_mais_de_8_fornecedores_e_precos_demais():
    with pytest.raises(CotacaoInvalida):
        gerar_cotacao(_sol(fornecedores=FORN + ["NONO"]))
    itens = [{"seq": 1, "descricao": "A", "quantidade": 1, "unidade": "UND", "precos": [1, 2]}]
    with pytest.raises(CotacaoInvalida):
        gerar_cotacao(_sol(itens=itens, fornecedores=["SO UM"]))


def test_aba_respostas_com_marca():
    resp = [{"item": 1, "codigo": "90001", "produto": "LUVA", "fornecedor": "ALFA", "marca": "MARCA A",
             "ofertado": "LUVA M", "embalagem": "1 - CX", "quantidade": 100, "preco": 12.5, "total": 1250,
             "na_planilha": True, "menor": True, "status": "Para análise", "observacao": "VALIDADE 2031"}]
    dados = gerar_cotacao(_sol(fornecedores=["ALFA"], respostas=resp))
    validar_xlsx(dados)
    wb = openpyxl.load_workbook(io.BytesIO(dados))
    assert wb.sheetnames[0] == "COT 1" and wb.active.title == "COT 1"
    ws = wb["Respostas"]
    assert ws["E1"].value == "Marca" and ws["E2"].value == "MARCA A" and ws["I2"].value == 12.5
    assert ws["K2"].value == "Sim"
