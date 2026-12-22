"""Etapa do MV: abre o R_ORD_COM_FOR, preenche os filtros, confere tudo e só então imprime.

Os caminhos vêm da gravação feita com "2 - Gravar MV.bat" (22/12/2026). Se o MV mudar ou algo não
bater, o script não imprime: mostra o que falta e espera a pessoa gerar o relatório à mão.
"""
import re
from configparser import ConfigParser
from datetime import datetime
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import BrowserContext, Error, Frame, Locator, Page

import cofre
from comum import INSTITUICAO_MV, PASTA, Parar, abrir_endereco, esperar_ate, pagina_inicial, simples, tela_de_login, texto_do_quadro
from entrar_mv import NaoEntrou, Recusado, anotar_tela, entrar, esperar_menu
from instituicao import LISTA_MV, instituicao_atual, trocar
from relatorio import Coletor

# O item é "Em Aberto por Fornecedor / Estoque": é ele que abre o R_ORD_COM_FOR.
MENU = ["Materiais e Logística", "Compras", "Relatórios", "Ordem de Compra", "Em Aberto por Fornecedor / Estoque"]
CODIGO = re.compile(r"\bR_ORD_COM_FOR\b")
OCUPADO = "por favor esperar"


class NaoDeu(Exception):
    """Um passo automático não funcionou: a pessoa termina à mão."""


def _igual(a: str, b: str) -> bool:
    return simples(a) == simples(b)


# ---- entrada e instituição ----


def _menu(pagina: Page) -> Locator:
    return pagina.locator(f'a[role=menuitem][title="{MENU[0]}"]').first


def _sair(contexto: BrowserContext, pagina: Page, url: str) -> bool:
    """Encerra a sessão do MV nesta janela. Diz se a tela de login apareceu."""
    abrir_endereco(pagina, url)
    pagina.evaluate("() => { try { localStorage.clear(); sessionStorage.clear() } catch {} }")
    contexto.clear_cookies(domain=re.compile(r"(^|\.)" + re.escape(re.sub(r"^[^.]+\.", "", urlsplit(url).hostname or ""))))
    abrir_endereco(pagina, url)
    return esperar_ate(pagina, lambda: tela_de_login(contexto), 60)


def testar_login(contexto: BrowserContext, config: ConfigParser, instituicao: str, login: tuple[str, str]) -> None:
    """Sai do MV e entra de novo com o login informado. Para se não funcionar."""
    pagina = pagina_inicial(contexto)
    url = config["geral"]["url_mv"]
    if not _sair(contexto, pagina, url):
        raise Parar(f"O MV não mostrou a tela de login. A senha não ficou guardada. Mande ao Claude o arquivo {anotar_tela(contexto)}.")
    try:
        entrar(contexto, url, instituicao, login, _menu(pagina).is_visible)
    except Recusado as erro:
        raise Parar(f"{erro}. A senha não ficou guardada. Confira e tente de novo.") from erro
    except NaoEntrou as erro:
        raise Parar(f"{erro}. A senha não ficou guardada.\nMande ao Claude o arquivo {anotar_tela(contexto)}, da pasta do programa.") from erro


def _entrar_com_login_guardado(contexto: BrowserContext, pagina: Page, url: str, instituicao: str, sozinho: bool) -> bool:
    login = cofre.ler()
    if not login:
        return False
    print("  O MV pediu login. Entrando com o login guardado neste computador…")
    try:
        entrar(contexto, url, instituicao, login, _menu(pagina).is_visible)
    except Recusado as erro:
        cofre.marcar_recusado()
        print(f"  {erro}. Não vou tentar de novo com essa senha.")
        return False
    except NaoEntrou as erro:
        if sozinho:
            raise Parar(f"No login do MV: {erro}. Nada foi importado. Mande ao Claude o arquivo {anotar_tela(contexto)}.") from erro
        print(f"  {erro}.")
        return False
    return True


def _escolher_no_inicio(contexto: BrowserContext, pagina: Page, instituicao: str) -> bool:
    """O MV pode abrir já logado, parado na tela "Selecione a instituição"."""
    if not pagina.locator(LISTA_MV).first.is_visible():
        return False
    try:
        esperar_menu(contexto, instituicao, _menu(pagina).is_visible)
    except (NaoEntrou, Recusado) as erro:
        print(f"  {erro}.")
        return False
    return True


