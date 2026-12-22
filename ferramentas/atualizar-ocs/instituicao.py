"""Deixa o MV no hospital configurado, onde quer que ele ofereça a escolha: no login, numa tela depois
dele ou no menu do topo. Quem chama sempre confere o topo do MV depois: aqui nada é dado como certo.
"""
import re

from playwright.sync_api import BrowserContext, Error, Frame, Locator, Page

from comum import INSTITUICAO_MV, esperar_ate, simples, texto_do_quadro

CAMPO_EMPRESA = re.compile(r"empresa|institui|hospital|unidade|estabelecimento", re.IGNORECASE)
TROCAR = re.compile(
    r"(trocar|mudar|alterar|selecionar|escolher|change|switch|select).{0,20}(empresa|institui|hospital|unidade|estabelecimento|company)"
    r"|^\s*(multi.?)?(empresas?|institui(ção|ções|cao|coes)|company)\s*$",
    re.IGNORECASE,
)
CONFIRMAR = re.compile(r"^\s*(ok|sim|confirmar|selecionar|continuar|prosseguir|entrar|acessar|aplicar|salvar|iniciar sess[aã]o)\s*$", re.IGNORECASE)
CLICAVEL = "a, button, li, tr, label, [role=option], [role=menuitem], [role=button], [role=radio], [role=row], [role=treeitem]"
BOTOES = "button:visible, input[type=submit]:visible, input[type=button]:visible, a[role=button]:visible"
ENGRENAGEM = "#dropdown-menu-3"
# A tela "Selecione a instituição", que o MV abre depois da senha, usa a lista do Ant Design.
LISTA_MV = ".ant-select:visible"
OPCOES_MV = ".ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option:visible"
APELIDOS = {"FUSVE - HUV": ("UNIVERSITARIO DE VASSOURAS", "HUV"), "HOSPITAL MARIO KROEFF": ("KROEFF",)}


class SemHospital(Exception):
    """O MV mostrou a lista de instituições, mas o hospital configurado não está nela."""


# Marca o menor elemento clicável que mostra o nome pedido. O topo ("HOSPITAL | PESSOA") não conta.
MARCAR = """([nome, clicavel]) => {
  const limpo = t => (t || '').normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toUpperCase().replace(/\\s+/g, ' ').trim()
  document.querySelectorAll('[data-fusve]').forEach(e => e.removeAttribute('data-fusve'))
  const certos = [...document.querySelectorAll('body *')].filter(e => {
    if (!e.getClientRects().length || ['SELECT', 'OPTION', 'SCRIPT', 'STYLE'].includes(e.tagName)) return false
    const t = limpo(e.innerText)
    return t.includes(nome) && !t.includes('|') && t.length <= nome.length + 40
      && (e.closest(clicavel) || getComputedStyle(e).cursor === 'pointer')
  })
  const alvo = certos.filter(e => !certos.some(o => o !== e && e.contains(o)))
  if (alvo.length !== 1) return false
  alvo[0].setAttribute('data-fusve', '1')
  return true
}"""


def _quadros(contexto: BrowserContext) -> list[Frame]:
    return [f for p in contexto.pages for f in p.frames]


def instituicao_atual(pagina: Page) -> tuple[str, str] | None:
    """(instituição, pessoa logada) como o topo do MV mostra: "FUSVE - HUV | FULANO"."""
    topo = simples(texto_do_quadro(pagina.main_frame))
    for nome in INSTITUICAO_MV.values():
        m = re.search(rf"{re.escape(simples(nome))}\s*\|\s*([^|]*)", topo)
        if m:
            return nome, m[1].strip()
    return None


def _clicar_nome(quadro: Frame, nome: str) -> bool:
    if not quadro.evaluate(MARCAR, [simples(nome), CLICAVEL]):
        return False
    quadro.locator("[data-fusve]").click(timeout=5000)
    return True


def _campos_empresa(quadro: Frame) -> list[Locator]:
    campos = quadro.locator("input:not([type=password]):not([type=hidden]):visible, [role=combobox]:visible")
    nomes = campos.evaluate_all(
        """els => els.map(e => [e.id, e.name, e.placeholder, e.title, e.getAttribute('aria-label'),
          ...[...(e.labels || [])].map(l => l.innerText)].join(' '))"""
    )
    return [campos.nth(i) for i, nome in enumerate(nomes) if CAMPO_EMPRESA.search(nome)]


def _qual(opcoes: list[str], nome: str) -> int | None:
    """Posição do hospital na lista: o nome igual vence; senão, só vale se um único item combinar."""
    limpas = [simples(o) for o in opcoes]
    if simples(nome) in limpas:
        return limpas.index(simples(nome))
    for parte in (simples(nome), *APELIDOS.get(simples(nome), ())):
        inteiro = re.compile(rf"(?<![\w/]){re.escape(parte)}(?![\w/])")  # "FUSVE - HUV/CIS" não é o HUV
        certas = [i for i, o in enumerate(limpas) if inteiro.search(o)]
        if len(certas) == 1:
            return certas[0]
    return None


