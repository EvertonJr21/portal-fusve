"""GET /api/tabela-sus -> {"disponivel": "AAAAMM"} (não gasta requisição da API)
GET /api/tabela-sus?competencia=AAAAMM -> o que mudou nos itens de OPME naquele mês.

Só admin: a cota mensal da API é da conta do hospital. Só lê e devolve; quem
grava é a tela, depois que a pessoa confere a prévia (item 152).
"""
import json
import os
import sys
from http.server import BaseHTTPRequestHandler
from urllib.parse import parse_qs, urlsplit

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "_lib"))

from sessao import problema_de_admin  # noqa: E402
from unisus import ErroApi, alteracoes, competencia_disponivel  # noqa: E402


class handler(BaseHTTPRequestHandler):
    def _responder(self, status: int, corpo: dict) -> None:
        dados = json.dumps(corpo, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(dados)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(dados)

    def do_GET(self):  # noqa: N802
        problema = problema_de_admin(self.headers.get("Authorization"))
        if problema:
            return self._responder(problema[0], {"erro": problema[1]})
        competencia = parse_qs(urlsplit(self.path).query).get("competencia", [""])[0]
        try:
            corpo = alteracoes(competencia) if competencia else {"disponivel": competencia_disponivel()}
        except ErroApi as e:
            return self._responder(e.status, {"erro": str(e)})
        except Exception:  # noqa: BLE001
            return self._responder(500, {"erro": "Erro inesperado ao consultar a tabela SUS."})
        return self._responder(200, corpo)

    def do_POST(self):  # noqa: N802
        self._responder(405, {"erro": "Use GET."})
