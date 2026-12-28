"""Tabela SUS (item 152): API de mentira, nenhuma requisição sai daqui."""
import importlib.util
import json
import sys
import threading
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

import pytest

API = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(API / "_lib"))

import unisus  # noqa: E402
from sessao import problema_de_admin  # noqa: E402

MES = {
    "data": [
        {"code": "0702010014", "value_anterior": 788.56, "value_novo": 800, "delta": 11.44, "delta_pct": 1.4},
        {"code": "0304020230", "value_anterior": 7500, "value_novo": 1251.64, "delta": 0, "delta_pct": 0},
    ],
    "incluidos": [{"code": "0702990010", "value": 12.5}, {"code": "0213010844", "value": 0}],
    "excluidos": [{"code": "0701010010", "value": 130}, {"code": "0304020494", "value": 1}],
}


class Servidor(BaseHTTPRequestHandler):
    """Faz o papel da API do SUS e do Supabase."""
    respostas: dict = {}
    pedidos: list = []

    def _tratar(self):
        tamanho = int(self.headers.get("Content-Length") or 0)
        self.rfile.read(tamanho)
        self.pedidos.append((self.path, self.headers.get("Authorization")))
        token = self.headers.get("Authorization")
        if self.path == "/auth/v1/user":
            status, corpo = (200 if token in ("Bearer admin", "Bearer comum") else 401), {}
        elif self.path == "/rest/v1/rpc/is_admin":
            status, corpo = 200, token == "Bearer admin"
        else:
            status, corpo = self.respostas.get(self.path, (404, {"error": {"code": "not_found"}}))
        dados = json.dumps(corpo).encode()
        self.send_response(status)
        self.send_header("X-RateLimit-Used", "41")
        self.send_header("X-RateLimit-Limit", "100")
        self.send_header("Content-Length", str(len(dados)))
        self.end_headers()
        self.wfile.write(dados)

    do_GET = do_POST = _tratar  # noqa: N815

    def log_message(self, *_):
        pass


def _subir(classe):
    srv = HTTPServer(("127.0.0.1", 0), classe)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f"http://127.0.0.1:{srv.server_address[1]}"


@pytest.fixture
def api(monkeypatch):
    Servidor.pedidos, Servidor.respostas = [], {
        "/v1/status": (200, {"data": [{"dataset": "cid10"}, {"dataset": "sigtap", "competence": "202612"}]}),
        "/v2/sigtap/alteracoes/202612": (200, MES),
        "/v1/procedures/0702990010": (200, {"data": {"name": "ITEM  NOVO DE TESTE ", "value_sh": 12.5, "value_sa": 0, "value_sp": 0}}),
        "/v1/procedures/0702010014": (200, {"data": {"name": "ITEM", "value_sh": 500, "value_sa": 200, "value_sp": 100}}),
    }
    srv, url = _subir(Servidor)
    monkeypatch.setattr(unisus, "ENDERECO", url)
    monkeypatch.setenv("UNISUS_API_KEY", "chave-de-teste")
    monkeypatch.setenv("VITE_SUPABASE_URL", url)
    monkeypatch.setenv("VITE_SUPABASE_ANON_KEY", "anon")
    yield Servidor
    srv.shutdown()
    srv.server_close()


def test_alteracoes_so_do_grupo_07(api):
    r = unisus.alteracoes("202612")
    assert r["alterados"] == [{"codigo": "0702010014", "anterior": 788.56, "sh": 600.0, "sa": 200.0}]
    assert r["novos"] == [{"codigo": "0702990010", "nome": "ITEM NOVO DE TESTE", "sh": 12.5, "sa": 0.0}]
    assert r["removidos"] == [{"codigo": "0701010010"}]
    assert r["uso"] == {"usadas": 41, "limite": 100}
    assert len(api.pedidos) == 3  # 1 do mês + 1 por item novo ou alterado


def test_status_nao_manda_a_chave(api):
    assert unisus.competencia_disponivel() == "202612"
    assert api.pedidos == [("/v1/status", None)]


@pytest.mark.parametrize("competencia", ["", "2026", "202613", "202612/../x", "abcdef"])
def test_competencia_invalida_nao_gasta(api, competencia):
    with pytest.raises(unisus.ErroApi) as e:
        unisus.alteracoes(competencia)
    assert e.value.status == 422 and not api.pedidos


