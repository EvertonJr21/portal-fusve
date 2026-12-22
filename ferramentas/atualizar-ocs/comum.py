"""Peças usadas pelo gravador e pelo script de atualizar OCs."""
import configparser
import json
import os
import sys
import threading
import time
import unicodedata
from pathlib import Path

from playwright.sync_api import BrowserContext, Error, Frame, Page, Playwright

PASTA = Path(__file__).resolve().parent
INSTITUICAO_MV = {"HUV": "FUSVE - HUV", "HMK": "Hospital Mario Kroeff"}


class Parar(Exception):
    """Problema já explicado em português: o script mostra a mensagem e para."""


def simples(texto: str) -> str:
    """Sem acento, em maiúsculas e sem espaço repetido, para comparar."""
    sem_acento = unicodedata.normalize("NFD", texto or "")
    return " ".join("".join(c for c in sem_acento if unicodedata.category(c) != "Mn").upper().split())


def texto_do_quadro(quadro: Frame) -> str:
    try:
        return quadro.evaluate("() => document.body?.innerText ?? ''")
    except Error:
        return ""


def esperar_ate(pagina: Page, condicao, segundos: float) -> bool:
    limite = time.time() + segundos
    while time.time() < limite:
        try:
            if condicao():
                return True
        except Error as erro:
            if pagina.is_closed():
                raise Parar("a janela do navegador foi fechada antes do relatório ficar pronto.") from erro
        pagina.wait_for_timeout(250)
    return False


def ler_config() -> configparser.ConfigParser:
    config = configparser.ConfigParser()
    if not config.read(PASTA / "config.ini", encoding="utf-8-sig"):
        raise Parar("Não achei o arquivo config.ini na pasta do script.")
    return config


def pasta_dados() -> Path:
    base = os.environ.get("LOCALAPPDATA")
    pasta = (Path(base) if base else Path.home()) / "FUSVE-AtualizarOCs"
    pasta.mkdir(parents=True, exist_ok=True)
    return pasta


def pasta_perfil() -> Path:
    """Perfil próprio do navegador: guarda os logins, separado do Chrome do dia a dia."""
    if os.environ.get("ATUALIZAR_OCS_PERFIL"):
        return Path(os.environ["ATUALIZAR_OCS_PERFIL"])
    return pasta_dados() / "perfil"


_avisos: list[threading.Thread] = []


def avisar(texto: str) -> None:
    """Janela de aviso do Windows, por cima das outras, sem travar o programa."""
    if sys.platform != "win32":
        print(f"\nAVISO: {texto}")
        return
    import ctypes

    icone_atencao, na_frente = 0x30, 0x50000
    aviso = threading.Thread(
        target=ctypes.windll.user32.MessageBoxW, args=(None, texto, "Atualizar OCs", icone_atencao | na_frente), daemon=True
    )
    aviso.start()
    _avisos.append(aviso)


def esperar_avisos(horas: float = 6) -> None:
    """Mantém o aviso na tela até a pessoa ver, sem segurar a próxima execução para sempre."""
    for aviso in _avisos:
        aviso.join(horas * 3600)


PASTA_NAVEGADOR = {"chrome": ("Google", "Chrome"), "msedge": ("Microsoft", "Edge")}
CHAVE_FLAGS = "enabled_labs_experiments"


def _ler_json(arquivo: Path) -> dict:
    try:
        dados = json.loads(arquivo.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    return dados if isinstance(dados, dict) else {}


def copiar_flags(canal: str, perfil: Path) -> int:
    """Traz os ajustes de chrome://flags do navegador do dia a dia para a janela do script.

    Lê só esses ajustes (nada de senha, histórico ou login) e não altera o navegador de origem.
    Devolve quantos ajustes ficaram ligados.
    """
    base = os.environ.get("LOCALAPPDATA")
    origem = Path(base).joinpath(*PASTA_NAVEGADOR[canal], "User Data", "Local State") if base else None
    ajustes = {k: v for k, v in _ler_json(origem).get("browser", {}).items() if k.startswith(CHAVE_FLAGS)} if origem else {}

    destino = perfil / "Local State"
    estado = _ler_json(destino)
    if destino.exists() and not estado:
        return 0  # arquivo ilegível: não sobrescreve
    navegador = estado.setdefault("browser", {})
    for chave, valor in ajustes.items():
        atual = navegador.get(chave)
        if isinstance(valor, list):
            # Mantém o que já foi ligado à mão na janela do script; em conflito vale o Chrome do dia a dia.
            nomes = {f.split("@")[0] for f in valor}
            navegador[chave] = [f for f in atual or [] if f.split("@")[0] not in nomes] + valor
        elif isinstance(valor, dict):
            navegador[chave] = {**(atual or {}), **valor}
    if ajustes:
        destino.write_text(json.dumps(estado), encoding="utf-8")
    return len(navegador.get(CHAVE_FLAGS, []))


def abrir_navegador(p: Playwright) -> BrowserContext:
    perfil = pasta_perfil()
    perfil.mkdir(parents=True, exist_ok=True)
    opcoes = {"headless": False, "no_viewport": True, "accept_downloads": True, "args": ["--start-maximized"]}
    if os.environ.get("ATUALIZAR_OCS_CHROMIUM"):  # só para os testes
        print(f"Ajustes de chrome://flags: {copiar_flags('chrome', perfil)}")
        return p.chromium.launch_persistent_context(
            str(perfil), headless=True, accept_downloads=True, executable_path=os.environ["ATUALIZAR_OCS_CHROMIUM"],
            viewport={"width": 1366, "height": 850},
        )
    ultimo = ""
    for canal in ("chrome", "msedge"):
        try:
            total = copiar_flags(canal, perfil)
            contexto = p.chromium.launch_persistent_context(str(perfil), channel=canal, **opcoes)
            print(f"Ajustes de chrome://flags nesta janela: {total}" + ("" if total else " (não achei nenhum no seu navegador)"))
            return contexto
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