def _lista_mv(quadro: Frame, nome: str) -> bool:
    lista = quadro.locator(LISTA_MV).first
    if not lista.is_visible():
        return False
    opcoes, busca = quadro.locator(OPCOES_MV), lista.locator("input")
    vistas: list[str] = []
    # Lista grande só mostra parte dos itens: sem achar, digita um pedaço do nome para filtrar.
    for filtro in ("", *APELIDOS.get(simples(nome), ())):
        if not opcoes.count():
            lista.locator(".ant-select-selector").click(timeout=5000)
        if filtro and busca.is_editable():
            busca.fill(filtro)
            quadro.page.wait_for_timeout(1000)
        if not esperar_ate(quadro.page, lambda: opcoes.count() > 0, 3 if filtro else 10):
            continue
        quadro.page.wait_for_timeout(500)
        textos = [t.strip() for t in opcoes.all_inner_texts()]
        vistas += [t for t in textos if t not in vistas]
        certa = _qual(textos, nome)
        if certa is not None:
            opcoes.nth(certa).click(timeout=5000)
            return True
    if vistas:
        raise SemHospital(f"{nome} não está na lista de instituições do MV, que mostrou: {'; '.join(vistas[:15])}")
    return False


def escolher(quadro: Frame, nome: str) -> bool:
    """Escolhe o hospital se este quadro oferecer a escolha. Não confirma."""
    if _lista_mv(quadro, nome):
        return True
    for lista in quadro.locator("select:visible").all():
        opcoes = lista.locator("option").evaluate_all("els => els.map(e => e.textContent)")
        certas = [i for i, o in enumerate(opcoes) if simples(nome) in simples(o)]
        if len(certas) == 1:
            lista.select_option(index=certas[0], timeout=5000)
            return True
    if _clicar_nome(quadro, nome):
        return True
    for campo in _campos_empresa(quadro):
        if campo.evaluate("e => e.tagName") == "INPUT" and simples(nome) in simples(campo.input_value()):
            return True
        campo.click(timeout=5000)
        quadro.page.wait_for_timeout(800)
        if _clicar_nome(quadro, nome):
            return True
        abrir = campo.locator("xpath=ancestor::*[.//button][1]//button").first
        if abrir.is_visible() and not CONFIRMAR.match(abrir.inner_text()):
            abrir.click(timeout=5000)
            quadro.page.wait_for_timeout(800)
            if _clicar_nome(quadro, nome):
                return True
    return False


def clicar_botao(quadro: Frame, padrao: re.Pattern) -> bool:
    botoes = quadro.locator(BOTOES)
    rotulos = botoes.evaluate_all("els => els.map(e => e.innerText || e.value || e.title || '')")
    certo = next((i for i, r in enumerate(rotulos) if padrao.match(r)), None)
    if certo is None:
        return False
    botoes.nth(certo).click(timeout=5000)
    return True


def escolher_e_confirmar(contexto: BrowserContext, nome: str) -> bool:
    """Para a tela que aparece depois do login ou de "Trocar empresa"."""
    for quadro in _quadros(contexto):
        try:
            if escolher(quadro, nome):
                quadro.page.wait_for_timeout(800)
                try:
                    clicar_botao(quadro, CONFIRMAR)
                except Error:
                    pass  # a escolha já fechou a tela
                return True
        except Error:
            continue  # o quadro mudou no meio: tenta nos outros
    return False


def _abrir_troca(contexto: BrowserContext, pagina: Page, nome: str) -> bool:
    """Com um menu do topo aberto: usa o nome do hospital, se estiver ali, ou o item "Trocar empresa"."""
    if escolher_e_confirmar(contexto, nome):
        return True
    for quadro in _quadros(contexto):
        try:
            itens = quadro.locator(CLICAVEL).locator("visible=true")
            textos = itens.evaluate_all("els => els.map(e => (e.innerText || e.title || '').trim())")
            certo = next((i for i, t in enumerate(textos) if TROCAR.search(t) and len(t) < 60), None)
            if certo is None:
                continue
            itens.nth(certo).click(timeout=5000)
            return esperar_ate(pagina, lambda: escolher_e_confirmar(contexto, nome), 15)
        except Error:
            continue
    return False


def trocar(contexto: BrowserContext, pagina: Page, nome: str, anotar) -> bool:
    """Troca pelo topo do MV. `anotar` guarda como os menus são, se não der certo."""
    atual = instituicao_atual(pagina)
    aberturas = [pagina.locator(ENGRENAGEM)]
    if atual:
        aberturas.append(pagina.get_by_text(re.compile(rf"{re.escape(atual[0])}\s*(\||$)", re.IGNORECASE)).last)

    def trocou() -> bool:
        agora = instituicao_atual(pagina)
        return agora is not None and agora[0] == nome

    for abertura in aberturas:
        try:
            if not abertura.is_visible():
                continue
            abertura.click(timeout=5000)
            pagina.wait_for_timeout(1000)
            if _abrir_troca(contexto, pagina, nome) and esperar_ate(pagina, trocou, 60):
                return True
            anotar()
            pagina.keyboard.press("Escape")
            pagina.wait_for_timeout(400)
        except (Error, SemHospital):
            continue
    return trocou()
