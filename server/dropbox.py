# -*- coding: utf-8 -*-
"""
Assi Dropbox — невидимое окно-«приёмник» ярлыков для обоев LIFE.LOG.

ЗАЧЕМ ЭТО НУЖНО
Обои в Lively Wallpaper лежат ЗА слоем значков рабочего стола (WorkerW),
поэтому Windows физически не может бросить файл (drag&drop) в окно обоев.
Это окно — прозрачное, без рамки, поверх всего — появляется РОВНО ПОВЕРХ
АССИ, когда в терминале обоев нажимают `games`. Ярлык, «брошенный на Асси»,
на самом деле ловит это окно, а оно отправляет пути в agent.py (POST
/add_files). Дальше обои сами забирают список /apps и рисуют карточки.

ПОЧЕМУ WINFORMS, А НЕ PYWEBVIEW
WebView2 рисует через DirectComposition, поэтому ни transparent=True, ни
TransparencyKey у него не работают — окно всегда белое. Обычное окно
WinForms рисуется GDI, и цвет-ключ (маджента) даёт настоящую прозрачность
с «сквозными» кликами. Зависимость: pythonnet (идёт вместе с pywebview).

ЗАПУСК (вместе с агентом)
    pip install pythonnet
    pythonw dropbox.py

УПРАВЛЕНИЕ — локальный HTTP, ТОЛЬКО 127.0.0.1, порт 8091:
    GET /ping                 -> {"ok": true}
    GET /show?x=&y=&w=&h=     -> показать приёмник в области экрана (физ. пиксели)
    GET /hide                 -> спрятать
    GET /state                -> {"visible":..., "drops": N, "last_added":[...]}

ПОВЕДЕНИЕ
  * Окно создаётся скрытым и невидимым: пока ярлык не тащат — не мешает.
  * Когда пользователь тащит файл над зоной — появляется пунктирная рамка
    и подсказка «БРОСЬ ЯРЛЫК НА АССИ» (курсор = копирование).
  * После броска: «ПОЙМАЛА: N», пути уходят агенту, окно прячется само.
  * Если ничего не бросили — авто-скрытие через AUTOHIDE_SEC секунд.
  * Клик по зоне тоже прячет окно (защита от «залипания»).

ТРЕБОВАНИЯ: Windows 10/11, Python 3.8+, pythonnet.
"""

import json
import os
import threading
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs

import clr

clr.AddReference('System.Windows.Forms')
clr.AddReference('System.Drawing')

from System import Action  # noqa: E402
from System.Drawing import (  # noqa: E402
    Color, Font, FontStyle, Graphics, Pen, Point, Rectangle, RectangleF, Size,
    SolidBrush, StringAlignment, StringFormat,
)
from System.Drawing.Drawing2D import DashStyle  # noqa: E402
from System.Drawing.Text import TextRenderingHint  # noqa: E402
from System.Threading import ApartmentState, Thread, ThreadStart  # noqa: E402
from System.Windows.Forms import (  # noqa: E402
    Application, DragDropEffects, Form, FormBorderStyle, FormStartPosition, Timer,
)

# ---------------- НАСТРОЙКИ ----------------

HOST = "127.0.0.1"
PORT = 8091                       # свой порт, агент живёт на 8090
AGENT_ADD_FILES = "http://127.0.0.1:8090/add_files"
AUTOHIDE_SEC = 30.0               # сколько секунд зона ждёт бросок
CAUGHT_FLASH_SEC = 1.2            # сколько секунд показывать «ПОЙМАЛА»

COLOR_KEY = Color.Magenta         # цвет-ключ прозрачности
COLOR_ACCENT = Color.FromArgb(125, 211, 252)   # #7dd3fc
COLOR_OK = Color.FromArgb(74, 222, 128)        # #4ade80
COLOR_PANEL = Color.FromArgb(5, 5, 10)         # #05050a
COLOR_TEXT = Color.FromArgb(196, 232, 255)

HINT = "БРОСЬ ЯРЛЫК\nНА АССИ"

# ---------------- СОСТОЯНИЕ ----------------

_lock = threading.Lock()
_state = {
    "visible": False,
    "drops": 0,          # сколько раз сработал бросок с момента старта
    "last_added": [],    # что агент принял в последний бросок
    "last_failed": [],
}
_mode = {"name": "idle"}   # idle | drag | ok
_form = None
_gui_ready = threading.Event()
_font_hint = None
_font_big = None
_autohide = None
_flash = None


