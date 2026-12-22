"""Entra no MV com o login que a pessoa autorizou guardar. Uma tentativa só, para não bloquear o usuário."""
import re
import time
from datetime import datetime
from urllib.parse import urlsplit

from playwright.sync_api import BrowserContext, Error, Frame, Locator

from comum import PASTA, pede_senha

BOTAO = re.compile(r"^\s*(entrar|acessar|login|logar|conectar|ok|confirmar)\s*$", re.IGNORECASE)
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


def _escolher_empresa(quadro: Frame, instituicao: str) -> None:
    """Se o login pedir a empresa numa lista, escolhe o hospital certo."""
    for lista in quadro.locator("select:visible").all():
        nomes = lista.locator("option").all_inner_texts()
        certo = [n for n in nomes if instituicao.upper() in " ".join(n.upper().split())]
        if len(certo) == 1:
            lista.select_option(label=certo[0].strip())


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
        usuario.fill(login[0], timeout=10_000)
        usuario.press("Tab")
        pagina.wait_for_timeout(1000)
        senha.fill(login[1], timeout=10_000)
        pagina.wait_for_timeout(1500)  # a lista de empresas pode chegar depois do usuário
        _escolher_empresa(quadro, instituicao)
        botao = quadro.locator("button:visible, input[type=submit]:visible, input[type=button]:visible, a[role=button]:visible")
        rotulos = botao.evaluate_all("els => els.map(e => e.innerText || e.value || e.title || '')")
        certos = [i for i, r in enumerate(rotulos) if BOTAO.match(r)]
        if certos:
            botao.nth(certos[0]).click(timeout=10_000)
        else:
            senha.press("Enter")
    except Error:
        # O texto do erro do navegador pode trazer o que foi digitado: não repassa.
        raise NaoEntrou("a tela de login do MV não respondeu") from None

    limite = time.time() + 60
    while time.time() < limite:
        if entrou():
            return
        pagina.wait_for_timeout(500)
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
                    """() => [...document.querySelectorAll('input,select,button,label,a[role=button],[role=combobox],[role=alert]')]
                      .filter(e => e.offsetParent)
                      .map(e => [e.tagName, e.type, e.id, e.name, e.className, e.placeholder, e.getAttribute('aria-label'),
                        ['INPUT','SELECT'].includes(e.tagName) ? '' : (e.innerText || '').trim().slice(0, 60)].join(' | '))"""
                )
            except Error:
                linhas.append("(não consegui ler)")
    destino = PASTA / f"login-mv_{datetime.now():%Y-%m-%d_%H%M%S}.txt"
    destino.write_text("\n".join(linhas), encoding="utf-8")
    return destino.name
