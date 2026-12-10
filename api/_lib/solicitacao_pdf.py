"""Leitura do PDF "Relatório de Solicitação de Compras" do SoulMV (item 120).

Funções puras, sem I/O além de abrir o PDF recebido (bytes ou caminho):
- ler_solicitacoes(fonte) -> lista de solicitações, cada uma com número,
  solicitante, centro de custos e itens (seq, descrição, quantidade, unidade).

A leitura é por POSIÇÃO DE COLUNA, a partir do cabeçalho da tabela
("Seq / Produto / Clas.ABC / Unidade / Quantidade / Cons."), não por regex
sobre o texto corrido — o mesmo relatório muda de largura de um PDF pro outro.

Regras (validadas contra PDFs reais do HUV e do HMK):
- descrição sem o código do produto; linhas de continuação (abaixo do item,
  na coluna da descrição) são juntadas até o "Rateio:";
- itens em ordem de Seq (o MV às vezes imprime fora de ordem);
- unidades: UNIDADE -> UND, CAIXA -> CX (as demais ficam como vieram);
- "×" -> "X", "–"/"—" -> "-";
- texto sobreposto do PDF: caracteres duplicados são removidos
  (dedupe_chars) e uma linha de continuação que repete as 4 primeiras
  palavras do que já foi lido é ignorada;
- centro de custos: a 1ª linha do relatório (ex.: "FUSVE - HUV/CIS",
  "HOSPITAL MARIO KROEFF"); padrão "FUSVE - HUV/CIS" se não der pra ler;
- o relatório "Solicitações Pendentes" (outro layout) é recusado com
  LayoutNaoSuportado.
"""
from __future__ import annotations

import io
import re
import unicodedata
from dataclasses import dataclass, field, asdict
from typing import Union

import pdfplumber

CENTRO_CUSTOS_PADRAO = "FUSVE - HUV/CIS"
TITULO_RELATORIO = "relatorio de solicitacao de compras"
UNIDADES = {"UNIDADE": "UND", "CAIXA": "CX"}


MAX_PAGINAS = 100  # item 125: um PDF de solicitação real tem poucas páginas


def abrir_pdf(arquivo):
    """Abre o PDF e recusa arquivo corrompido ou com páginas demais."""
    try:
        pdf = pdfplumber.open(arquivo)
        paginas = len(pdf.pages)
    except Exception as e:  # noqa: BLE001 — PDF corrompido / não é PDF
        raise LayoutNaoSuportado("Não foi possível abrir o arquivo como PDF.") from e
    if paginas > MAX_PAGINAS:
        pdf.close()
        raise LayoutNaoSuportado(f"O PDF tem {paginas} páginas; o limite é {MAX_PAGINAS}. Envie uma solicitação por arquivo.")
    return pdf


class LayoutNaoSuportado(ValueError):
    """O PDF não é um "Relatório de Solicitação de Compras" do SoulMV."""


@dataclass
class Item:
    seq: int
    descricao: str
    quantidade: float
    unidade: str
    codigo: str = ""


@dataclass
class Solicitacao:
    numero: int
    solicitante: str = ""
    centro_custos: str = CENTRO_CUSTOS_PADRAO
    setor: str = ""
    itens: list[Item] = field(default_factory=list)

    def para_dict(self) -> dict:
        d = asdict(self)
        for it in d["itens"]:
            q = it["quantidade"]
            it["quantidade"] = int(q) if float(q).is_integer() else q
        return d


