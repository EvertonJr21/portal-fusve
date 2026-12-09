"""Gera PDFs FICTÍCIOS no mesmo layout do "Relatório de Solicitação de Compras"
do SoulMV, pros testes (os PDFs reais têm nomes e valores reais e não vão pro
repositório). As posições x imitam as medidas de um relatório real."""
from __future__ import annotations

import io

from reportlab.lib.pagesizes import landscape, A4
from reportlab.pdfgen import canvas

X = dict(seq=11, cod=26, desc=63, clas=216, unid=261, qtd=324, cons=395)


def _cabecalho(c, centro, numero, solicitante, setor, y):
    c.setFont("Helvetica", 8)
    c.drawString(0, y, centro)
    c.drawString(700, y, "Página: 1 /1")
    c.drawString(0, y - 10, "SOULMV - Sistema de Gerenciamento de Compras")
    c.drawString(0, y - 20, "Relatório de Solicitação de Compras")
    c.drawString(40, y - 32, f"Solicitação: {numero}")
    c.drawString(40, y - 42, f"Solicitante: {solicitante}")
    c.drawString(500, y - 42, "Data Solic.: 01/01/2030")
    c.drawString(40, y - 52, f"Setor: 1 {setor}")
    c.drawString(500, y - 52, "Data da Impressão:")
    y -= 80
    for nome, x in [("Seq", 6), ("Produto", 106), ("Clas.ABC", 216), ("Unidade", 264),
                    ("Quantidade", 311), ("Cons.", 369), ("Méd", 392), ("Mensal", 410), ("Quantidade", 527)]:
        c.drawString(x, y, nome)
    return y - 12


def gerar(solicitacoes: list[dict], centro="FUSVE - HUV/CIS", itens_por_pagina=20,
          sobrepor: bool = False) -> bytes:
    """solicitacoes: [{numero, solicitante, setor, itens: [(seq, cod, [linhas], unid, qtd)]}]"""
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=landscape(A4))
    _, altura = landscape(A4)
    for s in solicitacoes:
        y = _cabecalho(c, centro, s["numero"], s["solicitante"], s["setor"], altura - 20)
        n = 0
        for seq, cod, linhas, unid, qtd in s["itens"]:
            if n and n % itens_por_pagina == 0:
                c.showPage()
                y = _cabecalho(c, centro, s["numero"], s["solicitante"], s["setor"], altura - 20)
            c.setFont("Helvetica", 8)
            c.drawString(X["seq"], y, str(seq))
            c.drawString(X["cod"], y, str(cod))
            c.drawString(X["desc"], y, linhas[0])
            c.drawString(X["unid"], y, unid)
            c.drawString(X["qtd"], y, qtd)
            c.drawString(X["cons"], y, "0,00")
            for extra in linhas[1:]:
                y -= 10
                c.drawString(X["desc"], y, extra)
                if sobrepor:  # o MV às vezes desenha o mesmo trecho de novo
                    c.drawString(X["desc"] + 0.4, y, extra)
            y -= 18
            c.drawString(0, y, f"Rateio: 1 - SETOR {unid}")
            c.drawString(X["qtd"], y, qtd)
            y -= 22
            n += 1
        c.showPage()
    c.save()
    return buf.getvalue()
