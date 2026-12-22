"""Etapa do MV.

Por enquanto quem clica no MV é a pessoa; o script só mostra os filtros e pega o arquivo.
Os cliques automáticos entram aqui depois da gravação feita com "2 - Gravar MV.bat".
"""
from configparser import ConfigParser
from pathlib import Path

from playwright.sync_api import BrowserContext

from comum import INSTITUICAO_MV, abrir_endereco, pagina_inicial
from relatorio import Coletor


def gerar_relatorio(contexto: BrowserContext, config: ConfigParser, hospital: str) -> tuple[Path, int]:
    coletor = Coletor(contexto)
    abrir_endereco(pagina_inicial(contexto), config["geral"]["url_mv"])
    r = config["relatorio"]
    print(
        f"""
1) NO MV (na janela que abriu)
   - Entre com o seu login, se pedir. O script não lê nem guarda a senha.
   - Confira no topo a instituição: {INSTITUICAO_MV[hospital]}
   - Caminhão > Compras > Relatórios > Ordem de Compra > Ordem de Compra
     (o código no rodapé deve ser R_ORD_COM_FOR)
   - Saída: Tela | Tipo de Impressão: CSV | Comprador: {r['comprador']}
   - Período: {r['periodo_inicio']} a {r['periodo_fim']}
   - Clique em Imprimir.

Esperando o relatório… (até 20 minutos)"""
    )
    arquivo, total = coletor.esperar(20)
    print(f"  Relatório pronto: {arquivo.name} ({total} OCs)")
    return arquivo, total
