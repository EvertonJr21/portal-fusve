"""Gera um "Relatório geral de PDC" do Bionexo FICTÍCIO (A4 retrato), com as
mesmas posições de coluna do relatório real, pros testes do item 122. Nomes,
marcas e preços são inventados — o relatório real não vai pro repositório."""
from __future__ import annotations

import io

from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas


def gerar(numero: int, itens: list[dict], hospital="Hospital Ficticio", pagamento="30 ddl - Boleto") -> bytes:
    """itens: [{codigo, nome, embalagem, qtd, respostas: [{fornecedor: [linhas], item, marca,
    embalagem, qtd, preco, total, obs}]}]"""
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=A4)
    _, altura = A4
    y = altura - 30

    def linha(partes, dy=10):
        nonlocal y
        if y < 60:
            c.showPage()
            y = altura - 30
        c.setFont("Helvetica", 7)
        for x, t in partes:
            c.drawString(x, y, t)
        y -= dy

    linha([(425, f"{hospital} Data do relatório")])
    linha([(24, "Relatório geral de PDC"), (510, "10/12/2030")])
    linha([(24, f"Título: Solicitacao N. {numero} - Comprador FICTICIO")])
    linha([(24, "Data de criação"), (124, "Vencimento"), (224, "Forma de pagamento")])
    linha([(24, "01/12/2030 às 10h00min"), (124, "03/12/2030 às 10h00min"), (224, pagamento)], 16)
    for n, it in enumerate(itens, 1):
        linha([(24, str(n)), (41, "Código"), (77, "Nome do item"), (470, "Embalagem"), (520, "Qntd. solicitada")])
        linha([(41, it["codigo"]), (77, it["nome"]), (470, it["embalagem"]), (520, str(it["qtd"]))], 14)
        for r in it["respostas"]:
            linha([(24, "Fornecedor"), (105, "Informações do produto"), (314, "Qntd."),
                   (360, "Preço unit.(R$)"), (430, "Total(R$)"), (491, "Status")])
            forn = list(r["fornecedor"])
            info = [f"Item: {r['item']}", f"Marca: {r['marca']}", f"Embalagem: {r['embalagem']}"]
            for i in range(max(len(forn), len(info))):
                partes = []
                if i < len(forn):
                    partes.append((24, forn[i]))
                if i < len(info):
                    partes.append((105, info[i]))
                if i == 0:
                    partes += [(314, str(r["qtd"])), (360, "R$"), (370, r["preco"]),
                               (430, "R$"), (440, r["total"]), (491, "Para análise")]
                linha(partes)
            if r.get("obs"):
                linha([(24, f"Observação do fornecedor: {r['obs']}")])
            y -= 6
    linha([(24, "Resumo dos valores por fornecedor")])
    linha([(24, "Fornecedor Total")])
    c.save()
    return buf.getvalue()
