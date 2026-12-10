"""Monta api/_lib/modelo_cotacao.xlsx a partir do modelo da FUSVE (item 120).

Uso (uma vez, quando o modelo original mudar):
    python -I api/tools/montar_modelo_cotacao.py <Modelo_Planilha_Cotação.xlsx>

O modelo original tem 44 linhas de item (6–49). Este script o amplia pra 150
(linhas 6–155) sem mudar o desenho, só com openpyxl (nunca LibreOffice):
- linhas 50–155 recebem o mesmo estilo e as mesmas fórmulas das linhas de item;
- Tabela3 passa a ser A5:AL155 (cabeçalhos intocados);
- "Total Geral por fornecedor" desce da linha 51 pra 157, e o rodapé
  (Data Entrega / Frete / Forma Pagto / Disponibilidade) de 55–58 pra 161–164,
  com as fórmulas de total ajustadas aos novos intervalos;
- o destaque do menor preço vira uma regra só em E6:AH155;
- as "fórmulas de coluna calculada" soltas de Coluna1/Coluna2 (595+ 49.9,
  611+120 — sobra de teste, não são as fórmulas das células) são retiradas,
  pra o Excel não sugerir preencher a coluna com elas;
- todas as linhas de item vazias e ocultas (o gerador mostra só as usadas);
- rodapé com 10 linhas (161–170): as 4 do modelo + 6 extras vazias e ocultas,
  no mesmo estilo, pra campos como Marca/Medida (o gerador preenche e mostra
  só as usadas — item 121). Frete fica sempre na 162 (fórmula do total);
- quadro "Espaço para imagem" abaixo do rodapé (linhas 172–196), com borda;
- impressão: A4 deitado, 1 página de largura, quantas de altura precisar,
  linhas 1–5 repetidas no topo de cada página.
"""
from __future__ import annotations

import copy
import sys
from pathlib import Path

import openpyxl
from openpyxl.formatting.rule import Rule
from openpyxl.styles import Alignment, Border, Font, Side
from openpyxl.utils import get_column_letter as L

PRIMEIRA, ULTIMA = 6, 155          # linhas de item
LINHA_TOTAL = 157
RODAPE = {161: "Data Entrega", 162: "Frete R$", 163: "Forma Pagto", 164: "Disponibilidade"}
RODAPE_FIM = 170                    # 165–170: linhas extras do rodapé
IMG_TITULO, IMG_INI, IMG_FIM = 172, 173, 196
COL_FIM = 38                        # AL
COLS_PRECO = range(5, 35)           # E..AH

DESTINO = Path(__file__).resolve().parents[1] / "_lib" / "modelo_cotacao.xlsx"


def copiar_estilo(origem, destino):
    destino._style = copy.copy(origem._style)


def rodape_extra(ws) -> None:
    """Linhas 165..RODAPE_FIM com o estilo da 164, sem rótulo e ocultas."""
    for r in range(max(RODAPE) + 1, RODAPE_FIM + 1):
        for c in range(1, COL_FIM + 1):
            copiar_estilo(ws.cell(max(RODAPE), c), ws.cell(r, c))
            ws.cell(r, c).value = None
        for c in COLS_PRECO:
            ws.cell(r, c).number_format = "General"
        ws.merge_cells(f"C{r}:D{r}")
        ws.row_dimensions[r].height = ws.row_dimensions[max(RODAPE)].height
        ws.row_dimensions[r].hidden = True


def quadro_imagem(ws) -> None:
    fino = Side(style="thin", color="7F7F7F")
    fonte = Font(name="Bahnschrift Light SemiCondensed", size=12, bold=True)
    ws.cell(IMG_TITULO, 1).value = "ESPAÇO PARA IMAGEM"
    ws.cell(IMG_TITULO, 1).font = fonte
    ws.merge_cells(start_row=IMG_INI, start_column=1, end_row=IMG_FIM, end_column=COL_FIM)
    for r in range(IMG_INI, IMG_FIM + 1):
        ws.row_dimensions[r].height = 20
        for c in range(1, COL_FIM + 1):
            ws.cell(r, c).border = Border(
                left=fino if c == 1 else None, right=fino if c == COL_FIM else None,
                top=fino if r == IMG_INI else None, bottom=fino if r == IMG_FIM else None,
            )
    ws.cell(IMG_INI, 1).alignment = Alignment(horizontal="center", vertical="center")


def impressao(ws) -> None:
    ws.print_area = f"A1:AL{IMG_FIM}"
    ws.print_title_rows = "1:5"
    ws.page_setup.orientation = "landscape"
    ws.page_setup.paperSize = ws.PAPERSIZE_A4
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.page_setup.fitToWidth = 1
    ws.page_setup.fitToHeight = 0


