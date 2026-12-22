"""Liga o botão "Atualizar pelo MV" do portal a este programa.

O instalador registra o endereço "fusve-ocs:" no usuário do Windows (sem precisar de administrador).
Qualquer site pode tentar abrir um endereço desses, por isso o link só escolhe hospital, comprador e
período, em formato fixo. Os endereços do MV e do portal vêm sempre do config.ini.
"""
import re
import sys
from datetime import datetime
from pathlib import Path
from urllib.parse import parse_qs, urlencode, urlsplit

PROTOCOLO = "fusve-ocs"
PASTA = Path(__file__).resolve().parent


def ler_link(link: str) -> tuple[str, dict[str, str]]:
    """Devolve a ação e hospital, comprador, periodo_inicio e periodo_fim (DD/MM/AAAA).

    Em "agendar" vem também "horarios" ("09:00,17:00"). Erro: ValueError em português.
    """
    partes = urlsplit(link)
    acao = partes.path.strip("/")
    if partes.scheme != PROTOCOLO or acao not in ("atualizar", "agendar", "desligar"):
        raise ValueError("o link que abriu este programa não é o do portal")
    if acao == "desligar":
        return acao, {}
    campos = parse_qs(partes.query)

    def campo(nome: str, formato: str) -> str:
        valores = campos.get(nome, [])
        if len(valores) != 1 or not re.fullmatch(formato, valores[0], re.ASCII):
            raise ValueError(f'a configuração "{nome}" veio errada do portal')
        return valores[0]

    def data(nome: str) -> datetime:
        try:
            return datetime.strptime(campo(nome, r"\d{4}-\d{2}-\d{2}"), "%Y-%m-%d")
        except ValueError as erro:
            raise ValueError(f'a data "{nome}" veio errada do portal') from erro

    inicio, fim = data("inicio"), data("fim")
    if inicio > fim:
        raise ValueError("o início do período é depois do fim")
    escolhas = {
        "hospital": campo("hospital", "HUV|HMK"),
        "comprador": campo("comprador", r"\d{1,6}"),
        "periodo_inicio": f"{inicio:%d/%m/%Y}",
        "periodo_fim": f"{fim:%d/%m/%Y}",
    }
    if acao == "agendar":
        hora = r"([01]\d|2[0-3]):[0-5]\d"
        escolhas["horarios"] = campo("horarios", f"{hora}(,{hora}){{0,3}}")
    return acao, escolhas


def link_atualizar(link_agendar: str) -> str:
    """O mesmo link, com a ação que o agendamento executa e sem os horários."""
    partes = urlsplit(link_agendar)
    campos = {k: v[0] for k, v in parse_qs(partes.query).items() if k in ("hospital", "comprador", "inicio", "fim")}
    return f"{PROTOCOLO}:atualizar?{urlencode(campos)}"


def registrar() -> None:
    import winreg  # só existe no Windows

    comando = f'"{sys.executable}" "{PASTA / "pelo_portal.py"}" "%1"'
    base = rf"Software\Classes\{PROTOCOLO}"
    with winreg.CreateKey(winreg.HKEY_CURRENT_USER, base) as chave:
        winreg.SetValueEx(chave, "", 0, winreg.REG_SZ, "URL:Atualizar OCs - Portal FUSVE")
        winreg.SetValueEx(chave, "URL Protocol", 0, winreg.REG_SZ, "")
    with winreg.CreateKey(winreg.HKEY_CURRENT_USER, base + r"\shell\open\command") as chave:
        winreg.SetValueEx(chave, "", 0, winreg.REG_SZ, comando)


if __name__ == "__main__":
    try:
        registrar()
    except (ImportError, OSError) as erro:
        print(f"O botao do portal nao foi ligado a este programa: {erro}")
        sys.exit(1)
    print("Botao do portal ligado a este programa.")