def _esperar_entrada(contexto: BrowserContext, pagina: Page, url: str, hospital: str, sozinho: bool) -> None:
    menu = _menu(pagina)
    if esperar_ate(pagina, lambda: menu.is_visible() or tela_de_login(contexto) or pagina.locator(LISTA_MV).first.is_visible(), 30) and menu.is_visible():
        return
    if _escolher_no_inicio(contexto, pagina, INSTITUICAO_MV[hospital]):
        return
    if tela_de_login(contexto) and _entrar_com_login_guardado(contexto, pagina, url, INSTITUICAO_MV[hospital], sozinho):
        return
    if sozinho and cofre.recusado():
        raise Parar("O MV não aceitou o login guardado. Se você mudou a senha, ligue de novo a atualização automática pelo portal. Nada foi importado.")
    if tela_de_login(contexto):
        print("  Entre no MV com o seu login e escolha o hospital, na janela que abriu. Eu espero.")
    else:
        print("  O menu do MV ainda não apareceu. Se ele pedir login, entre na janela que abriu. Eu espero.")
    if not esperar_ate(pagina, menu.is_visible, 600):
        raise Parar("O MV não abriu em 10 minutos. Nada foi gerado.")


def _ler_topo(pagina: Page, certa: str) -> tuple[str, str]:
    if not esperar_ate(pagina, lambda: instituicao_atual(pagina) is not None, 15):
        raise NaoDeu(f"não consegui ler a instituição no topo do MV (deve ser {certa})")
    return instituicao_atual(pagina)


def _por_no_hospital(contexto: BrowserContext, pagina: Page, url: str, hospital: str, sozinho: bool) -> str:
    """Deixa o MV no hospital configurado e confere no topo. Devolve o nome de quem está logado."""
    certa = INSTITUICAO_MV[hospital]
    atual, usuario = _ler_topo(pagina, certa)
    if atual != certa:
        print(f"  O MV está em {atual}. Trocando para {certa}…")
        anotados: list[str] = []
        trocou = False
        if cofre.ler() and _sair(contexto, pagina, url):  # o MV pergunta o hospital depois da senha
            trocou = _entrar_com_login_guardado(contexto, pagina, url, certa, sozinho) and _ler_topo(pagina, certa)[0] == certa
        if not trocou:
            trocou = trocar(contexto, pagina, certa, lambda: anotados.append(anotar_tela(contexto)))
        if not trocou:
            arquivo = f" Mande ao Claude o arquivo {anotados[0]}, da pasta do programa." if anotados else ""
            if sozinho:
                raise Parar(f"Não consegui trocar o MV para {certa}. Nada foi gerado.{arquivo}")
            print(f"  Não consegui trocar sozinho.{arquivo}")
            print(f"  Troque para {certa} na janela do MV. Eu espero e continuo.")
            if not esperar_ate(pagina, lambda: (instituicao_atual(pagina) or ("",))[0] == certa, 600):
                raise Parar(f"O MV não ficou em {certa} em 10 minutos. Nada foi gerado.")
        if not esperar_ate(pagina, _menu(pagina).is_visible, 60):
            raise NaoDeu("o menu do MV não voltou depois da troca de hospital")
        atual, usuario = _ler_topo(pagina, certa)
        if atual != certa:
            raise Parar(f"O MV voltou para {atual}. Nada foi gerado.")
    print(f"  Instituição: {certa}")
    return usuario


# ---- menu ----


def _abrir_relatorio(contexto: BrowserContext, pagina: Page) -> Frame:
    item = pagina.locator(f'#workspace-menubar > ul > li:has(> a[title="{MENU[0]}"])').first
    for proximo in MENU[1:]:
        filho = item.locator(f'xpath=./div/ul/li[a[@title="{proximo}"]]').first
        link = filho.locator(":scope > a")
        for _ in range(3):  # o clique abre e fecha: só clica se ainda não estiver aberto
            if link.is_visible():
                break
            item.locator(":scope > a").click(timeout=10_000)
            esperar_ate(pagina, link.is_visible, 4)
        if not link.is_visible():
            raise NaoDeu(f'não achei "{proximo}" no menu do MV')
        item = filho
    item.locator(":scope > a").click(timeout=10_000)

    achado: list[Frame] = []

    def formulario() -> bool:
        achado[:] = [f for p in contexto.pages for f in p.frames if f.locator('[id="inp:dtInicial"]').is_visible()]
        return bool(achado)

    if not esperar_ate(pagina, formulario, 90):
        raise NaoDeu("a tela do relatório não abriu")
    quadro = achado[0]
    if not esperar_ate(pagina, lambda: any(CODIGO.search(texto_do_quadro(f)) for f in quadro.page.frames), 15):
        raise NaoDeu("a tela que abriu não é a R_ORD_COM_FOR")
    _pronto(quadro)
    print("  Tela aberta: R_ORD_COM_FOR")
    return quadro


