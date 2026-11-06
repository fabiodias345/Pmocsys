"""Agente local de leitura do SistemasHU, limitado a Ordens de Servico."""

from __future__ import annotations

import base64
import ctypes
from datetime import date
import io
import json
import secrets
import socket
import threading
import time
from ctypes import wintypes
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import pyautogui
import win32gui
import win32process
from PIL import ImageChops


HOST = "127.0.0.1"
PORT = 8765
AGENT_VERSION = "20261105.2"
ALLOWED_ORIGINS = {"http://localhost:4173", "http://127.0.0.1:4173", "https://pmoc.vps11788.panel.icontainer.site"}
WINDOW_SIZE = (1020, 690)
STOP = threading.Event()
UI_LOCK = threading.Lock()
SESSION_TOKEN = secrets.token_urlsafe(32)
CURRENT_INDEX = -1


class AgentHTTPServer(ThreadingHTTPServer):
    allow_reuse_address = False

    def server_bind(self):
        # Windows SO_REUSEADDR permits two agents to share one port; reject that explicitly.
        self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()


def active_window(expected: str) -> tuple[int, int, int]:
    handle = win32gui.GetForegroundWindow()
    title = win32gui.GetWindowText(handle)
    if expected not in title:
        raise RuntimeError(f"Janela ativa inesperada: {title or 'sem titulo'}")
    left, top, right, bottom = win32gui.GetWindowRect(handle)
    if right - left < WINDOW_SIZE[0] or bottom - top < WINDOW_SIZE[1]:
        raise RuntimeError("Maximize o SistemasHU antes de iniciar a automacao.")
    return max(0, left), max(0, top), right, bottom


def wait_for_foreground(target: int, timeout: float = 30) -> None:
    deadline = time.monotonic() + timeout
    while win32gui.GetForegroundWindow() != target and time.monotonic() < deadline:
        time.sleep(0.2)
    if win32gui.GetForegroundWindow() != target:
        raise RuntimeError("O Windows bloqueou a troca de janela. Traga o SistemasHU para frente e tente novamente.")


def activate_window(expected: str) -> tuple[int, int, int, int]:
    matches: list[int] = []
    def collect(handle: int, _extra: object) -> bool:
        if expected in win32gui.GetWindowText(handle):
            matches.append(handle)
        return True
    win32gui.EnumWindows(collect, None)
    if len(matches) != 1:
        raise RuntimeError(f"Esperava uma janela SistemasHU {expected}; encontrei {len(matches)}.")
    target = matches[0]
    foreground = win32gui.GetForegroundWindow()
    current_thread = ctypes.windll.kernel32.GetCurrentThreadId()
    foreground_thread, _ = win32process.GetWindowThreadProcessId(foreground)
    target_thread, _ = win32process.GetWindowThreadProcessId(target)
    user32 = ctypes.windll.user32
    message = wintypes.MSG()
    peek_message = user32.PeekMessageW
    peek_message.argtypes = [ctypes.POINTER(wintypes.MSG), wintypes.HWND, wintypes.UINT, wintypes.UINT, wintypes.UINT]
    peek_message.restype = wintypes.BOOL
    peek_message(ctypes.byref(message), None, 0, 0, 0)
    attach = user32.AttachThreadInput
    attach.argtypes = [wintypes.DWORD, wintypes.DWORD, wintypes.BOOL]
    attach.restype = wintypes.BOOL
    set_foreground = user32.SetForegroundWindow
    set_foreground.argtypes = [wintypes.HWND]
    set_foreground.restype = wintypes.BOOL
    win32gui.ShowWindow(target, 3)
    for thread in set((foreground_thread, target_thread)):
        if thread != current_thread:
            attach(current_thread, thread, True)
    set_foreground(target)
    wait_for_foreground(target)
    # Keep the input queues joined through this UI request; detaching here restores the previous foreground window.
    time.sleep(0.3)
    return active_window(expected)


def click_at(origin: tuple[int, int, int], x: int, y: int) -> None:
    pyautogui.click(origin[0] + x, origin[1] + y)


def replace_at(origin: tuple[int, int, int], x: int, y: int, value: str) -> None:
    click_at(origin, x, y)
    pyautogui.hotkey("ctrl", "a")
    pyautogui.write(value, interval=0.025)


def screenshot_data(origin: tuple[int, int, int]) -> str:
    image = pyautogui.screenshot(region=(origin[0], origin[1], WINDOW_SIZE[0], WINDOW_SIZE[1]))
    buffer = io.BytesIO()
    image.save(buffer, format="PNG")
    return base64.b64encode(buffer.getvalue()).decode("ascii")




