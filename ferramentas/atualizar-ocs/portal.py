"""Etapa do portal: seleciona o hospital, envia o CSV e para na prévia.

Quem confirma é a pessoa. A exceção é a execução agendada, que ela autorizou: sem nenhum alerta na
prévia, confirma sozinha; com alerta, espera a pessoa como sempre.
"""
import re
from pathlib import Path

from playwright.sync_api import BrowserContext, Locator, Page, TimeoutError as Esgotou

from comum import Parar, abrir_endereco, avisar, pede_senha

PREVIA = "Prévia da importação"


def _abrir(contexto: BrowserContext, url: str) -> Page:
    pagina = contexto.new_page()
    abrir_endereco(pagina, url)
    titulo = pagina.get_by_role("heading", name="Importar", exact=True)
    avisou = False
    for _ in range(600):  # até 10 minutos, para dar tempo de entrar
        if titulo.is_visible():
            return pagina
        if pede_senha(pagina.main_frame) and not avisou:
            print("  Entre no portal com o seu login, na janela que abriu. Eu espero.")
            avisou = True
        elif avisou and not pede_senha(pagina.main_frame) and "/ocs/importar" not in pagina.url:
            abrir_endereco(pagina, url)
        pagina.wait_for_timeout(1000)
    raise Parar("A tela Importar não abriu. Confira se você entrou no portal e tem acesso ao módulo OCs.")


def _selecionar_hospital(pagina: Page, hospital: str) -> None:
    botao = pagina.get_by_role("button", name=hospital, exact=True).first
    try:
        botao.click(timeout=15_000)
    except Esgotou as erro:
        raise Parar("Não achei o seletor de hospital no portal.") from erro
    if botao.get_attribute("aria-pressed") != "true":
        raise Parar(f"O portal não mudou para o {hospital}. Nada foi enviado.")


def _cartao_ocs(pagina: Page) -> Locator:
    titulo = pagina.get_by_role("heading", name="OCs", exact=True)
    return pagina.locator("div.group").filter(has=titulo)


def _numeros(previa: Locator) -> list[tuple[int, str]]:
    textos = previa.locator("div.text-xl").evaluate_all("els => els.map(e => [e.textContent, e.nextElementSibling?.textContent ?? ''])")
    return [(int(re.sub(r"\D", "", n) or 0), rotulo.strip()) for n, rotulo in textos]


def previa_sem_alertas(numeros: list[tuple[int, str]]) -> bool:
    """Só vale se a prévia tiver o formato conhecido: novas, atualizações, sem mudança, outro hospital, inválidas."""
    if len(numeros) != 5 or "outro hospital" not in numeros[3][1] or "inválido" not in numeros[4][1]:
        return False
    return numeros[3][0] == 0 and numeros[4][0] == 0


def _log(pagina: Page) -> list[str]:
    return pagina.locator("div.max-h-96.font-mono > div").all_inner_texts()


def enviar(contexto: BrowserContext, url: str, hospital: str, arquivo: Path, sozinho: bool = False) -> None:
    print(f"\n2) NO PORTAL — enviando para o {hospital}")
    pagina = _abrir(contexto, url)
    pagina.bring_to_front()
    _selecionar_hospital(pagina, hospital)

    cartao = _cartao_ocs(pagina)
    # O campo só libera depois que o portal carregou as OCs já cadastradas.
    campo = cartao.locator("input[type=file]:not([disabled])")
    try:
        campo.wait_for(state="attached", timeout=90_000)
    except Esgotou as erro:
        raise Parar("O portal não carregou as OCs já cadastradas. Nada foi enviado.") from erro
    campo.set_input_files(arquivo)

    painel = pagina.locator("div.rounded-xl").filter(has=pagina.get_by_role("heading", name=re.compile(PREVIA)))
    concluido = cartao.get_by_text("Concluído", exact=True)
    outro = cartao.get_by_text("Hospital diferente", exact=True)
    falhou = cartao.get_by_text("Falhou", exact=True)
    try:
        painel.or_(concluido).or_(outro).or_(falhou).first.wait_for(timeout=120_000)
    except Esgotou as erro:
        raise Parar("O portal não respondeu ao arquivo. Olhe a tela antes de tentar de novo.") from erro

    if outro.is_visible() or falhou.is_visible():
        raise Parar("O portal recusou o arquivo e nada foi gravado:\n" + (cartao.locator("p").last.inner_text()))
    if concluido.is_visible():
        print("  Nada novo: o portal já estava atualizado com esse relatório.")
        _mostrar_log(pagina)
        return

    numeros = _numeros(painel)
    print("\n  PRÉVIA — nada foi gravado ainda")
    for valor, rotulo in numeros:
        print(f"   {valor:>6}  {rotulo}")
    alertas = [f"{v} {r}" for v, r in numeros[3:] if v]
    if alertas:
        print(f"\n  ATENÇÃO: {' e '.join(alertas)}. Confira antes de confirmar.")
    painel.scroll_into_view_if_needed()

    if sozinho and previa_sem_alertas(numeros):
        print("\n  Sem alertas: confirmando a importação.")
        painel.get_by_role("button", name="Confirmar importação", exact=True).click(timeout=15_000)
        prazo = 20 * 60_000
    else:
        print("\n  Confira na janela do portal e clique em Confirmar importação (ou Cancelar).")
        prazo = 0  # sem prazo: a decisão é da pessoa
        if sozinho:
            prazo = 5 * 3_600_000
            avisar("A atualização das OCs precisa de você: a prévia tem alertas.\n\nConfira na janela do portal e confirme ou cancele.")
    try:
        painel.wait_for(state="hidden", timeout=prazo)
    except Esgotou as erro:
        raise Parar("Ninguém confirmou a prévia, que tinha alertas. Nada foi gravado.") from erro
    fim = pagina.locator("div.font-mono > div").filter(has_text=re.compile(r"^─")).last
    try:
        fim.or_(falhou).first.wait_for(timeout=prazo)
    except Esgotou as erro:
        raise Parar("A importação começou, mas não vi o fim. Confira as OCs no portal.") from erro
    _mostrar_log(pagina)
    if falhou.is_visible():
        raise Parar("A importação deu erro. Veja o log acima.")


def _mostrar_log(pagina: Page) -> None:
    print("\n3) RESULTADO")
    for linha in _log(pagina):
        print(f"   {linha}")
