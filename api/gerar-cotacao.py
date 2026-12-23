"""POST /api/gerar-cotacao — JSON de 1 solicitação revisada -> Cotacao_NNNNN.xlsx
(item 120, módulo Cotações). Gera em memória; não grava arquivo nenhum.

Corpo: {"numero": 27303, "solicitante": "...", "centro_custos": "...",
        "itens": [{"seq": 1, "descricao": "...", "quantidade": 1, "unidade": "UND"}]}
(aceita também {"solicitacoes": [ {...} ]} com uma só solicitação).
"""
import json
import os
import sys
from http.server import BaseHTTPRequestHandler

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "_lib"))

from cotacao_xlsx import CotacaoInvalida, gerar_cotacao  # noqa: E402
from sessao import problema_de_sessao  # noqa: E402

LIMITE_BYTES = 1024 * 1024
XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


class handler(BaseHTTPRequestHandler):
    def _erro(self, status: int, mensagem: str) -> None:
        dados = json.dumps({"erro": mensagem}, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(dados)))
        self.end_headers()
        self.wfile.write(dados)

    def do_POST(self):  # noqa: N802
        problema = problema_de_sessao(self.headers.get("Authorization"))
        if problema:
            return self._erro(problema[0], problema[1])
        try:
            tamanho = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            tamanho = 0
        if tamanho <= 0:
            return self._erro(400, "Nenhum dado enviado.")
        if tamanho > LIMITE_BYTES:
            return self._erro(413, "Dados grandes demais.")
        try:
            corpo = json.loads(self.rfile.read(tamanho).decode("utf-8"))
        except (ValueError, UnicodeDecodeError):
            return self._erro(400, "JSON inválido.")
        if isinstance(corpo, dict) and "solicitacoes" in corpo:
            lista = corpo["solicitacoes"]
            if not isinstance(lista, list) or len(lista) != 1:
                return self._erro(422, "Envie uma solicitação por vez.")
            corpo = lista[0]
        if not isinstance(corpo, dict):
            return self._erro(400, "Formato inválido.")
        try:
            dados = gerar_cotacao(corpo)
        except CotacaoInvalida as e:
            return self._erro(422, str(e))
        except Exception:  # noqa: BLE001
            return self._erro(500, "Erro inesperado ao gerar a planilha.")
        nome = f"Cotacao_{int(float(str(corpo['numero']).replace(',', '.')))}.xlsx"
        self.send_response(200)
        self.send_header("Content-Type", XLSX)
        self.send_header("Content-Disposition", f'attachment; filename="{nome}"')
        self.send_header("Content-Length", str(len(dados)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(dados)

    def do_GET(self):  # noqa: N802
        self._erro(405, "Use POST com a solicitação em JSON.")
