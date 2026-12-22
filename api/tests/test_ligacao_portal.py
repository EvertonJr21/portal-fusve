"""Link do botão "Atualizar pelo MV" (ferramentas/atualizar-ocs/ligacao.py)."""
import sys
import types
from pathlib import Path

import pytest

sys.path.append(str(Path(__file__).resolve().parents[2] / "ferramentas" / "atualizar-ocs"))
import ligacao  # noqa: E402

BOM = "fusve-ocs:atualizar?hospital=HUV&comprador=31&inicio=2025-01-01&fim=2027-12-31"


def test_link_do_portal():
    assert ligacao.ler_link(BOM)[1] == {
        "hospital": "HUV", "comprador": "31", "periodo_inicio": "01/01/2025", "periodo_fim": "31/12/2027",
    }


@pytest.mark.parametrize("link", [
    "", "https://exemplo.com", BOM.replace("atualizar", "apagar"), BOM.replace("HUV", "XYZ"), BOM.replace("=31", "=31%0A"),
    BOM.replace("=31", "=31;calc"), BOM.replace("=31", "=٣١"), BOM + "&comprador=1", BOM.replace("2025-01-01", "2025-13-01"),
    BOM.replace("2025", "2029"), BOM.replace("&fim=2027-12-31", ""),
])
def test_link_ruim_e_recusado(link):
    with pytest.raises(ValueError, match="portal|período"):
        ligacao.ler_link(link)


def test_link_de_agendar_e_desligar():
    link = BOM.replace("atualizar", "agendar") + "&horarios=09%3A00%2C17%3A00"
    acao, escolhas = ligacao.ler_link(link)
    assert acao == "agendar" and escolhas["horarios"] == "09:00,17:00"
    assert ligacao.link_atualizar(link) == BOM
    assert ligacao.ler_link("fusve-ocs:desligar") == ("desligar", {})
    for ruim in ("", "&horarios=9h", "&horarios=25:00", "&horarios=09:00,", '&horarios=09:00"'):
        with pytest.raises(ValueError, match="portal"):
            ligacao.ler_link(BOM.replace("atualizar", "agendar") + ruim)


def test_registro_no_windows(monkeypatch):
    gravado = {}

    class Chave(str):
        def __enter__(self):
            return self

        def __exit__(self, *_):
            return False

    falso = types.SimpleNamespace(
        HKEY_CURRENT_USER="HKCU", REG_SZ=1, CreateKey=lambda _, caminho: Chave(caminho),
        SetValueEx=lambda chave, nome, _r, _t, valor: gravado.update({(str(chave), nome): valor}),
    )
    monkeypatch.setitem(sys.modules, "winreg", falso)
    ligacao.registrar()
    assert gravado[(r"Software\Classes\fusve-ocs", "URL Protocol")] == ""
    comando = gravado[(r"Software\Classes\fusve-ocs\shell\open\command", "")]
    assert comando.endswith('pelo_portal.py" "%1"') and comando.startswith('"')
