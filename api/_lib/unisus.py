"""Leitura da API UniSUS Dados (SIGTAP) para a Tabela SUS do módulo OPME (item 152).

A chave fica só na variável UNISUS_API_KEY da Vercel. O plano grátis tem 100
requisições por mês: `status` não gasta; `alteracoes` gasta 1, mais 1 por item de
OPME novo ou alterado (só a consulta do item traz o nome e separa o valor de
internação do ambulatorial; a lista do mês traz a soma — item 155).
"""
import json
import math
import os
import re
import urllib.error
import urllib.request

ENDERECO = "https://dados.unisus.com.br"
ESPERA_S = 10
GRUPO_OPME = "07"
MAX_ITENS = 40
COMPETENCIA = re.compile(r"^20\d{2}(0[1-9]|1[0-2])$")
CODIGO_OPME = re.compile(r"^07\d{8}$")


class ErroApi(Exception):
    def __init__(self, status: int, mensagem: str):
        super().__init__(mensagem)
        self.status = status


def _pedir(caminho: str, com_chave: bool = True) -> "tuple[dict, dict]":
    cabecalhos = {"User-Agent": "tabela-sus/1.0", "Accept": "application/json"}
    if com_chave:
        chave = os.environ.get("UNISUS_API_KEY", "").strip()
        if not chave:
            raise ErroApi(503, "A chave da API da tabela SUS ainda não foi cadastrada na Vercel (UNISUS_API_KEY).")
        if not chave.isascii() or not chave.isprintable():
            raise ErroApi(503, "A chave cadastrada na Vercel (UNISUS_API_KEY) tem caracteres inválidos.")
        cabecalhos["Authorization"] = f"Bearer {chave}"
    pedido = urllib.request.Request(ENDERECO + caminho, headers=cabecalhos)  # noqa: S310 (endereço fixo)
    try:
        with urllib.request.urlopen(pedido, timeout=ESPERA_S) as r:  # noqa: S310
            corpo = json.loads(r.read())
            uso = {"usadas": _inteiro(r.headers.get("X-RateLimit-Used")), "limite": _inteiro(r.headers.get("X-RateLimit-Limit"))}
    except urllib.error.HTTPError as e:
        raise _traduzir(e) from None
    except (OSError, ValueError):
        raise ErroApi(502, "A API da tabela SUS não respondeu. Tente de novo mais tarde.") from None
    if not isinstance(corpo, dict):
        raise ErroApi(502, "A API da tabela SUS respondeu num formato diferente do esperado.")
    return corpo, uso


def _traduzir(e: urllib.error.HTTPError) -> ErroApi:
    try:
        codigo = json.loads(e.read())["error"]["code"]
    except (OSError, ValueError, KeyError, TypeError):
        codigo = ""
    if e.code == 401:
        return ErroApi(503, "A API da tabela SUS recusou a chave cadastrada na Vercel. Confira se ela não foi trocada.")
    if e.code == 404:
        return ErroApi(404, "Essa competência ainda não está na API.")
    if codigo == "quota_exceeded":
        return ErroApi(429, "As consultas gratuitas deste mês acabaram. Tente no mês que vem.")
    if e.code == 429:
        return ErroApi(429, "Muitas consultas seguidas. Espere um minuto e tente de novo.")
    return ErroApi(502, f"A API da tabela SUS respondeu com erro {e.code}. Tente de novo mais tarde.")


def _inteiro(v: "str | None") -> "int | None":
    return int(v) if v and v.isdigit() else None


def _valor(v: object) -> float:
    if isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(v) or v < 0:
        raise ErroApi(502, "A API mandou um valor que não é um número válido. Nada foi alterado.")
    return round(float(v), 2)


def _lista_opme(corpo: dict, campo: str) -> "list[dict]":
    lista = corpo.get(campo)
    # Campo ausente não é o mesmo que lista vazia: seguir perderia mudanças em silêncio.
    if not isinstance(lista, list) or not all(isinstance(x, dict) and isinstance(x.get("code"), str) for x in lista):
        raise ErroApi(502, "A API da tabela SUS respondeu num formato diferente do esperado.")
    return [x for x in lista if CODIGO_OPME.match(x["code"])]


def competencia_disponivel() -> str:
    """Competência mais recente publicada na API. Sem chave e sem gastar requisição."""
    corpo, _ = _pedir("/v1/status", com_chave=False)
    for d in corpo.get("data") or []:
        if isinstance(d, dict) and d.get("dataset") == "sigtap" and COMPETENCIA.match(str(d.get("competence"))):
            return d["competence"]
    raise ErroApi(502, "A API não informou de que mês é a tabela.")


def alteracoes(competencia: str) -> dict:
    """O que mudou nos itens de OPME em relação ao mês anterior."""
    if not COMPETENCIA.match(competencia):
        raise ErroApi(422, "Competência inválida.")
    corpo, uso = _pedir(f"/v2/sigtap/alteracoes/{competencia}")
    mudaram = [(x["code"], _valor(x.get("value_anterior")), _valor(x.get("value_novo"))) for x in _lista_opme(corpo, "data")]
    removidos = [{"codigo": x["code"]} for x in _lista_opme(corpo, "excluidos")]
    entraram = [(x["code"], _valor(x.get("value"))) for x in _lista_opme(corpo, "incluidos")]
    if len(mudaram) + len(entraram) > MAX_ITENS:
        raise ErroApi(422, f"São {len(mudaram) + len(entraram)} itens novos ou alterados neste mês, mais do que o plano grátis permite buscar de uma vez.")
    alterados, novos = [], []
    for codigo, anterior, valor in mudaram:
        item, uso = _item(codigo, valor, uso)
        alterados.append({"codigo": codigo, "anterior": anterior, "sh": item["sh"], "sa": item["sa"]})
    for codigo, valor in entraram:
        item, uso = _item(codigo, valor, uso)
        novos.append({"codigo": codigo, **item})
    return {"competencia": competencia, "alterados": alterados, "novos": novos, "removidos": removidos, "uso": uso}


def _item(codigo: str, valor: float, uso: dict) -> "tuple[dict, dict]":
    """Nome e valores separados. `valor` é a soma na competência pedida, para conferir."""
    corpo, uso_item = _pedir(f"/v1/procedures/{codigo}")
    dados = corpo.get("data")
    nome = dados.get("name") if isinstance(dados, dict) else None
    if not isinstance(nome, str) or not nome.strip():
        raise ErroApi(502, f"A API não informou o nome do item {codigo}.")
    # O total da internação no SIGTAP é serviço hospitalar + profissional.
    sh = round(_valor(dados.get("value_sh")) + _valor(dados.get("value_sp")), 2)
    sa = _valor(dados.get("value_sa"))
    if abs(sh + sa - valor) > 0.004:
        # A consulta do item só mostra o mês vigente: num mês mais antigo, a separação pode ser outra.
        raise ErroApi(409, f"A API não separa mais o valor do item {codigo} neste mês. Nada foi alterado.")
    return {"nome": " ".join(nome.split()), "sh": sh, "sa": sa}, uso_item if uso_item["usadas"] is not None else uso
