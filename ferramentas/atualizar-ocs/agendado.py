"""O que o Windows abre no horário marcado: o mesmo fluxo, sem ninguém na frente da tela.

Sem alertas na prévia, confirma sozinho. Qualquer problema para tudo, sem gravar, e mostra um aviso.
"""
import sys
from datetime import datetime

from atualizar_ocs import rodar
from comum import Parar, avisar, esperar_avisos, executar, ler_config, pasta_dados
from ligacao import ler_link

GUARDAR = 60  # execuções no histórico


class Copia:
    """Mostra na janela e guarda no histórico."""

    def __init__(self, tela, arquivo):
        self.tela, self.arquivo = tela, arquivo

    def write(self, texto: str) -> int:
        self.arquivo.write(texto)
        self.arquivo.flush()
        return self.tela.write(texto)

    def flush(self) -> None:
        self.tela.flush()


def principal() -> None:
    try:
        try:
            _, escolhas = ler_link(sys.argv[1] if len(sys.argv) > 1 else "")
        except ValueError as erro:
            raise Parar("O agendamento está com a configuração errada. Ligue de novo pelo portal.") from erro
        config = ler_config()
        hospital = escolhas.pop("hospital")
        config["relatorio"].update(escolhas)
        rodar(config, hospital, sozinho=True)
    except Parar as aviso:
        avisar(f"A atualização automática das OCs parou.\n\n{aviso}")
        raise
    except Exception:
        avisar("A atualização automática das OCs parou por um erro do navegador. Confira as OCs no portal ou rode pelo botão.")
        raise


if __name__ == "__main__":
    historico = pasta_dados() / "historico"
    historico.mkdir(exist_ok=True)
    for antigo in sorted(historico.glob("*.txt"))[: -GUARDAR + 1]:
        antigo.unlink(missing_ok=True)
    sys.stdout.reconfigure(encoding="utf-8", errors="replace", line_buffering=True)
    with open(historico / f"{datetime.now():%Y-%m-%d_%H%M%S}.txt", "w", encoding="utf-8") as arquivo:
        sys.stdout = Copia(sys.stdout, arquivo)
        try:
            executar(principal)
        finally:
            esperar_avisos()
            sys.stdout = sys.stdout.tela