# ---------------- ОКНО ----------------

class DropForm(Form):
    def __init__(self):
        Form.__init__(self)
        self.FormBorderStyle = getattr(FormBorderStyle, 'None')
        self.TopMost = True
        self.ShowInTaskbar = False
        self.StartPosition = FormStartPosition.Manual
        self.BackColor = COLOR_KEY
        self.TransparencyKey = COLOR_KEY
        self.MinimizeBox = False
        self.MaximizeBox = False
        self.AllowDrop = True
        self.Text = "assi-dropzone"
        self.Paint += self.on_paint
        self.DragEnter += self.on_drag_enter
        self.DragLeave += self.on_drag_leave
        self.DragDrop += self.on_drag_drop
        self.MouseDown += self.on_mouse_down

    # --- рисование ---

    def on_paint(self, sender, e):
        global _font_hint, _font_big
        g = e.Graphics
        g.TextRenderingHint = TextRenderingHint.AntiAliasGridFit
        mode = _mode["name"]
        if mode == "idle":
            return  # голый цвет-ключ = полностью прозрачно

        if _font_hint is None:
            _font_hint = Font("Consolas", 12.0, FontStyle.Regular)
            _font_big = Font("Consolas", 20.0, FontStyle.Bold)

        accent = COLOR_ACCENT if mode == "drag" else COLOR_OK
        w = self.ClientSize.Width
        h = self.ClientSize.Height
        rect = Rectangle(1, 1, max(w - 3, 1), max(h - 3, 1))

        brush = SolidBrush(COLOR_PANEL)
        g.FillRectangle(brush, rect)
        brush.Dispose()

        pen = Pen(accent, 2)
        pen.DashStyle = DashStyle.Dash
        g.DrawRectangle(pen, rect)
        pen.Dispose()

        text = "ПОЙМАЛА: %d" % _state.get("caught_now", 0) if mode == "ok" else HINT
        font = _font_big if mode == "ok" else _font_hint
        fmt = StringFormat()
        fmt.Alignment = StringAlignment.Center
        fmt.LineAlignment = StringAlignment.Center
        brush = SolidBrush(Color.Cyan if mode == "ok" else COLOR_TEXT)
        rectf = RectangleF(float(rect.X), float(rect.Y), float(rect.Width), float(rect.Height))
        g.DrawString(text, font, brush, rectf, fmt)
        brush.Dispose()
        fmt.Dispose()

    def set_mode(self, name):
        _mode["name"] = name
        self.Invalidate()

    # --- drag & drop ---

    def on_drag_enter(self, sender, e):
        paths = self._file_paths(e)
        e.Effect = DragDropEffects.Copy if paths else getattr(DragDropEffects, 'None')
        if paths:
            self.set_mode("drag")

    def on_drag_leave(self, sender, e):
        self.set_mode("idle")

    def on_drag_drop(self, sender, e):
        paths = self._file_paths(e)
        e.Effect = DragDropEffects.Copy if paths else getattr(DragDropEffects, 'None')
        if not paths:
            self.set_mode("idle")
            return
        self.set_mode("ok")
        threading.Thread(target=handle_drop, args=(paths,), daemon=True).start()

    def _file_paths(self, e):
        try:
            data = e.Data.GetData("FileDrop")
            if data is None:
                return []
            return [str(p) for p in data if p]
        except Exception:
            return []

    def on_mouse_down(self, sender, e):
        # клик по зоне — защита от залипания
        if e.Button.ToString() == "Left":
            hide_window()


def _ensure_form():
    # форма живёт в GUI-потоке и создаётся там заранее
    _gui_ready.wait(15)
    return _form


def _ui(fn):
    """Выполнить fn в UI-потоке WinForms."""
    form = _ensure_form()

    def call():
        try:
            form.Invoke(Action(fn))
        except Exception:
            fn()

    threading.Thread(target=call, daemon=True).start()


# ---------------- БИЗНЕС-ЛОГИКА ----------------

def hide_window():
    def _hide():
        form = _ensure_form()
        _cancel_timers()
        form.Hide()
        form.set_mode("idle")
        with _lock:
            _state["visible"] = False
    _ui(_hide)
    return {"ok": True}


def show_window(x, y, w, h):
    if w <= 0 or h <= 0:
        return {"ok": False, "error": "bad geometry"}

    def _show():
        form = _ensure_form()
        _cancel_timers()
        form.Location = Point(int(x), int(y))
        form.Size = Size(int(w), int(h))
        form.Show()
        form.Activate()
        form.set_mode("idle")
        form.Invalidate()
        _start_autohide()
        with _lock:
            _state["visible"] = True
    _ui(_show)
    return {"ok": True}


