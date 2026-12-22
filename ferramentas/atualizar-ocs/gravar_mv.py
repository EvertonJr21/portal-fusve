"""Grava uma vez os cliques do relatório no MV. Abra pelo "2 - Gravar MV.bat".

Guarda: onde você clicou, os filtros que preencheu e fotos das telas do MV.
Não guarda: senha, usuário, nada da tela de login, nem o relatório gerado.
"""
import json
import os
import re
import sys
import threading
import zipfile
from datetime import datetime
from urllib.parse import urlsplit

from playwright.sync_api import Error, sync_playwright

from comum import PASTA, Parar, abrir_endereco, abrir_navegador, executar, ler_config, pagina_inicial, tela_de_login


def limpar_url(url: str) -> str:
    """Tira os parâmetros e qualquer código de sessão do endereço."""
    u = urlsplit(url)
    fragmento = u.fragment.split("?")[0]
    limpo = f"{u.scheme}://{u.netloc}{u.path}" + (f"#{fragmento}" if fragmento else "")
    return re.sub(r";[^/#]*|[A-Za-z0-9_\-.%]{40,}", "…", limpo)


class Gravacao:
    def __init__(self):
        self.gravando = False
        self.gerou = False
        self.passos: list[dict] = []
        self.fila: list[dict] = []
        self.fotos: dict[str, bytes] = {}
        self.telas: dict[str, list] = {}

    def receber(self, origem: dict, dados: dict) -> None:
        if not self.gravando or self.gerou:
            return
        quadro = origem["frame"]
        passo = {
            "n": len(self.passos) + 1,
            "hora": f"{datetime.now():%H:%M:%S}",
            "quadro_nome": quadro.name,
            "quadro_url": limpar_url(quadro.url),
            "janela": limpar_url(origem["page"].url),
            **dados,
        }
        self.passos.append(passo)
        self.fila.append({"passo": passo, "pagina": origem["page"]})

    def anotar(self, tipo: str, **dados) -> None:
        if self.gravando:
            self.passos.append({"n": len(self.passos) + 1, "hora": f"{datetime.now():%H:%M:%S}", "tipo": tipo, **dados})

    def baixou(self, download) -> None:
        self.anotar("download", arquivo=download.suggested_filename)
        if self.gravando:
            self.gerou = True

    def fotografar(self, contexto) -> None:
        """Foto e lista de campos da tela depois de cada passo — nunca da tela de login."""
        if not self.fila or self.gerou:
            return
        ultimo = self.fila[-1]
        self.fila.clear()
        pagina, n = ultimo["pagina"], ultimo["passo"]["n"]
        if pagina.is_closed() or tela_de_login(contexto):
            return
        try:
            self.fotos[f"{n:03}.png"] = pagina.screenshot(timeout=8000)
            controles = []
            for quadro in pagina.frames:
                itens = quadro.evaluate("() => window.__controlesMV?.() ?? []")
                controles.append({"quadro_nome": quadro.name, "quadro_url": limpar_url(quadro.url), "controles": itens})
            self.telas[f"{n:03}"] = controles
        except Error:
            pass  # a tela mudou no meio da foto: segue sem ela

    def salvar(self):
        destino = PASTA / f"gravacao-mv_{datetime.now():%Y-%m-%d_%H%M%S}.zip"
        with zipfile.ZipFile(destino, "w", zipfile.ZIP_DEFLATED) as z:
            z.writestr("passos.json", json.dumps(self.passos, ensure_ascii=False, indent=1))
            z.writestr("telas.json", json.dumps(self.telas, ensure_ascii=False, indent=1))
            for nome, imagem in self.fotos.items():
                z.writestr(f"fotos/{nome}", imagem)
        return destino


def principal() -> None:
    config = ler_config()
    g = Gravacao()
    with sync_playwright() as p:
        contexto = abrir_navegador(p)
        contexto.expose_binding("gravarPassoMV", g.receber)
        contexto.add_init_script(path=PASTA / "gravador.js")

        def nova_pagina(pagina):
            pagina.on("download", g.baixou)
            g.anotar("abriu-janela", janela=limpar_url(pagina.url))

        for pagina in contexto.pages:
            pagina.on("download", g.baixou)
        contexto.on("page", nova_pagina)

        abrir_endereco(pagina_inicial(contexto), config["geral"]["url_mv"])
        print("GRAVAR MV\n\n1) Entre no MV com o seu login, na janela que abriu. Isso NÃO é gravado.")
        input("2) Já dentro do MV, na tela inicial, volte aqui e aperte Enter. ")
        while tela_de_login(contexto):
            input("   O MV ainda está na tela de login. Entre primeiro e aperte Enter. ")
        g.gravando = True
        r = config["relatorio"]
        print(
            f"""
GRAVANDO. Faça no MV, sem pressa:
   - Caminhão > Compras > Relatórios > Ordem de Compra > Ordem de Compra
   - Saída: Tela | Tipo de Impressão: CSV | Comprador: {r['comprador']}
   - Período: {r['periodo_inicio']} a {r['periodo_fim']}
   - Clique em Imprimir e espere o arquivo baixar.

A gravação para sozinha no download. Se não parar, aperte Enter aqui."""
        )
        terminou = threading.Event()
        threading.Thread(target=lambda: (input(), terminou.set()), daemon=True).start()
        while not terminou.is_set() and not g.gerou and contexto.pages:
            try:
                contexto.pages[0].wait_for_timeout(800)
                g.fotografar(contexto)
            except Error:
                break
        g.gravando = False
        if not any(x["tipo"] == "clique" for x in g.passos):
            raise Parar("Nenhum clique foi gravado. Mande essa mensagem para o Claude.")
        destino = g.salvar()
        print(f"\nPronto: {len(g.passos)} passos gravados em\n   {destino}")
        print("Abra o arquivo, confira se as fotos não mostram nada sensível e mande para o Claude.")
        try:
            contexto.close()
        except Error:
            pass
    if hasattr(os, "startfile"):
        os.startfile(PASTA)


if __name__ == "__main__":
    codigo = 0
    try:
        executar(principal)
    except SystemExit as saida:
        codigo = saida.code or 0
    sys.stdout.flush()
    os._exit(codigo)  # a espera pelo Enter ainda pode estar aberta e travaria o fechamento