# ---- filtros ----


def _pronto(quadro: Frame) -> None:
    """Espera o MV terminar o que está fazendo (o rodapé mostra "por favor esperar")."""
    quadro.page.wait_for_timeout(400)
    if not esperar_ate(quadro.page, lambda: OCUPADO not in texto_do_quadro(quadro).lower(), 60):
        raise NaoDeu("o MV ficou ocupado por mais de 1 minuto")


def _tecla_a_tecla(campo: Locator, texto: str) -> None:
    campo.press_sequentially(texto, delay=150)


def _primeira_e_resto(campo: Locator, texto: str) -> None:
    """Para quando o MV seleciona o campo depois da 1ª tecla e a seguinte apagaria a anterior."""
    campo.press_sequentially(texto[0])
    campo.page.wait_for_timeout(600)
    campo.press("End")
    campo.press_sequentially(texto[1:], delay=150)


def _digitar(quadro: Frame, campo_id: str, rotulo: str, valor: str) -> None:
    campo = quadro.locator(f'[id="inp:{campo_id}"]')
    numeros = re.sub(r"\D", "", valor)
    tentativas = [
        (_tecla_a_tecla, valor),
        (_primeira_e_resto, valor),
        (_tecla_a_tecla, numeros),  # sem as barras, caso a máscara já as coloque
        (lambda c, t: c.fill(t), valor),
    ]
    for escrever, texto in tentativas:
        campo.click(timeout=10_000)
        _pronto(quadro)
        quadro.page.wait_for_timeout(400)  # o MV ainda mexe no campo logo depois do clique
        campo.evaluate("e => e.select()")
        escrever(campo, texto)
        quadro.page.wait_for_timeout(300)
        if re.sub(r"\D", "", campo.input_value()) != numeros:
            continue  # saiu errado: tenta de outro jeito sem sair do campo
        campo.press("Tab")
        _pronto(quadro)
        if campo.input_value() == valor:
            return
    raise NaoDeu(f'{rotulo} ficou com "{campo.input_value()}" em vez de "{valor}"')


def _lista(quadro: Frame, rotulo: str) -> Locator:
    return quadro.get_by_label(rotulo, exact=True)


def _escolher(quadro: Frame, rotulo: str, valor: str) -> None:
    campo = _lista(quadro, rotulo)
    if _igual(campo.input_value(timeout=10_000), valor):
        return
    campo.locator("xpath=ancestor::*[button][1]/button").click(timeout=10_000)
    opcao = quadro.locator("a.ui-menu-item-wrapper:visible").filter(has_text=re.compile(rf"^\s*{re.escape(valor)}\s*$"))
    opcao.first.click(timeout=10_000)
    _pronto(quadro)


def _preencher(quadro: Frame, r, usuario: str) -> None:
    _digitar(quadro, "cdCotador", "Comprador", r["comprador"])
    nome = quadro.locator('[id="inp:dsCotador"]')
    if not esperar_ate(quadro.page, lambda: simples(nome.input_value()) not in ("", "TODOS"), 15):
        raise NaoDeu(f"o MV não mostrou o nome do comprador {r['comprador']}")
    comprador = simples(nome.input_value())
    if usuario and usuario.split()[0] != comprador.split()[0]:
        raise NaoDeu(f"o comprador {r['comprador']} é {comprador}, diferente de quem está logado no MV")
    _escolher(quadro, "Saída do Relatório", "Tela")
    _escolher(quadro, "Tipo de Impressão", "CSV")
    _digitar(quadro, "dtInicial", "Período de", r["periodo_inicio"])
    _digitar(quadro, "dtFinal", "Período até", r["periodo_fim"])


