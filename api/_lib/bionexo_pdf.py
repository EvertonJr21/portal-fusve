"""Leitura do PDF "Relatório geral de PDC" do Bionexo (item 122, módulo Cotações).

ler_bionexo(fonte) -> dict no mesmo formato de uma solicitação de
solicitacao_pdf.ler_solicitacoes(), mais a chave "bionexo" com a forma de
pagamento pedida e as respostas dos fornecedores:

    {"numero": 27303, "solicitante": "", "centro_custos": "HOSPITAL MARIO KROEFF",
     "itens": [{"seq": 1, "codigo": "17512", "descricao": "...", "quantidade": 200, "unidade": "UND"}],
     "bionexo": {"forma_pagamento": "30 ddl - Boleto",
                 "respostas": [{"seq": 1, "fornecedor": "...", "item": "...", "marca": "...",
                                "embalagem": "...", "quantidade": 200, "preco": 2.8821,
                                "total": 576.42, "status": "Para análise", "observacao": "..."}]}}

A leitura é por POSIÇÃO DE COLUNA, a partir dos cabeçalhos das tabelas
("Código / Nome do item / Embalagem / Qntd. solicitada" de cada item e
"Fornecedor / Informações do produto / Qntd. / Preço unit. / Total / Status"
de cada resposta). Texto corrido não serve: o nome do fornecedor quebra em
várias linhas e fica intercalado com a descrição do produto.
"""
from __future__ import annotations

import io
import re
import unicodedata
from typing import Union

import pdfplumber

from solicitacao_pdf import LayoutNaoSuportado, UNIDADES, _limpar, _linhas, _numero_br, _texto

TITULO = "relatorio geral de pdc"
FIM = "resumo dos valores por fornecedor"
CAMPOS = {"Item:": "item", "Marca:": "marca", "Embalagem:": "embalagem"}


