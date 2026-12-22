"""Login do MV guardado no Gerenciador de Credenciais do Windows, só neste usuário e neste computador.

A senha é digitada pela pessoa na janela do programa. Nunca vai para o portal, para o config.ini,
para o histórico nem para as mensagens.
"""
import json
from getpass import getpass

from comum import Parar, pasta_dados

SERVICO = "FUSVE Atualizar OCs - MV"


def _keyring():
    try:
        import keyring
    except ImportError as erro:
        raise Parar('Falta uma peça desta versão. Abra o "1 - Instalar" de novo.') from erro
    return keyring


def _marca_recusa():
    return pasta_dados() / "login-recusado"


def pedir() -> tuple[str, str] | None:
    """Pede o login à pessoa. None se ela desistir."""
    _keyring()  # sem ele não dá para guardar: avisa antes de pedir a senha
    print("  Fica guardado no Gerenciador de Credenciais do Windows, só neste computador. O portal não recebe.")
    usuario = input("  Usuário do MV: ").strip()
    senha = getpass("  Senha do MV (não aparece enquanto você digita): ") if usuario else ""
    return (usuario, senha) if senha else None


def ler() -> tuple[str, str] | None:
    """Usuário e senha, ou None se não há login guardado ou se o MV já recusou este login."""
    if _marca_recusa().exists():
        return None  # insistir com senha errada bloquearia o usuário no MV
    try:
        import keyring
    except ImportError:
        return None  # instalação antiga: segue como antes, com a pessoa entrando
    texto = keyring.get_password(SERVICO, "mv")
    if not texto:
        return None
    dados = json.loads(texto)
    return dados["usuario"], dados["senha"]


def recusado() -> bool:
    return _marca_recusa().exists()


def guardar(usuario: str, senha: str) -> None:
    _keyring().set_password(SERVICO, "mv", json.dumps({"usuario": usuario, "senha": senha}))
    _marca_recusa().unlink(missing_ok=True)


def apagar() -> None:
    keyring = _keyring()
    if keyring.get_password(SERVICO, "mv"):
        keyring.delete_password(SERVICO, "mv")
    _marca_recusa().unlink(missing_ok=True)


def marcar_recusado() -> None:
    _marca_recusa().write_text("O MV recusou o login guardado.", encoding="utf-8")
