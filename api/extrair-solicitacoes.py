"""POST /api/extrair-solicitacoes — 1 PDF (corpo da requisição, application/pdf)
-> JSON {"solicitacoes": [...]} (item 120, módulo Cotações). Aceita também
o "Relatório geral de PDC" do Bionexo (item 122), que traz as respostas dos
fornecedores em "bionexo".

Só lê e devolve; não grava nada (nem em /tmp). Erros em português:
413 arquivo grande demais, 422 PDF que não é o relatório esperado.
"""
import json
import os
import sys
from http.server import BaseHTTPRequestHandler

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "_lib"))

from bionexo_pdf import e_relatorio_bionexo, ler_bionexo  # noqa: E402
from sessao import problema_de_sessao  # noqa: E402
from solicitacao_pdf import LayoutNaoSuportado, ler_solicitacoes  # noqa: E402

LIMITE_BYTES = int(4.4 * 1024 * 1024)  # a Vercel recusa corpos acima de 4,5 MB


class handler(BaseHTTPRequestHandler):
    def _responder(self, status: int, corpo: dict) -> None:
        dados = json.dumps(corpo, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(dados)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(dados)

    def do_POST(self):  # noqa: N802
        problema = problema_de_sessao(self.headers.get("Authorization"))
        if problema:
            return self._responder(problema[0], {"erro": problema[1]})
        try:
            tamanho = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            tamanho = 0
        if tamanho <= 0:
            return self._responder(400, {"erro": "Nenhum arquivo enviado."})
        if tamanho > LIMITE_BYTES:
            return self._responder(413, {"erro": "PDF grande demais (limite de 4 MB). Envie uma solicitação por arquivo."})
        corpo = self.rfile.read(tamanho)
        if not corpo.startswith(b"%PDF"):
            return self._responder(422, {"erro": "O arquivo enviado não é um PDF."})
        try:
            if e_relatorio_bionexo(corpo):  # item 122: respostas de cotação do Bionexo
                solicitacoes = [ler_bionexo(corpo)]
            else:
                solicitacoes = ler_solicitacoes(corpo)
        except LayoutNaoSuportado as e:
            return self._responder(422, {"erro": str(e)})
        except Exception:  # noqa: BLE001
            return self._responder(500, {"erro": "Erro inesperado ao ler o PDF."})
        return self._responder(200, {"solicitacoes": solicitacoes})

    def do_GET(self):  # noqa: N802
        self._responder(405, {"erro": "Use POST com o PDF no corpo da requisição."})
