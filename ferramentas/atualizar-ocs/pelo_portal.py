"""Porta de entrada do botão "Atualizar pelo MV" do portal. Faz o mesmo que o "3 - Atualizar OCs"."""
import sys

from atualizar_ocs import rodar
from comum import Parar, executar, ler_config
from ligacao import ler_link


def principal() -> None:
    try:
        escolhas = ler_link(sys.argv[1] if len(sys.argv) > 1 else "")
    except ValueError as erro:
        raise Parar(f"{erro}. Abra de novo pelo botão do portal.") from erro
    config = ler_config()
    hospital = escolhas.pop("hospital")
    config["relatorio"].update(escolhas)  # vale só nesta vez: o config.ini não muda
    print("Aberto pelo portal, com a configuração da tela \"Atualização pelo MV\".")
    rodar(config, hospital)


if __name__ == "__main__":
    try:
        executar(principal)
    except SystemExit:
        input("\nAperte Enter para fechar esta janela. ")
        raise