def _conferir(quadro: Frame, r) -> None:
    """Última olhada antes de imprimir: um filtro pode mudar outro."""
    esperado = {
        "Comprador": (quadro.locator('[id="inp:cdCotador"]'), r["comprador"]),
        "Período de": (quadro.locator('[id="inp:dtInicial"]'), r["periodo_inicio"]),
        "Período até": (quadro.locator('[id="inp:dtFinal"]'), r["periodo_fim"]),
        "Saída do Relatório": (_lista(quadro, "Saída do Relatório"), "Tela"),
        "Tipo de Impressão": (_lista(quadro, "Tipo de Impressão"), "CSV"),
    }
    for rotulo, (campo, valor) in esperado.items():
        atual = campo.input_value(timeout=10_000)
        if not _igual(atual, valor):
            raise NaoDeu(f'{rotulo} ficou "{atual}" em vez de "{valor}"')
    nome = quadro.locator('[id="inp:dsCotador"]').input_value()
    print(f"  Comprador: {r['comprador']} - {nome}")
    print(f"  Período: {r['periodo_inicio']} a {r['periodo_fim']} | Saída: Tela | Tipo: CSV")


# ---- etapa completa ----


def _foto(contexto: BrowserContext, pagina: Page) -> None:
    if pagina.is_closed() or tela_de_login(contexto):
        return
    destino = PASTA / f"erro-mv_{datetime.now():%Y-%m-%d_%H%M%S}.png"
    try:
        pagina.screenshot(path=destino, timeout=8000)
        print(f"  Foto da tela para mandar ao Claude: {destino.name}")
    except Error:
        pass


def _a_mao(motivo: str, r, hospital: str) -> None:
    print(
        f"""
  NÃO CONSEGUI SOZINHO: {motivo}.
  Nada foi impresso. Termine na janela do MV, que eu continuo quando o arquivo baixar:
   - Instituição no topo: {INSTITUICAO_MV[hospital]}
   - Caminhão > {' > '.join(MENU[1:])}
   - Saída: Tela | Tipo de Impressão: CSV | Comprador: {r['comprador']}
   - Período: {r['periodo_inicio']} a {r['periodo_fim']}
   - Clique em Imprimir."""
    )


def gerar_relatorio(contexto: BrowserContext, config: ConfigParser, hospital: str, sozinho: bool = False) -> tuple[Path, int]:
    print("\n1) NO MV — não mexa na janela enquanto eu preencho")
    coletor = Coletor(contexto)
    pagina = pagina_inicial(contexto)
    r = config["relatorio"]
    abrir_endereco(pagina, config["geral"]["url_mv"])
    _esperar_entrada(contexto, pagina, config["geral"]["url_mv"], hospital, sozinho)
    resultado = None
    try:
        usuario = _por_no_hospital(contexto, pagina, config["geral"]["url_mv"], hospital, sozinho)
        quadro = _abrir_relatorio(contexto, pagina)
        _preencher(quadro, r, usuario)
        _conferir(quadro, r)
        quadro.locator("button:visible").filter(has_text=re.compile(r"^\s*Imprimir\s*$")).first.click(timeout=10_000)
        print("  Cliquei em Imprimir. Esperando o relatório…")
        resultado = coletor.esperar(1, obrigatorio=False)
        if not resultado:
            print("  Ainda não chegou. Olhe se o MV mostrou algum aviso; continuo esperando (até 20 minutos).")
            _foto(contexto, pagina)
    except (NaoDeu, Error) as erro:
        if pagina.is_closed():
            raise Parar("a janela do navegador foi fechada antes do relatório ficar pronto.") from erro
        motivo = str(erro) if isinstance(erro, NaoDeu) else f"o MV não respondeu a um clique ({str(erro).splitlines()[0]})"
        if sozinho:
            _foto(contexto, pagina)
            raise Parar(f"No MV: {motivo}. Nada foi impresso nem importado.") from erro
        _a_mao(motivo, r, hospital)
        _foto(contexto, pagina)
    arquivo, total = resultado or coletor.esperar(20)
    print(f"  Relatório pronto: {arquivo.name} ({total} OCs)")
    return arquivo, total