def _sem_acento(s: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn").lower()


def e_relatorio_bionexo(fonte: Union[bytes, bytearray, str]) -> bool:
    arquivo = io.BytesIO(fonte) if isinstance(fonte, (bytes, bytearray)) else fonte
    try:
        with pdfplumber.open(arquivo) as pdf:
            return bool(pdf.pages) and TITULO in _sem_acento(pdf.pages[0].extract_text() or "")
    except Exception:  # noqa: BLE001
        return False


def _x(ln, palavra):
    return next((w for w in ln if w["text"] == palavra), None)


def _valor(t: str):
    """'6,0000' ou 'R$6,0000' (o "R$" às vezes vem colado) -> '6,0000'; senão None."""
    m = re.fullmatch(r"(?:R\$)?([\d.]+,\d+)", t)
    return m.group(1) if m else None


def _numero(q):
    return int(q) if q is not None and float(q).is_integer() else q


def ler_bionexo(fonte: Union[bytes, bytearray, str]) -> dict:
    arquivo = io.BytesIO(fonte) if isinstance(fonte, (bytes, bytearray)) else fonte
    try:
        pdf = pdfplumber.open(arquivo)
    except Exception as e:  # noqa: BLE001
        raise LayoutNaoSuportado("Não foi possível abrir o arquivo como PDF.") from e

    numero = None
    centro = ""
    forma_pagamento = ""
    itens: list[dict] = []
    respostas: list[dict] = []
    item_cols = None     # (x do nome, x da embalagem, x da qtd. solicitada)
    resp_cols = None     # (x informações, x qntd., x preço, x total, x status)
    esperando_item = False
    esperando_pagamento = False
    resp = None          # resposta em leitura
    campo = None         # campo atual da resposta (item/marca/embalagem)
    em_obs = False
    viu_titulo = False

    with pdf:
        linhas = []
        for page in pdf.pages:
            linhas += _linhas(page.dedupe_chars())

    def fechar():
        nonlocal resp, campo, em_obs
        if resp is not None:
            for k in ("fornecedor", "item", "marca", "embalagem", "status", "observacao"):
                resp[k] = _limpar(" ".join(resp[k]))
            resp["observacao"] = "" if resp["observacao"] in ("-", "") else resp["observacao"]
            respostas.append(resp)
        resp, campo, em_obs = None, None, False

    for n, ln in enumerate(linhas):
        txt = _texto(ln)
        sem = _sem_acento(txt)
        if n == 0:
            centro = _limpar(re.sub(r"\s*data do relat[oó]rio.*$", "", txt, flags=re.I)).upper()
        if TITULO in sem:
            viu_titulo = True
        if FIM in sem:
            fechar()
            break
        if numero is None:
            m = re.search(r"solicita\w*\s*n[º°o.]*\s*(\d+)", sem)
            if m:
                numero = int(m.group(1))
        if esperando_pagamento:
            # linha com as 2 datas e a forma de pagamento à direita
            pag = re.sub(r"^.*?\d{2}/\d{2}/\d{4}\s+[àa]s\s+\S+\s+\d{2}/\d{2}/\d{4}\s+[àa]s\s+\S+\s*", "", txt)
            forma_pagamento = _limpar(pag) if pag != txt else ""
            esperando_pagamento = False
            continue
        if "forma de pagamento" in sem and not forma_pagamento:
            esperando_pagamento = True
            continue

        # cabeçalho de item: "1 Código Nome do item Embalagem Qntd. solicitada"
        if _x(ln, "Código") and _x(ln, "Embalagem") and "nome do item" in sem:
            fechar()
            item_cols = (_x(ln, "Nome")["x0"], _x(ln, "Embalagem")["x0"], _x(ln, "Qntd.")["x0"])
            esperando_item = True
            continue
        if esperando_item and item_cols and re.fullmatch(r"\d+", ln[0]["text"]):
            x_nome, x_emb, x_qtd = item_cols
            nome = [w["text"] for w in ln[1:] if w["x0"] < x_emb - 3]
            emb = [w["text"] for w in ln if x_emb - 3 <= w["x0"] < x_qtd - 3]
            qtd = [w["text"] for w in ln if w["x0"] >= x_qtd - 3]
            q = _numero_br(qtd[0]) if qtd else None
            u = " ".join(emb).upper()
            if nome and q:
                itens.append({"seq": len(itens) + 1, "codigo": ln[0]["text"], "descricao": _limpar(" ".join(nome)),
                              "quantidade": _numero(q), "unidade": UNIDADES.get(u, u) or "UND"})
            esperando_item = False
            continue

        # cabeçalho de resposta
        if _x(ln, "Fornecedor") and _x(ln, "Status") and "informacoes do produto" in sem:
            fechar()
            resp_cols = (_x(ln, "Informações")["x0"], _x(ln, "Qntd.")["x0"], _x(ln, "Preço")["x0"],
                         ln[[w["text"] for w in ln].index("Total(R$)")]["x0"] if _x(ln, "Total(R$)") else _x(ln, "Preço")["x1"] + 40,
                         _x(ln, "Status")["x0"])
            continue
        if resp_cols is None or not itens:
            continue
        x_info, x_qtd, x_preco, x_total, x_status = resp_cols

        if resp is None:
            precos = [_valor(w["text"]) for w in ln if x_preco - 3 <= w["x0"] < x_total - 3 and _valor(w["text"])]
            if not precos:
                continue
            totais = [_valor(w["text"]) for w in ln if x_total - 3 <= w["x0"] < x_status - 3 and _valor(w["text"])]
            qtds = [w["text"] for w in ln if x_qtd - 3 <= w["x0"] < x_preco - 3]
            q = _numero_br(qtds[0]) if qtds else None
            resp = {"seq": itens[-1]["seq"], "fornecedor": [], "item": [], "marca": [], "embalagem": [],
                    "quantidade": _numero(q), "preco": _numero_br(precos[0]),
                    "total": _numero_br(totais[0]) if totais else None, "status": [], "observacao": []}

        if em_obs or (ln[0]["x0"] < x_info - 5 and _sem_acento(ln[0]["text"]).startswith("observacao")):
            em_obs = True
            resp["observacao"].append(re.sub(r"^(Observa[çc][ãa]o)?\s*(do\s+)?(fornecedor:)?\s*", "", txt))
            continue
        for w in ln:
            if w["x0"] < x_info - 5:
                resp["fornecedor"].append(w["text"])
            elif w["x0"] < x_qtd - 3:
                if w["text"] in CAMPOS:
                    campo = CAMPOS[w["text"]]
                elif campo:
                    resp[campo].append(w["text"])
            elif w["x0"] >= x_status - 5:
                resp["status"].append(w["text"])
    fechar()

    if not viu_titulo:
        raise LayoutNaoSuportado("Este PDF não é o \"Relatório geral de PDC\" do Bionexo.")
    if not itens:
        raise LayoutNaoSuportado("Nenhum item encontrado no relatório do Bionexo.")
    return {
        "numero": numero,
        "solicitante": "",
        "centro_custos": centro,
        "itens": itens,
        "bionexo": {"forma_pagamento": forma_pagamento, "respostas": respostas},
    }


if __name__ == "__main__":
    import argparse
    import json

    ap = argparse.ArgumentParser(description="Lê o Relatório geral de PDC do Bionexo e imprime o JSON.")
    ap.add_argument("pdf")
    print(json.dumps(ler_bionexo(ap.parse_args().pdf), ensure_ascii=False, indent=2))
