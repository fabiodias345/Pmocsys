"""Gera executável e instalador Windows. Execute com o Python do ambiente de build."""

import hashlib
from pathlib import Path
import shutil
import subprocess
import sys
import zipfile

import uel_agent


def main():
    if sys.platform != 'win32':
        raise SystemExit('Gere o instalador em Windows x64.')
    source = Path(__file__).resolve().parent
    output = source.parents[1] / 'output' / 'uel-agent'
    output.mkdir(parents=True, exist_ok=True)
    common = [sys.executable, '-m', 'PyInstaller', '--noconfirm', '--clean', '--windowed',
              '--distpath', str(output / 'dist'), '--workpath', str(output / 'build'), '--specpath', str(output)]
    subprocess.run(common + ['--onedir', '--name', 'PMOCSYS-Robo', str(source / 'desktop.py')], check=True)
    bundle = output / 'dist' / 'PMOCSYS-Robo'
    with zipfile.ZipFile(output / 'agent.zip', 'w', zipfile.ZIP_DEFLATED) as archive:
        for path in sorted(bundle.rglob('*')):
            if path.is_file():
                archive.write(path, path.relative_to(bundle).as_posix())
    (output / 'agent-version.txt').write_text(uel_agent.AGENT_VERSION)
    subprocess.run(common + ['--onefile', '--name', 'PMOCSYS-Robo-Instalar',
                            '--add-data', f'{output / "agent.zip"}:.',
                            '--add-data', f'{output / "agent-version.txt"}:.', str(source / 'installer.py')], check=True)
    installer = output / 'dist' / 'PMOCSYS-Robo-Instalar.exe'
    downloads = source.parent / 'web' / 'downloads'
    downloads.mkdir(exist_ok=True)
    shutil.copy2(installer, downloads / installer.name)
    digest = hashlib.sha256(installer.read_bytes()).hexdigest()
    (output / 'SHA256.txt').write_text(f'{digest}  {installer.name}\n')
    print(f'Instalador: {installer}\nSHA256: {digest}')


if __name__ == '__main__':
    main()