def detail_fields_visible(image) -> bool:
    # shortcut: posições do layout 100%; recalibrar com WINDOW_SIZE em outra escala.
    boxes = ((112, 210, 158, 225), (184, 210, 218, 225), (112, 368, 150, 383))
    return all(sum(image.crop(box).convert("L").histogram()[:100]) >= 20 for box in boxes)


def detail_screenshot_data(origin, timeout: float = 15) -> str:
    deadline = time.monotonic() + timeout
    previous = None
    stable_since = None
    while time.monotonic() < deadline:
        if STOP.is_set():
            raise RuntimeError("Captura interrompida pelo administrador.")
        active_window("[SMCON02]")
        frame = pyautogui.screenshot(region=(origin[0], origin[1], *WINDOW_SIZE))
        visible = detail_fields_visible(frame)
        stable = previous is not None and sum(ImageChops.difference(frame, previous).convert("L").histogram()[20:]) <= frame.width * frame.height * 0.005
        if visible and stable:
            if stable_since is None:
                stable_since = time.monotonic()
            if time.monotonic() - stable_since >= 0.75:
                buffer = io.BytesIO()
                frame.save(buffer, format="PNG")
                return base64.b64encode(buffer.getvalue()).decode("ascii")
        else:
            stable_since = None
        previous = frame
        time.sleep(0.25)
    raise RuntimeError("A consulta não terminou de carregar número, ano e Tipo. Nenhuma imagem foi enviada à IA.")


def wait_for_results(window, previous: bytes, timeout: float = 10) -> None:
    deadline = time.monotonic() + timeout
    last = previous
    stable_since = time.monotonic()
    while time.monotonic() < deadline:
        if STOP.is_set():
            raise RuntimeError("Consulta interrompida pelo administrador.")
        current = pyautogui.screenshot(region=(window[0] + 675, window[1] + 500, 90, 22)).tobytes()
        if current != last:
            last = current
            stable_since = time.monotonic()
        if current != previous and time.monotonic() - stable_since >= 1:
            return
        time.sleep(0.25)


def wait_window(expected: str, timeout: float = 10, min_size: bool = True) -> tuple[int, int, int, int]:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        handle = win32gui.GetForegroundWindow()
        title = win32gui.GetWindowText(handle)
        if expected in title:
            left, top, right, bottom = win32gui.GetWindowRect(handle)
            if not min_size or (right - left >= WINDOW_SIZE[0] and bottom - top >= WINDOW_SIZE[1]):
                return max(0, left), max(0, top), right, bottom
        time.sleep(0.2)
    raise RuntimeError(f"A janela {expected} nao apareceu no tempo esperado.")


