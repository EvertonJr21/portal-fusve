"""Só quem está logado no portal usa as funções Python (item 151). Sem isto,
qualquer pessoa na internet podia mandar PDF para processar por nossa conta.

Confere o token com o Supabase. Usa as mesmas variáveis do site, que a Vercel
também entrega às funções. Sem elas (testes, execução local) não há como
conferir e o pedido segue: as funções não leem nem gravam nada do banco.
"""
import os
import urllib.error
import urllib.request

ESPERA_S = 5


def problema_de_sessao(autorizacao: "str | None") -> "tuple[int, str] | None":
    """None se pode seguir; senão (código HTTP, mensagem)."""
    url = os.environ.get("VITE_SUPABASE_URL", "").rstrip("/")
    chave = os.environ.get("VITE_SUPABASE_ANON_KEY", "")
    if not url.startswith(("https://", "http://127.0.0.1:")) or not chave:
        return None
    if not autorizacao or not autorizacao.startswith("Bearer ") or not autorizacao.isascii() or not autorizacao.isprintable():
        return 401, "Entre no portal para continuar."
    pedido = urllib.request.Request(  # noqa: S310 (endereço vem da configuração do site)
        f"{url}/auth/v1/user", headers={"Authorization": autorizacao, "apikey": chave}
    )
    try:
        with urllib.request.urlopen(pedido, timeout=ESPERA_S):  # noqa: S310
            return None
    except urllib.error.HTTPError as e:
        if e.code in (401, 403):
            return 401, "Sua sessão venceu. Entre de novo no portal."
        return 503, "Não foi possível conferir seu acesso agora. Tente de novo."
    except OSError:
        return 503, "Não foi possível conferir seu acesso agora. Tente de novo."


def problema_de_admin(autorizacao: "str | None") -> "tuple[int, str] | None":
    """Como `problema_de_sessao`, mas só passa administrador com a conta ativa.

    Aqui a falta de configuração recusa o pedido: quem chama gasta uma cota paga
    ou limitada. Quem decide é a função `is_admin()` do banco.
    """
    url = os.environ.get("VITE_SUPABASE_URL", "").rstrip("/")
    chave = os.environ.get("VITE_SUPABASE_ANON_KEY", "")
    if not url.startswith(("https://", "http://127.0.0.1:")) or not chave:
        return 503, "O servidor está sem a configuração do Supabase."
    problema = problema_de_sessao(autorizacao)
    if problema:
        return problema
    pedido = urllib.request.Request(  # noqa: S310 (endereço vem da configuração do site)
        f"{url}/rest/v1/rpc/is_admin", data=b"{}",
        headers={"Authorization": autorizacao, "apikey": chave, "Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(pedido, timeout=ESPERA_S) as r:  # noqa: S310
            if r.read(16).strip() == b"true":
                return None
    except OSError:
        return 503, "Não foi possível conferir seu acesso agora. Tente de novo."
    return 403, "Só administradores podem atualizar a tabela SUS."
