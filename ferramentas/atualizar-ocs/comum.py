"""Peças usadas pelo gravador e pelo script de atualizar OCs."""
import configparser
import os
import sys
from pathlib import Path

from playwright.sync_api import BrowserContext, Error, Frame, Page, Playwright

PASTA = Path(__file__).resolve().parent
INSTITUICAO_MV = {"HUV": "FUSVE - HUV", "HMK": "Hospital Mario Kroeff"}


class Parar(Exception):
    """Problema já explicado em português: o script mostra a mensagem e para."""


def ler_config() -> configparser.ConfigParser:
    config = configparser.ConfigParser()
    if not config.read(PASTA / "config.ini", encoding="utf-8-sig"):
        raise Parar("Não achei o arquivo config.ini na pasta do script.")
    return config


def pasta_perfil() -> Path:
    """Perfil próprio do navegador: guarda os logins, separado do Chrome do dia a dia."""
    if os.environ.get("ATUALIZAR_OCS_PERFIL"):
        return Path(os.environ["ATUALIZAR_OCS_PERFIL"])
    base = os.environ.get("LOCALAPPDATA")
    return (Path(base) if base else Path.home()) / "FUSVE-AtualizarOCs" / "perfil"


def abrir_navegador(p: Playwright) -> BrowserContext:
    perfil = pasta_perfil()
    perfil.mkdir(parents=True, exist_ok=True)
    opcoes = {"headless": False, "no_viewport": True, "accept_downloads": True, "args": ["--start-maximized"]}
    if os.environ.get("ATUALIZAR_OCS_CHROMIUM"):  # só para os testes
        return p.chromium.launch_persistent_context(
            str(perfil), headless=True, accept_downloads=True, executable_path=os.environ["ATUALIZAR_OCS_CHROMIUM"],
            viewport={"width": 1366, "height": 850},
        )
    ultimo = ""
    for canal in ("chrome", "msedge"):
        try:
            return p.chromium.launch_persistent_context(str(perfil), channel=canal, **opcoes)
        except Error as erro:
            ultimo = str(erro).splitlines()[0]
    raise Parar(
        "Não consegui abrir o Chrome nem o Edge. Se já houver uma janela aberta por este script, feche e tente de novo.\n"
        f"Detalhe: {ultimo}"
    )


def pagina_inicial(contexto: BrowserContext) -> Page:
    return contexto.pages[0] if contexto.pages else contexto.new_page()


def abrir_endereco(pagina: Page, url: str) -> None:
    try:
        pagina.goto(url, wait_until="domcontentloaded", timeout=60_000)
    except Error as erro:
        raise Parar(f"Não consegui abrir {url}. Confira a internet.\nDetalhe: {str(erro).splitlines()[0]}") from erro


def pede_senha(frame: Frame) -> bool:
    try:
        return frame.locator("input[type=password]:visible").count() > 0
    except Error:
        return False


def tela_de_login(contexto: BrowserContext) -> bool:
    return any(pede_senha(f) for p in contexto.pages for f in p.frames)


def executar(principal) -> None:
    """Roda o script mostrando erro em português em vez do texto técnico do Python."""
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace", line_buffering=True)
    try:
        principal()
    except Parar as aviso:
        print(f"\nPAROU: {aviso}")
        sys.exit(1)
    except KeyboardInterrupt:
        print("\nInterrompido.")
        sys.exit(1)
    except Error as erro:
        texto = str(erro).splitlines()[0]
        if "closed" in texto:
            print("\nPAROU: a janela do navegador foi fechada antes do fim.")
        else:
            print(f"\nPAROU: o navegador deu um erro. Mande esta linha para o Claude:\n{texto}")
        sys.exit(1)