class Handler(BaseHTTPRequestHandler):
    def _json(self, status: int, body: dict) -> None:
        encoded = json.dumps(body).encode("utf-8")
        self.send_response(status)
        self.send_header("content-type", "application/json; charset=utf-8")
        self.send_header("content-length", str(len(encoded)))
        self.send_header("cache-control", "no-store")
        origin = self.headers.get("Origin", "")
        if origin in ALLOWED_ORIGINS:
            self.send_header("access-control-allow-origin", origin)
            self.send_header("vary", "Origin")
        self.end_headers()
        self.wfile.write(encoded)

    def _authorized(self, needs_session: bool = True) -> bool:
        origin = self.headers.get("Origin", "")
        host = self.headers.get("Host", "")
        if origin not in ALLOWED_ORIGINS or host not in {"127.0.0.1:8765", "localhost:8765"}:
            self._json(403, {"error": "origin_not_allowed"})
            return False
        if needs_session and not secrets.compare_digest(self.headers.get("X-Agent-Token", ""), SESSION_TOKEN):
            self._json(403, {"error": "agent_session_required"})
            return False
        return True

    def do_OPTIONS(self) -> None:
        origin = self.headers.get("Origin", "")
        if origin not in ALLOWED_ORIGINS:
            self._json(403, {"error": "origin_not_allowed"})
            return
        self.send_response(204)
        self.send_header("access-control-allow-origin", origin)
        self.send_header("access-control-allow-methods", "GET, POST, OPTIONS")
        self.send_header("access-control-allow-headers", "content-type, x-agent-token")
        if self.headers.get("Access-Control-Request-Private-Network") == "true":
            self.send_header("access-control-allow-private-network", "true")
        self.send_header("vary", "Origin")
        self.end_headers()

    def do_GET(self) -> None:
        if self.path != "/health" or not self._authorized(needs_session=False):
            if self.path != "/health":
                self._json(404, {"error": "not_found"})
            return
        self._json(200, {"ready": True, "version": AGENT_VERSION})

    def do_POST(self) -> None:
        global CURRENT_INDEX
        if self.path == "/session":
            if not self._authorized(needs_session=False):
                return
            self._json(200, {"token": SESSION_TOKEN})
            return
        if not self._authorized():
            return
        if self.path == "/stop":
            STOP.set()
            self._json(200, {"stopped": True})
            return
        try:
            with UI_LOCK:
                if self.path == "/start":
                    length = int(self.headers.get("Content-Length", "0"))
                    target = json.loads(self.rfile.read(length) or b"{}")
                    try:
                        date_start_text = str(target.get("dateStart", ""))
                        date_end_text = str(target.get("dateEnd", ""))
                        date_start = date.fromisoformat(date_start_text)
                        date_end = date.fromisoformat(date_end_text)
                    except ValueError:
                        self._json(400, {"error": "invalid_request_filter"})
                        return
                    if date_start.isoformat() != date_start_text or date_end.isoformat() != date_end_text or date_start > date_end or date_start.year != date_end.year:
                        self._json(400, {"error": "invalid_request_filter"})
                        return
                    STOP.clear()
                    window = activate_window("[SMCON01]")
                    # shortcut: coordenadas do layout 100% atual; recalibrar antes de usar em outra escala ou PC.
                    click_at(window, 125, 68)
                    time.sleep(0.2)
                    replace_at(window, 120, 157, "")
                    replace_at(window, 184, 157, str(date_start.year))
                    controls: list[int] = []
                    win32gui.EnumChildWindows(win32gui.GetForegroundWindow(), lambda child, _extra: (controls.append(child) or True), None)
                    situation = next((child for child in controls if win32gui.GetClassName(child) == "ComboBox"), None)
                    if situation is None:
                        raise RuntimeError("Nao consegui abrir a lista de situacoes.")
                    click_at(window, 263, 181)
                    pyautogui.press("end")
                    pyautogui.press("up", presses=9, interval=0.08)
                    if win32gui.SendMessage(situation, 0x0147, 0, 0) != 3:
                        raise RuntimeError("Nao consegui selecionar DIR. AO SETOR.")
                    win32gui.SendMessage(situation, 0x014F, 0, 0)
                    replace_at(window, 379, 181, "80")
                    click_at(window, 419, 181)
                    dialog = wait_window("Lista de", min_size=False)
                    # shortcut: 040700 is the second row in the HU execution-org list; IA verifies it before opening requests.
                    pyautogui.doubleClick(dialog[0] + 150, dialog[1] + 107, interval=0.1)
                    replace_at(window, 440, 206, "")
                    replace_at(window, 130, 206, date_start.strftime("%d/%m/%Y"))
                    replace_at(window, 235, 206, date_end.strftime("%d/%m/%Y"))
                    replace_at(window, 180, 230, "")
                    previous_total = pyautogui.screenshot(region=(window[0] + 675, window[1] + 500, 90, 22)).tobytes()
                    click_at(window, 738, 221)
                    wait_for_results(window, previous_total)
                    window = activate_window("[SMCON01]")
                    CURRENT_INDEX = -1
                    self._json(200, {"imageData": screenshot_data(window), "mediaType": "image/png", "step": "filter"})
                    return
                if self.path == "/open-first":
                    window = activate_window("[SMCON01]")
                    click_at(window, 200, 288)
                    click_at(window, 399, 68)
                    window = wait_window("[SMCON02]")
                    CURRENT_INDEX = 0
                    self._json(200, {"imageData": detail_screenshot_data(window), "mediaType": "image/png", "step": "detail"})
                    return
                if self.path == "/next":
                    window = activate_window("[SMCON02]")
                    click_at(window, 670, 68)
                    window = wait_window("[SMCON01]")
                    row = min(max(CURRENT_INDEX, 0), 10)
                    click_at(window, 200, 288 + row * 20)
                    pyautogui.press("down")
                    click_at(window, 399, 68)
                    window = wait_window("[SMCON02]")
                    CURRENT_INDEX += 1
                    self._json(200, {"imageData": detail_screenshot_data(window), "mediaType": "image/png", "step": "detail"})
                    return
                if self.path == "/finish":
                    try:
                        window = activate_window("[SMCON02]")
                        click_at(window, 670, 68)
                    except RuntimeError:
                        pass
                    self._json(200, {"finished": True})
                    return
                self._json(404, {"error": "not_found"})
        except Exception as error:  # Surface UI failures so the web flow pauses safely.
            self._json(409, {"error": "uel_window_action_failed", "message": str(error)})

    def log_message(self, _format: str, *_args: object) -> None:
        pass


if __name__ == "__main__":
    pyautogui.PAUSE = 0.2
    print(f"Agente UEL pronto em http://{HOST}:{PORT}. Deixe esta janela aberta.")
    AgentHTTPServer((HOST, PORT), Handler).serve_forever()