def _sem_acento(s: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn").lower()


def _limpar(s: str) -> str:
    s = s.replace("×", "X").replace("–", "-").replace("—", "-")
    return re.sub(r"\s+", " ", s).strip()


def _numero_br(s: str) -> float | None:
    s = s.strip()
    if not re.fullmatch(r"\d{1,3}(\.\d{3})*(,\d+)?|\d+(,\d+)?", s):
        return None
    return float(s.replace(".", "").replace(",", "."))


def _linhas(page) -> list[list[dict]]:
    """Palavras da página agrupadas por linha (mesma altura, tolerância 3pt)."""
    palavras = page.extract_words(keep_blank_chars=False, use_text_flow=False)
    palavras.sort(key=lambda w: (round(w["top"]), w["x0"]))
    linhas: list[list[dict]] = []
    for w in palavras:
        if linhas and abs(linhas[-1][0]["top"] - w["top"]) <= 3:
            linhas[-1].append(w)
        else:
            linhas.append([w])
    for ln in linhas:
        ln.sort(key=lambda w: w["x0"])
    return linhas


def _texto(ln: list[dict]) -> str:
    return " ".join(w["text"] for w in ln)


@dataclass
class _Colunas:
    desc_ini: float  # depois do código do produto
    clas: float      # início de "Clas.ABC" (a descrição termina antes)
    unid_ini: float
    qtd_ini: float
    qtd_fim: float   # início de "Cons." (a quantidade termina antes)


def _colunas(ln: list[dict]) -> _Colunas | None:
    pos = {w["text"]: w for w in ln}
    if not {"Seq", "Produto", "Unidade", "Quantidade"} <= pos.keys():
        return None
    clas = pos.get("Clas.ABC")
    unid = pos["Unidade"]
    qtd = next(w for w in ln if w["text"] == "Quantidade")  # a 1ª (a 2ª é da última compra)
    cons = pos.get("Cons.")
    return _Colunas(
        desc_ini=pos["Seq"]["x1"] + 30,
        clas=clas["x0"] if clas else unid["x0"] - 10,
        unid_ini=(clas["x1"] if clas else unid["x0"] - 15),
        qtd_ini=unid["x1"],
        qtd_fim=cons["x0"] if cons else qtd["x1"] + 20,
    )


def _primeiras(s: str, n: int = 4) -> list[str]:
    return _sem_acento(s).split()[:n]


def ler_solicitacoes(fonte: Union[bytes, bytearray, str]) -> list[dict]:
    """Lê o PDF e devolve as solicitações (dicts prontos pra JSON)."""
    arquivo = io.BytesIO(fonte) if isinstance(fonte, (bytes, bytearray)) else fonte
    pdf = abrir_pdf(arquivo)

    solicitacoes: dict[int, Solicitacao] = {}
    atual: Solicitacao | None = None
    item: Item | None = None
    cols: _Colunas | None = None
    viu_titulo = False

    with pdf:
        for page in pdf.pages:
            page = page.dedupe_chars()
            linhas = _linhas(page)
            centro = _limpar(_texto(linhas[0])) if linhas else ""
            centro = re.sub(r"\s*P[áa]gina:.*$", "", centro).strip()
            for ln in linhas:
                txt = _texto(ln)
                sem = _sem_acento(txt)
                if TITULO_RELATORIO in sem:
                    viu_titulo = True
                    continue
                m = re.match(r"solicitacao:\s*(\d+)", sem)
                if m:
                    num = int(m.group(1))
                    item = None
                    atual = solicitacoes.get(num)
                    if atual is None:
                        atual = solicitacoes[num] = Solicitacao(numero=num, centro_custos=centro or CENTRO_CUSTOS_PADRAO)
                    continue
                if atual is None:
                    continue
                m = re.match(r"solicitante:\s*(.+?)(\s+data solic\..*)?$", sem)
                if m and not atual.solicitante:
                    # pega do texto original (com acento), até "Data Solic."
                    original = re.split(r"\s+Data\s+Solic", txt, flags=re.I)[0]
                    atual.solicitante = _limpar(original.split(":", 1)[1])
                    continue
                if sem.startswith("setor:") and not atual.setor:
                    original = re.split(r"\s+Data\s+da\s+Impress", txt, flags=re.I)[0]
                    atual.setor = _limpar(re.sub(r"^\S+\s+\d+\s*", "", original))
                    continue
                c = _colunas(ln)
                if c:
                    cols = c
                    item = None
                    continue
                if cols is None:
                    continue
                if sem.startswith("rateio:"):
                    item = None
                    continue
                primeiro = ln[0]["text"]
                if (
                    len(ln) >= 3
                    and re.fullmatch(r"\d+", primeiro)
                    and ln[0]["x1"] < cols.desc_ini
                    and re.fullmatch(r"\d+", ln[1]["text"])
                ):
                    desc = [w["text"] for w in ln[2:] if w["x0"] < cols.clas]
                    unid = [w["text"] for w in ln if cols.unid_ini <= w["x0"] < cols.qtd_ini]
                    qtd_txt = [w["text"] for w in ln if cols.qtd_ini <= w["x0"] and w["x1"] <= cols.qtd_fim + 2]
                    qtd = _numero_br(qtd_txt[0]) if qtd_txt else None
                    if not desc or qtd is None:
                        item = None
                        continue
                    u = unid[0].upper() if unid else ""
                    item = Item(
                        seq=int(primeiro),
                        codigo=ln[1]["text"],
                        descricao=_limpar(" ".join(desc)),
                        quantidade=qtd,
                        unidade=UNIDADES.get(u, u),
                    )
                    # mesmo Seq repetido (texto sobreposto): fica o 1º
                    if not any(i.seq == item.seq for i in atual.itens):
                        atual.itens.append(item)
                    else:
                        item = None
                    continue
                if item is not None:
                    cont = [w["text"] for w in ln if cols.desc_ini - 5 <= w["x0"] < cols.clas]
                    if cont and len(cont) == len(ln):
                        trecho = _limpar(" ".join(cont))
                        if _primeiras(trecho) == _primeiras(item.descricao):
                            continue  # texto sobreposto repetido
                        item.descricao = _limpar(f"{item.descricao} {trecho}")
                    elif ln[0]["x0"] < cols.desc_ini - 5:
                        item = None

    if not viu_titulo:
        raise LayoutNaoSuportado(
            "Este PDF não é um \"Relatório de Solicitação de Compras\" do SoulMV. "
            "Relatórios de \"Solicitações Pendentes\" não são aceitos."
        )
    if not solicitacoes:
        raise LayoutNaoSuportado("Nenhuma solicitação encontrada no PDF.")

    resultado = []
    for s in sorted(solicitacoes.values(), key=lambda s: s.numero):
        s.itens.sort(key=lambda i: i.seq)
        resultado.append(s.para_dict())
    return resultado


if __name__ == "__main__":
    import argparse
    import json

    ap = argparse.ArgumentParser(description="Lê um PDF de Solicitação de Compras do SoulMV e imprime o JSON.")
    ap.add_argument("pdf")
    args = ap.parse_args()
    print(json.dumps({"solicitacoes": ler_solicitacoes(args.pdf)}, ensure_ascii=False, indent=2))
