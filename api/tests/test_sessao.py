"""As funções Python só atendem quem está logado (item 151)."""
import sys
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "_lib"))

from sessao import problema_de_sessao  # noqa: E402


class Auth(BaseHTTPRequestHandler):
    def do_GET(self):  # noqa: N802
        certo = self.path == "/auth/v1/user" and self.headers["apikey"] == "chave"
        token = self.headers["Authorization"]
        self.send_response({"Bearer bom": 200, "Bearer quebra": 500}.get(token, 401) if certo else 400)
        self.end_headers()

    def log_message(self, *_):
        pass


@pytest.fixture
def ambiente(monkeypatch):
    srv = HTTPServer(("127.0.0.1", 0), Auth)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    monkeypatch.setenv("VITE_SUPABASE_URL", f"http://127.0.0.1:{srv.server_address[1]}")
    monkeypatch.setenv("VITE_SUPABASE_ANON_KEY", "chave")
    yield srv
    srv.shutdown()
    srv.server_close()


@pytest.mark.parametrize("token,codigo", [
    ("Bearer bom", None), ("Bearer vencido", 401), (None, 401), ("", 401), ("bom", 401), ("Bearer bom\r\nX: 1", 401), ("Bearer quebra", 503),
])
def test_sessao(ambiente, token, codigo):
    r = problema_de_sessao(token)
    assert (r[0] if r else None) == codigo


def test_supabase_fora_do_ar(ambiente):
    ambiente.shutdown()
    ambiente.server_close()
    assert problema_de_sessao("Bearer bom")[0] == 503


def test_sem_configuracao_segue(monkeypatch):
    monkeypatch.delenv("VITE_SUPABASE_URL", raising=False)
    assert problema_de_sessao(None) is None
