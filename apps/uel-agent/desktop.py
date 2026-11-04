"""Aplicativo Windows do agente; abrir o programa nunca inicia uma importação."""

import ctypes
import logging
import os
from pathlib import Path
import sys
import threading
import tkinter as tk
from tkinter import messagebox
import webbrowser

import win32api
import win32event
import winerror

import uel_agent as agent


PMOC_URL = 'https://pmoc.vps11788.panel.icontainer.site/ordens-servico-mockup.html'


def valid_arguments(arguments):
    return not arguments or arguments in (['pmocsys-robot://start'], ['pmocsys-robot://start/'])


def acquire_instance():
    handle = win32event.CreateMutex(None, False, 'Local\\PMOCSYS-Robo-UEL')
    if win32api.GetLastError() == winerror.ERROR_ALREADY_EXISTS:
        win32api.CloseHandle(handle)
        return None
    return handle


def notify(message):
    ctypes.windll.user32.MessageBoxW(None, message, 'Robô PMOCSYS', 0x10)


def show_application():
    try:
        server = agent.AgentHTTPServer((agent.HOST, agent.PORT), agent.Handler)
    except OSError:
        notify('A porta 8765 já está em uso. Feche o agente antigo antes de abrir este programa. Nenhum processo foi encerrado.')
        return
    agent.pyautogui.PAUSE = 0.2
    threading.Thread(target=server.serve_forever, daemon=True).start()
    root = tk.Tk()
    root.title('Robô PMOCSYS')
    root.resizable(False, False)
    tk.Label(root, text='Robô iniciado', font=('Segoe UI', 17, 'bold')).pack(padx=32, pady=(24, 8))
    tk.Label(root, text=f'Versão {agent.AGENT_VERSION} • Conectado nesta máquina', font=('Segoe UI', 10)).pack(padx=24)
    tk.Label(root, text='Antes de iniciar a importação, abra o SistemasHU\nna tela Consulta de Solicitação de Serviço.\nDepois use a importação no PMOCSYS. Você pode minimizar esta janela.', font=('Segoe UI', 10)).pack(padx=24, pady=16)
    tk.Button(root, text='Abrir PMOCSYS', command=lambda: webbrowser.open(PMOC_URL), width=26).pack(pady=(0, 10))

    def close():
        if agent.UI_LOCK.locked():
            messagebox.showwarning('Robô em uso', 'Clique em Parar no PMOCSYS e aguarde a etapa terminar antes de fechar.', parent=root)
            return
        if not messagebox.askyesno('Fechar robô', 'Fechar o robô? A importação ficará indisponível até iniciá-lo novamente.', parent=root):
            return
        agent.STOP.set()
        server.shutdown()
        server.server_close()
        root.destroy()

    tk.Button(root, text='Fechar robô', command=close, width=26).pack(pady=(0, 24))
    root.protocol('WM_DELETE_WINDOW', close)
    root.after(100, root.iconify)
    root.mainloop()


def main(arguments=None):
    if not valid_arguments(sys.argv[1:] if arguments is None else arguments):
        notify('Comando inválido. Abra pelo atalho Robô PMOCSYS ou pelo botão Iniciar robô.')
        return
    handle = acquire_instance()
    if handle is None:
        return
    try:
        show_application()
    finally:
        win32api.CloseHandle(handle)


if __name__ == '__main__':
    log_dir = Path(os.environ['LOCALAPPDATA']) / 'PMOCSYS' / 'Robo' / 'logs'
    log_dir.mkdir(parents=True, exist_ok=True)
    logging.basicConfig(filename=log_dir / 'agente.log', encoding='utf-8', level=logging.ERROR)
    try:
        main()
    except Exception:
        logging.exception('Falha ao iniciar o aplicativo')
        notify(f'Não foi possível iniciar o robô. Consulte o registro em {log_dir}.')
