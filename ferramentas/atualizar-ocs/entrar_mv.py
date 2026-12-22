"""Entra no MV com o login que a pessoa autorizou guardar. Uma tentativa só, para não bloquear o usuário."""
import re
import time
from datetime import datetime
from urllib.parse import urlsplit

from playwright.sync_api import BrowserContext, Error, Frame, Locator

from comum import PASTA, pede_senha
from instituicao import SemHospital, clicar_botao, escolher, escolher_e_confirmar

BOTAO = re.compile(r"^\s*(entrar|acessar|login|logar|conectar|ok|confirmar|iniciar sess[aã]o)\s*$", re.IGNORECASE)
CAMPOS = (
    "input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=submit]):not([type=button]):not([type=image]):visible"
)


class NaoEntrou(Exception):
    """Não consegui usar a tela de login (a senha não chegou a ser recusada)."""


class Recusado(Exception):
    """O MV não aceitou o usuário ou a senha."""


def _endereco_certo(quadro: Frame, url_mv: str) -> bool:
    """A senha só é digitada no próprio MV: mesmo protocolo e mesmo domínio do config.ini."""
    certo, atual = urlsplit(url_mv), urlsplit(quadro.url)
    dominio = "." + ".".join((certo.hostname or "").split(".")[1:])
    mesmo = atual.hostname == certo.hostname or (dominio.count(".") >= 3 and (atual.hostname or "").endswith(dominio))
    return atual.scheme == certo.scheme and mesmo


def _quadro_login(contexto: BrowserContext) -> Frame | None:
    return next((f for p in contexto.pages for f in p.frames if pede_senha(f)), None)


def _campos(quadro: Frame) -> tuple[Locator, Locator]:
    campos = quadro.locator(CAMPOS)
    tipos = campos.evaluate_all("els => els.map(e => e.type)")
    if tipos.count("password") != 1 or tipos.index("password") == 0:
        raise NaoEntrou("a tela de login do MV é diferente do que eu esperava")
    i = tipos.index("password")
    return campos.nth(i - 1), campos.nth(i)


def _escrever(campo: Locator, texto: str) -> None:
    """Escreve e confere, porque o MV às vezes mexe no campo logo depois do clique."""
    for escrever in (campo.fill, lambda t: campo.press_sequentially(t, delay=120)):
        campo.click(timeout=10_000)
        campo.page.wait_for_timeout(400)
        campo.fill("")
        escrever(texto)
        campo.press("Tab")
        campo.page.wait_for_timeout(600)
        if re.sub(r"\W", "", campo.input_value()) == re.sub(r"\W", "", texto):  # o campo pode pôr pontos no CPF
            return
    raise NaoEntrou("o MV não aceitou a digitação na tela de login")


def entrar(contexto: BrowserContext, url_mv: str, instituicao: str, login: tuple[str, str], entrou) -> None:
    """`entrou` diz se o menu do MV já apareceu. Erros: NaoEntrou ou Recusado."""
    quadro = _quadro_login(contexto)
    if not quadro:
        raise NaoEntrou("não achei a tela de login do MV")
    if not _endereco_certo(quadro, url_mv):
        raise NaoEntrou("a tela que pede senha não é do endereço do MV, então não digitei nada")
    pagina = quadro.page
    try:
        usuario, senha = _campos(quadro)
        _escrever(usuario, login[0])
        _escrever(senha, login[1])
        pagina.wait_for_timeout(1500)  # a lista de empresas pode chegar depois do usuário
        escolher(quadro, instituicao)
        if not clicar_botao(quadro, BOTAO):
            senha.press("Enter")
    except Error:
        # O texto do erro do navegador pode trazer o que foi digitado: não repassa.
        raise NaoEntrou("a tela de login do MV não respondeu") from None

    esperar_menu(contexto, instituicao, entrou)


def esperar_menu(contexto: BrowserContext, instituicao: str, entrou) -> None:
    """Depois da senha: escolhe o hospital, se o MV perguntar, e espera o menu."""
    pagina = contexto.pages[0]
    limite, escolhas = time.time() + 90, 0
    while time.time() < limite:
        if entrou():
            return
        pagina.wait_for_timeout(1000)
        # Alguns MVs perguntam o hospital numa tela depois da senha.
        try:
            escolheu = escolhas < 3 and not _quadro_login(contexto) and not entrou() and escolher_e_confirmar(contexto, instituicao)
        except SemHospital as erro:
            raise NaoEntrou(str(erro)) from erro
        if escolheu:
            escolhas += 1
            pagina.wait_for_timeout(3000)
    if _quadro_login(contexto):
        raise Recusado("o MV não aceitou o usuário ou a senha")
    raise NaoEntrou("entrei no login, mas o menu do MV não apareceu")


def anotar_tela(contexto: BrowserContext) -> str:
    """Guarda como a tela é (nomes dos campos e botões, nunca o que foi digitado), para ajustar o programa."""
    linhas = []
    for pagina in contexto.pages:
        for quadro in pagina.frames:
            partes = urlsplit(quadro.url)
            linhas.append(f"QUADRO {partes.scheme}://{partes.netloc}{partes.path}")
            try:
                linhas += quadro.evaluate(
                    """() => [...document.querySelectorAll('input,select,button,label,a,li,[role=combobox],[role=option],[role=alert],.ant-select-selection-item')]
                      .filter(e => e.offsetParent)
                      .map(e => [e.tagName, e.type, e.id, e.name, e.className, e.placeholder, e.getAttribute('aria-label'),
                        ['INPUT','SELECT'].includes(e.tagName) ? '' : (e.innerText || '').trim().slice(0, 60)].join(' | '))"""
                )
            except Error:
                linhas.append("(não consegui ler)")
    destino = PASTA / f"login-mv_{datetime.now():%Y-%m-%d_%H%M%S}.txt"
    destino.write_text("\n".join(linhas), encoding="utf-8")
    return destino.name
