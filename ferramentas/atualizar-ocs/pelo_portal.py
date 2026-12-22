"""Porta de entrada dos botões do portal: atualizar agora, ligar e desligar a atualização automática."""
import sys

import agenda
from atualizar_ocs import rodar
from comum import Parar, executar, ler_config
from ligacao import ler_link, link_atualizar


def principal() -> None:
    try:
        link = sys.argv[1] if len(sys.argv) > 1 else ""
        acao, escolhas = ler_link(link)
    except ValueError as erro:
        raise Parar(f"{erro}. Abra de novo pelo botão do portal.") from erro
    if acao == "desligar":
        return agenda.desligar()
    if acao == "agendar":
        return agenda.ligar(link_atualizar(link), escolhas["hospital"], escolhas["comprador"], sorted(set(escolhas["horarios"].split(","))))
    config = ler_config()
    hospital = escolhas.pop("hospital")
    config["relatorio"].update(escolhas)  # vale só nesta vez: o config.ini não muda
    print("Aberto pelo portal, com a configuração da tela \"Atualização pelo MV\".")
    rodar(config, hospital)


if __name__ == "__main__":
    try:
        executar(principal)
    finally:
        input("\nAperte Enter para fechar esta janela. ")
