"""Atualiza as OCs do portal com o R_ORD_COM_FOR do MV. Abra pelo "3 - Atualizar OCs.bat"."""
import argparse
from configparser import ConfigParser

from playwright.sync_api import sync_playwright

import cofre
from comum import INSTITUICAO_MV, Parar, abrir_navegador, executar, ler_config
from mv import gerar_relatorio, testar_login
from portal import enviar


def _pedir_login() -> tuple[str, str] | None:
    """Antes de abrir o navegador, com esta janela ainda na frente. Só na primeira vez."""
    if cofre.recusado():
        print("\n  O MV não aceitou o login guardado. Digite de novo, com a senha atual.")
    else:
        print("\n  Primeira vez: digite o seu login do MV e eu entro sozinho daqui em diante.")
    print("  Se preferir entrar à mão na janela do MV, aperte Enter sem digitar nada.")
    try:
        return cofre.pedir()
    except Parar as aviso:
        print(f"  {aviso}")
        return None


def rodar(config: ConfigParser, hospital: str, sozinho: bool = False) -> None:
    """`sozinho`: execução agendada — confirma a prévia sem alertas e não espera ninguém no fim."""
    print(f"ATUALIZAR OCs — {hospital}")
    novo = None if sozinho or cofre.ler() else _pedir_login()
    with sync_playwright() as p:
        contexto = abrir_navegador(p)
        if novo:
            print("\n  Testando o login no MV…")
            testar_login(contexto, config, INSTITUICAO_MV[hospital], novo)
            cofre.guardar(*novo)
            print("  O login funcionou e ficou guardado. Nas próximas vezes eu entro sozinho.")
        arquivo, _ = gerar_relatorio(contexto, config, hospital, sozinho)
        enviar(contexto, config["geral"]["url_portal"], hospital, arquivo, sozinho)
        print("\nTerminou." + ("" if sozinho else " Pode conferir a tela do portal."))
        if not sozinho:
            input("Aperte Enter aqui para fechar o navegador. ")
        contexto.close()


def principal() -> None:
    config = ler_config()
    opcoes = argparse.ArgumentParser(description=__doc__)
    opcoes.add_argument("--hospital", default=config["geral"]["hospital"], help="HUV ou HMK")
    hospital = opcoes.parse_args().hospital.strip().upper()
    if hospital not in INSTITUICAO_MV:
        raise Parar(f'Hospital "{hospital}" não existe. Use HUV ou HMK no config.ini.')
    rodar(config, hospital)


if __name__ == "__main__":
    executar(principal)