def main(caminho: str) -> None:
    wb = openpyxl.load_workbook(caminho)
    ws = wb.active

    # ---- guarda o que vai descer (linha do total e rodapé), antes de mexer
    total_antigo = {c: ws.cell(51, c) for c in range(1, COL_FIM + 1)}
    total_estilos = {c: copy.copy(total_antigo[c]._style) for c in total_antigo}
    total_valores = {c: total_antigo[c].value for c in total_antigo}
    rod_estilos = {r: {c: copy.copy(ws.cell(r, c)._style) for c in range(1, COL_FIM + 1)} for r in range(55, 59)}
    rod_valores = {r: {c: ws.cell(r, c).value for c in range(1, COL_FIM + 1)} for r in range(55, 59)}
    alt_total = ws.row_dimensions[51].height
    alt_rod = ws.row_dimensions[55].height

    for faixa in ["B51:D51", "C55:D55", "C56:D56", "C57:D57", "C58:D58"]:
        ws.unmerge_cells(faixa)
    for r in range(50, 63):
        for c in range(1, COL_FIM + 1):
            ws.cell(r, c).value = None
            ws.cell(r, c)._style = copy.copy(ws.cell(62, c)._style)

    # ---- linhas de item 6..155: estilo da linha 7 (modelo), fórmulas por linha
    for r in range(PRIMEIRA, ULTIMA + 1):
        ws.row_dimensions[r].height = 30
        for c in range(1, COL_FIM + 1):
            cel = ws.cell(r, c)
            if r > 7:  # o modelo tinha linhas com alinhamento diferente; padroniza pela 7
                copiar_estilo(ws.cell(7, c), cel)
            cel.value = None
        ws.cell(r, 1).value = r - PRIMEIRA + 1
        ws.cell(r, 4).value = "UND"
        ws.cell(r, 35).value = "=SMALL(Tabela3[[#This Row],[Coluna1]:[Coluna30]],1)"
        ws.cell(r, 36).value = f"=INDEX($E$5:$AN$5, MATCH(AI{r}, E{r}:AN{r}, 0))"
        ws.cell(r, 37).value = "=Tabela3[[#This Row],[Qtd.]]*Tabela3[[#This Row],[Menor\nPreço]]"
        ws.cell(r, 38).value = "=COUNT(Tabela3[[#This Row],[Coluna1]:[Coluna30]])"
        ws.row_dimensions[r].hidden = True

    # ---- total e rodapé nas linhas novas
    for c in range(1, COL_FIM + 1):
        ws.cell(LINHA_TOTAL, c)._style = total_estilos[c]
        v = total_valores[c]
        if isinstance(v, str) and v.startswith("=SUMPRODUCT"):
            col = L(c)
            v = f"=SUMPRODUCT(({col}{PRIMEIRA}:{col}{ULTIMA + 1})*($C${PRIMEIRA}:$C${ULTIMA + 1}))"
            if "ISNUMBER" in total_valores[c]:
                v += f"+IF(ISNUMBER({col}162),{col}162,0)"
        ws.cell(LINHA_TOTAL, c).value = v
    ws.merge_cells(f"B{LINHA_TOTAL}:D{LINHA_TOTAL}")
    ws.row_dimensions[LINHA_TOTAL].height = alt_total
    for (novo, rotulo), antigo in zip(RODAPE.items(), range(55, 59)):
        for c in range(1, COL_FIM + 1):
            ws.cell(novo, c)._style = rod_estilos[antigo][c]
            ws.cell(novo, c).value = rod_valores[antigo][c]
        ws.merge_cells(f"C{novo}:D{novo}")
        ws.row_dimensions[novo].height = alt_rod
    for r in range(ULTIMA + 1, max(RODAPE) + 1):
        if r != LINHA_TOTAL and r not in RODAPE:
            ws.row_dimensions[r].height = None

    # ---- Tabela3
    t = ws.tables["Tabela3"]
    t.ref = f"A5:AL{ULTIMA}"
    t.autoFilter.ref = f"A5:AL{ULTIMA}"
    for col in t.tableColumns:
        col.calculatedColumnFormula = None

    # ---- destaque do menor preço: uma regra só
    regras = [r for cf in ws.conditional_formatting for r in cf.rules]
    dxf = regras[1].dxf if len(regras) > 1 else regras[0].dxf
    ws.conditional_formatting._cf_rules.clear()
    ws.conditional_formatting.add(
        f"E{PRIMEIRA}:AH{ULTIMA}",
        Rule(type="expression", formula=[f"E{PRIMEIRA}=SMALL($E{PRIMEIRA}:$AH{PRIMEIRA},1)"], dxf=dxf),
    )

    rodape_extra(ws)
    quadro_imagem(ws)
    impressao(ws)

    # ---- cabeçalho limpo (o gerador preenche)
    ws["B2"].value = None
    ws["D2"].value = None
    ws["B3"].value = None
    for c in COLS_PRECO:
        ws.cell(4, c).value = None

    DESTINO.parent.mkdir(parents=True, exist_ok=True)
    wb.save(DESTINO)
    print(f"Modelo salvo em {DESTINO}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