def _start_autohide():
    global _autohide
    _cancel_autohide()
    t = Timer()
    t.Interval = int(AUTOHIDE_SEC * 1000)

    def tick(sender, e):
        _cancel_autohide()
        hide_window()

    t.Tick += tick
    t.Start()
    _autohide = t


def _cancel_autohide():
    global _autohide
    if _autohide is not None:
        try:
            _autohide.Stop()
            _autohide.Dispose()
        except Exception:
            pass
        _autohide = None


def _start_flash():
    global _flash
    _cancel_flash()
    t = Timer()
    t.Interval = int(CAUGHT_FLASH_SEC * 1000)

    def tick(sender, e):
        _cancel_flash()
        hide_window()

    t.Tick += tick
    t.Start()
    _flash = t


def _cancel_flash():
    global _flash
    if _flash is not None:
        try:
            _flash.Stop()
            _flash.Dispose()
        except Exception:
            pass
        _flash = None


def _cancel_timers():
    _cancel_autohide()
    _cancel_flash()


def handle_drop(paths):
    """Запускается в фоновом потоке после броска."""
    added, failed = [], []
    try:
        req = urllib.request.Request(
            AGENT_ADD_FILES,
            data=json.dumps({"paths": paths}).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=5) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        added = data.get("added") or []
        failed = data.get("failed") or []
    except Exception:
        failed = [os.path.basename(str(p)) for p in paths]

    with _lock:
        _state["drops"] += 1
        _state["last_added"] = added
        _state["last_failed"] = failed

    def _flash_now():
        _cancel_timers()
        _state["caught_now"] = len(added) or len(paths)
        form = _ensure_form()
        form.set_mode("ok")
        _start_flash()

    _ui(_flash_now)


# ---------------- ЛОКАЛЬНЫЙ HTTP-СЕРВЕР ----------------

class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):  # не засоряем лог pythonw
        pass

    def _send_json(self, code, obj):
        body = json.dumps(obj).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, OPTIONS")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, OPTIONS")
        self.end_headers()

    def do_GET(self):
        parsed = urlparse(self.path)
        path = parsed.path
        q = parse_qs(parsed.query)

        if path == "/ping":
            self._send_json(200, {"ok": True, "webview": True})

        elif path == "/state":
            with _lock:
                snap = dict(_state)
            snap["ok"] = True
            self._send_json(200, snap)

        elif path == "/show":
            def qn(key, default=0):
                try:
                    return int(float(q.get(key, [default])[0]))
                except Exception:
                    return default
            res = show_window(qn("x"), qn("y"), qn("w", 200), qn("h", 300))
            mode = (q.get("mode", [""])[0] or "").lower()
            if res.get("ok") and mode in ("drag", "ok"):
                _ui(lambda: _ensure_form().set_mode(mode))
            self._send_json(200 if res.get("ok") else 500, res)

        elif path == "/hide":
            self._send_json(200, hide_window())

        else:
            self._send_json(404, {"ok": False, "error": "unknown"})


def start_control_server():
    server = ThreadingHTTPServer((HOST, PORT), Handler)
    server.daemon_threads = True
    t = threading.Thread(target=server.serve_forever)
    t.daemon = True
    t.start()
    return server


# ---------------- СТАРТ ----------------

def gui_loop():
    global _form
    _form = DropForm()
    _form.Handle          # создаём handle в GUI-потоке
    _gui_ready.set()
    Application.Run()     # без главной формы: окно стартует скрытым


def main():
    # физ. пиксели в координатах окна (JS присылает CSS*devicePixelRatio)
    try:
        import ctypes
        ctypes.windll.shcore.SetProcessDpiAwareness(2)
    except Exception:
        try:
            ctypes.windll.user32.SetProcessDPIAware()
        except Exception:
            pass

    t = Thread(ThreadStart(gui_loop))
    t.SetApartmentState(ApartmentState.STA)
    t.IsBackground = True
    t.Start()

    if not _gui_ready.wait(20):
        print("[assi-dropbox] GUI не поднялся", flush=True)
        return

    start_control_server()
    print("[assi-dropbox] control server on http://%s:%d" % (HOST, PORT), flush=True)
    t.Join()


if __name__ == "__main__":
    main()
