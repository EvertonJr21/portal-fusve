"""Pega o R_ORD_COM_FOR em CSV gerado agora — nunca um arquivo antigo."""
import csv
import re
import time
from datetime import datetime
from pathlib import Path

from playwright.sync_api import BrowserContext, Download, Page

from comum import Parar

NOME = re.compile(r"^R_ORD_COM_FOR(?!_PERIODO).*\.csv$", re.IGNORECASE)


def pasta_downloads() -> Path:
    return Path.home() / "Downloads"


def contar_ocs(arquivo: Path) -> int:
    """Quantas OCs o arquivo tem, pela mesma regra de linha do portal (src/utils/csv.ts)."""
    linhas = csv.reader(arquivo.read_text(encoding="latin-1").splitlines())
    return sum(
        1
        for c in linhas
        if len(c) > 3 and c[0].strip() == "" and re.fullmatch(r"\d{4,6}", c[1].strip()) and re.search(r"\d{2}/\d{2}/\d{4}", c[3])
    )


class Coletor:
    """Fica de olho nos downloads desta janela e nos arquivos novos da pasta Downloads."""

    def __init__(self, contexto: BrowserContext, pasta: Path | None = None):
        self.contexto = contexto
        self.pasta = pasta or pasta_downloads()
        self.inicio = time.time()
        self.baixados: list[Download] = []
        self.ignorados: set[str] = set()
        for pagina in contexto.pages:
            self._ouvir(pagina)
        contexto.on("page", self._ouvir)

    def _ouvir(self, pagina: Page) -> None:
        pagina.on("download", self._baixou)

    def _baixou(self, download: Download) -> None:
        self.baixados.append(download)

    def _da_janela(self) -> Path | None:
        while self.baixados:
            download = self.baixados.pop(0)
            nome = download.suggested_filename
            if not NOME.match(nome):
                print(f"  Ignorei o arquivo {nome}: não é o R_ORD_COM_FOR em CSV.")
                continue
            if download.failure():
                raise Parar("O download do relatório falhou. Rode o script de novo.")
            self.pasta.mkdir(parents=True, exist_ok=True)
            destino = self.pasta / f"R_ORD_COM_FOR_{datetime.now():%Y-%m-%d_%H%M%S}.csv"
            download.save_as(destino)
            return destino
        return None

    def _da_pasta(self) -> Path | None:
        """Relatório gerado no Chrome de sempre, com o script já aberto."""
        if not self.pasta.is_dir():
            return None
        novos = [a for a in self.pasta.iterdir() if NOME.match(a.name) and a.name not in self.ignorados]
        novos = [a for a in novos if a.stat().st_mtime >= self.inicio]
        if not novos:
            return None
        arquivo = max(novos, key=lambda a: a.stat().st_mtime)
        tamanho = arquivo.stat().st_size
        time.sleep(1.5)
        return arquivo if tamanho > 0 and arquivo.stat().st_size == tamanho else None

    def esperar(self, minutos: float, obrigatorio: bool = True) -> tuple[Path, int] | None:
        limite = time.time() + minutos * 60
        while time.time() < limite:
            arquivo = self._da_janela() or self._da_pasta()
            if arquivo:
                total = contar_ocs(arquivo)
                if total:
                    return arquivo, total
                print(f"  {arquivo.name} não tem nenhuma OC. Confira os filtros e gere de novo.")
                self.ignorados.add(arquivo.name)
            if not self.contexto.pages:
                raise Parar("a janela do navegador foi fechada antes do relatório ficar pronto.")
            self.contexto.pages[0].wait_for_timeout(700)
        if not obrigatorio:
            return None
        raise Parar(f"O relatório não apareceu em {minutos:g} minutos. Nada foi importado.")