@pytest.mark.parametrize("resposta,status,trecho", [
    ((401, {"error": {"code": "invalid_api_key"}}), 503, "recusou a chave"),
    ((429, {"error": {"code": "quota_exceeded"}}), 429, "acabaram"),
    ((429, {"error": {"code": "rate_limited"}}), 429, "Espere"),
    ((404, {"error": {"code": "not_found"}}), 404, "ainda não está"),
    ((500, "x"), 502, "erro 500"),
    ((200, []), 502, "formato"),
    ((200, {"data": []}), 502, "formato"),
    ((200, {**MES, "data": [{"code": "0702010014", "value_anterior": 1, "value_novo": None}]}), 502, "número"),
    ((200, {**MES, "data": [{"code": "0702010014", "value_anterior": 1, "value_novo": -1}]}), 502, "número"),
    ((200, {**MES, "incluidos": [{"code": f"0702{i:06d}", "value": 1} for i in range(40)]}), 422, "41 itens"),
])
def test_erros_da_api(api, resposta, status, trecho):
    api.respostas["/v2/sigtap/alteracoes/202612"] = resposta
    with pytest.raises(unisus.ErroApi) as e:
        unisus.alteracoes("202612")
    assert e.value.status == status and trecho in str(e.value)


@pytest.mark.parametrize("item,status,trecho", [
    ({"name": "ITEM", "value_sh": 500, "value_sa": 200, "value_sp": 0}, 409, "não separa"),
    ({"name": "ITEM", "value_sh": 800, "value_sa": 0}, 502, "número"),
    ({"value_sh": 800, "value_sa": 0, "value_sp": 0}, 502, "nome"),
])
def test_separacao_que_nao_fecha_com_o_total(api, item, status, trecho):
    api.respostas["/v1/procedures/0702010014"] = (200, {"data": item})
    with pytest.raises(unisus.ErroApi) as e:
        unisus.alteracoes("202612")
    assert e.value.status == status and trecho in str(e.value)


def test_sem_chave(api, monkeypatch):
    monkeypatch.delenv("UNISUS_API_KEY")
    with pytest.raises(unisus.ErroApi, match="ainda não foi cadastrada"):
        unisus.alteracoes("202612")
    assert not api.pedidos


@pytest.mark.parametrize("token,codigo", [("Bearer admin", None), ("Bearer comum", 403), ("Bearer outro", 401), (None, 401)])
def test_so_admin(api, token, codigo):
    r = problema_de_admin(token)
    assert (r[0] if r else None) == codigo


def test_admin_sem_configuracao_recusa(monkeypatch):
    monkeypatch.delenv("VITE_SUPABASE_URL", raising=False)
    assert problema_de_admin("Bearer admin")[0] == 503


@pytest.fixture
def funcao(api):
    spec = importlib.util.spec_from_file_location("tabela_sus_api", API / "tabela-sus.py")
    modulo = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(modulo)
    modulo.handler.log_message = lambda *_: None
    srv, url = _subir(modulo.handler)

    def pedir(caminho, token):
        req = urllib.request.Request(url + caminho, headers={"Authorization": token} if token else {})
        try:
            with urllib.request.urlopen(req, timeout=5) as r:
                return r.status, r.read().decode()
        except urllib.error.HTTPError as e:
            return e.code, e.read().decode()

    yield pedir
    srv.shutdown()
    srv.server_close()


def test_funcao_de_ponta_a_ponta(funcao, api):
    assert funcao("/api/tabela-sus", "Bearer admin") == (200, '{"disponivel": "202612"}')
    status, corpo = funcao("/api/tabela-sus?competencia=202612", "Bearer admin")
    assert status == 200 and json.loads(corpo)["competencia"] == "202612"
    assert "chave-de-teste" not in corpo


def test_quem_nao_e_admin_nao_gasta_a_cota(funcao, api):
    for token, codigo in (("Bearer comum", 403), (None, 401)):
        assert funcao("/api/tabela-sus?competencia=202612", token)[0] == codigo
    assert not [p for p, _ in api.pedidos if p.startswith("/v")]
