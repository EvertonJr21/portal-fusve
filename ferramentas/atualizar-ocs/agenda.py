"""Liga e desliga a atualização automática (Agendador de Tarefas do Windows, sem precisar de administrador)."""
import subprocess
import sys
import tempfile
from datetime import date
from getpass import getpass
from pathlib import Path
from xml.sax.saxutils import escape

from playwright.sync_api import sync_playwright

import cofre
from comum import INSTITUICAO_MV, PASTA, Parar, abrir_navegador, ler_config
from mv import testar_login

TAREFA = "FUSVE Atualizar OCs"


def xml_tarefa(usuario: str, link: str, horarios: list[str], dia: date) -> str:
    gatilhos = "".join(
        f"""
    <CalendarTrigger>
      <StartBoundary>{dia:%Y-%m-%d}T{hora}:00</StartBoundary>
      <Enabled>true</Enabled>
      <ScheduleByWeek>
        <DaysOfWeek><Monday /><Tuesday /><Wednesday /><Thursday /><Friday /></DaysOfWeek>
        <WeeksInterval>1</WeeksInterval>
      </ScheduleByWeek>
    </CalendarTrigger>"""
        for hora in horarios
    )
    argumentos = escape(f'"{PASTA / "agendado.py"}" "{link}"')
    return f"""<?xml version="1.0" encoding="UTF-16"?>
<Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">
  <RegistrationInfo><Description>Gera o relatório de OCs no MV e atualiza o Portal FUSVE.</Description></RegistrationInfo>
  <Triggers>{gatilhos}
  </Triggers>
  <Principals>
    <Principal id="Author">
      <UserId>{escape(usuario)}</UserId>
      <LogonType>InteractiveToken</LogonType>
      <RunLevel>LeastPrivilege</RunLevel>
    </Principal>
  </Principals>
  <Settings>
    <MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy>
    <DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries>
    <StopIfGoingOnBatteries>false</StopIfGoingOnBatteries>
    <StartWhenAvailable>true</StartWhenAvailable>
    <RunOnlyIfNetworkAvailable>false</RunOnlyIfNetworkAvailable>
    <WakeToRun>true</WakeToRun>
    <Enabled>true</Enabled>
    <ExecutionTimeLimit>PT7H</ExecutionTimeLimit>
  </Settings>
  <Actions Context="Author">
    <Exec>
      <Command>{escape(sys.executable)}</Command>
      <Arguments>{argumentos}</Arguments>
      <WorkingDirectory>{escape(str(PASTA))}</WorkingDirectory>
    </Exec>
  </Actions>
</Task>
"""


def _windows(*comando: str) -> tuple[bool, str]:
    try:
        r = subprocess.run(comando, capture_output=True, timeout=60, check=False)
    except (OSError, subprocess.TimeoutExpired) as erro:
        return False, str(erro)
    codigo = "oem" if sys.platform == "win32" else "utf-8"
    return r.returncode == 0, (r.stdout or r.stderr).decode(codigo, errors="replace").strip()


def ligar(link: str, hospital: str, comprador: str, horarios: list[str]) -> None:
    config = ler_config()
    print("LIGAR A ATUALIZAÇÃO AUTOMÁTICA")
    print(f"  De segunda a sexta, às {' e '.join(horarios)}, para o {hospital} (comprador {comprador}).")
    print("  Quando a prévia vier sem alertas, a importação é confirmada sozinha.")
    print("\n  Digite o seu login do MV. Ele fica guardado no Gerenciador de Credenciais do Windows, só neste")
    print("  computador. O portal não recebe. Para desistir, aperte Enter sem digitar nada.\n")
    usuario = input("  Usuário do MV: ").strip()
    if not usuario:
        raise Parar("Nada foi ligado.")
    senha = getpass("  Senha do MV (não aparece enquanto você digita): ")
    if not senha:
        raise Parar("Nada foi ligado.")

    print("\n  Testando o login no MV…")
    with sync_playwright() as p:
        contexto = abrir_navegador(p)
        try:
            testar_login(contexto, config, INSTITUICAO_MV[hospital], (usuario, senha))
        finally:
            contexto.close()
    print("  O login funcionou.")

    ok, dono = _windows("whoami")
    if not ok:
        raise Parar(f"O Windows não informou o seu usuário. Nada foi ligado.\nDetalhe: {dono}")
    cofre.guardar(usuario, senha)
    with tempfile.TemporaryDirectory() as pasta:
        arquivo = Path(pasta) / "tarefa.xml"
        arquivo.write_text(xml_tarefa(dono, link, horarios, date.today()), encoding="utf-16")
        ok, texto = _windows("schtasks", "/Create", "/TN", TAREFA, "/XML", str(arquivo), "/F")
    if not ok:
        cofre.apagar()
        raise Parar(f"O Windows não deixou agendar. A senha não ficou guardada.\nDetalhe: {texto}")
    print(f"\nLIGADO. De segunda a sexta, às {' e '.join(horarios)}, com o computador ligado e você logado no Windows.")
    print("Se mudar a senha do MV, ligue de novo pelo portal.")


def desligar() -> None:
    print("DESLIGAR A ATUALIZAÇÃO AUTOMÁTICA")
    if input("  Digite S e Enter para desligar e apagar o login guardado: ").strip().upper() != "S":
        raise Parar("Nada mudou.")
    existe, _ = _windows("schtasks", "/Query", "/TN", TAREFA)
    if existe:
        ok, texto = _windows("schtasks", "/Delete", "/TN", TAREFA, "/F")
        if not ok:
            raise Parar(f"O Windows não deixou desligar.\nDetalhe: {texto}")
    cofre.apagar()
    print("\nDESLIGADO. O login do MV foi apagado deste computador.")
