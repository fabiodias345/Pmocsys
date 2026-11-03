"""Instalador por usuário, sem Python no computador de destino."""

import ctypes
import os
from pathlib import Path, PureWindowsPath
import subprocess
import sys
import winreg
import zipfile

import win32com.client


PROTOCOL = r'Software\Classes\pmocsys-robot'
APP_NAME = 'Robô PMOCSYS'


def extract_package(archive, destination):
    destination = destination.resolve()
    names = archive.namelist()
    if 'PMOCSYS-Robo.exe' not in names:
        raise ValueError('Pacote incompleto: executável ausente.')
    for name in names:
        windows = PureWindowsPath(name)
        resolved = (destination / name).resolve()
        if windows.is_absolute() or windows.drive or ':' in name or '..' in windows.parts or not resolved.is_relative_to(destination):
            raise ValueError('O pacote contém um caminho inválido.')
    for member in archive.infolist():
        target = destination / member.filename
        if member.is_dir():
            target.mkdir(parents=True, exist_ok=True)
            continue
        content = archive.read(member)
        if target.is_file() and target.read_bytes() == content:
            continue
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(content)


def register_application(executable, shell):
    with winreg.CreateKey(winreg.HKEY_CURRENT_USER, PROTOCOL) as key:
        winreg.SetValueEx(key, '', 0, winreg.REG_SZ, 'URL:Robô PMOCSYS')
        winreg.SetValueEx(key, 'URL Protocol', 0, winreg.REG_SZ, '')
    with winreg.CreateKey(winreg.HKEY_CURRENT_USER, PROTOCOL + r'\shell\open\command') as key:
        winreg.SetValueEx(key, '', 0, winreg.REG_SZ, f'"{executable}" "%1"')
    for special in ('Desktop', 'Programs'):
        shortcut = shell.CreateShortcut(str(Path(shell.SpecialFolders(special)) / f'{APP_NAME}.lnk'))
        shortcut.TargetPath = str(executable)
        shortcut.WorkingDirectory = str(executable.parent)
        shortcut.Description = 'Iniciar o agente local de importação UEL'
        shortcut.Save()


def install():
    if ctypes.windll.user32.MessageBoxW(None, 'Instalar o Robô PMOCSYS para este usuário?\nNão é necessário instalar Python.', APP_NAME, 0x24) != 6:
        return
    root = Path(os.environ['LOCALAPPDATA']) / 'PMOCSYS' / 'Robo'
    # The version is bundled explicitly by build.py; no credentials or project files are included.
    version = Path(__file__).with_name('agent-version.txt').read_text().strip()
    if not version or any(c not in '0123456789.' for c in version):
        raise ValueError('Versão inválida no pacote.')
    destination = root / version
    with zipfile.ZipFile(Path(__file__).with_name('agent.zip')) as archive:
        extract_package(archive, destination)
    executable = destination / 'PMOCSYS-Robo.exe'
    register_application(executable, win32com.client.Dispatch('WScript.Shell'))
    subprocess.Popen([str(executable)], cwd=destination, creationflags=subprocess.CREATE_NO_WINDOW)
    ctypes.windll.user32.MessageBoxW(None, 'Instalação concluída.\n\nNo PMOCSYS, use Iniciar robô. O atalho Robô PMOCSYS também está na Área de Trabalho e no menu Iniciar.\n\nSe um agente antigo estiver aberto, feche-o antes de iniciar a nova versão.', APP_NAME, 0x40)


if __name__ == '__main__':
    try:
        install()
    except Exception as error:
        ctypes.windll.user32.MessageBoxW(None, f'Não foi possível instalar.\nFeche o robô caso esteja aberto e tente novamente.\n\n{error}', APP_NAME, 0x10)
        sys.exit(1)
