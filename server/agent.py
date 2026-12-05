# -*- coding: utf-8 -*-
# ============================================================
#   Assi Server Agent v2 — мост между Windows и обоями LIFE.LOG
# ============================================================
# Что добавлено к старой версии:
#   GET  /apps       — список игр/приложений лаунчера (обои опрашивают)
#   POST /add        — добавить {name, url}
#   POST /add_files  — добавить ярлыки по путям (.url / .lnk) — его зовёт SendTo
#   POST /launch     — запустить {id} или {url}
#   POST /remove     — удалить {id}
#   GET  /steam_import — импорт всех установленных Steam-игр
# Старые эндпоинты /status /start /stop /restart сохранены.
# Список хранится в launcher_apps.json рядом с этим файлом.
# ============================================================

import base64
import hashlib
import io
import json
import os
import re
import subprocess
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

# === НАСТРОЙКИ ТВОЕГО СЕРВЕРА (без изменений) ===
PORT = 8090
PROCESS_NAME = "java.exe"          # Имя процесса (например: java.exe, python.exe, node.exe)
START_CMD = r"C:\Server\start.bat" # Путь к скрипту запуска сервера
STOP_CMD = ""                      # Оставь пустым для авто-остановки по PROCESS_NAME

APPS_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "launcher_apps.json")
ICONS_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "launcher_icons.json")

STEAM_LIBRARY_FALLBACK = r"C:\Program Files (x86)\Steam\steamapps"
STEAM_CACHE = r"C:\Program Files (x86)\Steam\appcache\librarycache"

# записи Steam, которые в лаунчере не нужны (runtime/redistributables/утилиты)
JUNK_PATTERNS = [
    r"steamworks common redistributables",
    r"^proton(\s|-)experimental$",
    r"^steam linux runtime",
    r"^steamvr$",
    r"^steam audio",
    r"^wallpaper alive$",
    r"^steamworks sdk$",
    r"^steam cloud",
]

# ------------------- полки лаунчера -------------------
CATEGORIES = ("games", "apps", "utils", "inbox")

# браузеры, мессенджеры, медиа — полка apps
APPS_HINTS = [
    "chrome", "firefox", "msedge", "edge", "opera", "brave", "yandex", "vivaldi",
    "telegram", "discord", "whatsapp", "viber", "skype", "zoom", "element",
    "spotify", "steam", "epicgames", "battle.net", "gog", "thunderbird",
]
# утилиты — полка utils
UTILS_HINTS = [
    "7z", "winrar", "notepad", "code", "sublime", "terminal", "cmd", "powershell",
    "obs", "nvidia", "driver", "cpu-z", "gpuz", "hwinfo", "processhacker", "putty",
    "winscp", "filezilla", "sharex", "everything", "rufus", "ventoy", "python",
    "cheatengine", "deamon", "utorrent", "qbittorrent", "discord canary",
]


def guess_category(name, url, kind="url", args=""):
    """Полка по названию/пути: steam-игры — games, браузеры — apps, утилиты — utils, иначе inbox."""
    n = (name or "").lower()
    u = (url or "").lower()
    if u.startswith("steam://"):
        return "games"
    hay = n + " " + u
    for w in APPS_HINTS:
        if w in hay:
            return "apps"
    for w in UTILS_HINTS:
        if w in hay:
            return "utils"
    return "inbox"


def ensure_categories(apps):
    """Старым записям без category проставить её и сохранить, если что-то изменилось."""
    changed = False
    for a in apps:
        if a.get("category") not in CATEGORIES:
            a["category"] = guess_category(a.get("name"), a.get("url"), a.get("kind", "url"), a.get("args", ""))
            changed = True
    if changed:
        save_apps(apps)
    return apps



def is_junk_name(name):
    low = (name or "").strip().lower()
    for pat in JUNK_PATTERNS:
        if re.search(pat, low):
            return True
    return False


# ------------------- хранилище лаунчера -------------------

def load_apps():
    try:
        with open(APPS_FILE, "r", encoding="utf-8") as f:
            data = json.load(f)
        if isinstance(data, list):
            return ensure_categories(data)
    except Exception:
        pass
    return []


def save_apps(apps):
    try:
        with open(APPS_FILE, "w", encoding="utf-8") as f:
            json.dump(apps, f, ensure_ascii=False, indent=2)
    except Exception as e:
        print("save_apps failed:", e)


def app_id(url):
    return hashlib.md5(url.encode("utf-8")).hexdigest()[:10]


def find_app(apps, name=None, url=None):
    """Поиск по url или по имени (без регистра и лишних пробелов)."""
    nl = (name or "").strip().lower()
    for a in apps:
        if url and a.get("url") == url:
            return a
        if nl and (a.get("name") or "").strip().lower() == nl:
            return a
    return None


def add_app(name, url, kind="url", args="", category=None):
    """Вернёт (entry, created). entry=None — мусор или пустые поля."""
    if not name or not url or is_junk_name(name):
        return None, False
    apps = load_apps()
    found = find_app(apps, name=name, url=url)
    if found:
        return found, False
    cat = category if category in CATEGORIES else guess_category(name, url, kind, args)
    entry = {"id": app_id(url + name), "name": name.strip(), "url": url.strip(),
             "kind": kind, "args": args or "", "category": cat}
    apps.append(entry)
    save_apps(apps)
    return entry, True


# ------------------- иконки приложений -------------------

def load_icons():
    try:
        with open(ICONS_FILE, "r", encoding="utf-8") as f:
            data = json.load(f)
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def save_icons(icons):
    try:
        with open(ICONS_FILE, "w", encoding="utf-8") as f:
            json.dump(icons, f)
    except Exception as e:
        print("save_icons failed:", e)


def _png_b64_from_file(path, size=64):
    try:
        from PIL import Image
        im = Image.open(path).convert("RGBA")
        im.thumbnail((size, size))
        buf = io.BytesIO()
        im.save(buf, "PNG")
        return base64.b64encode(buf.getvalue()).decode("ascii")
    except Exception:
        return ""


def steam_icon_b64(url):
    """Иконка Steam-игры из локального кэша клиента."""
    m = re.search(r"rungameid/(\d+)", url or "")
    if not m:
        return ""
    appid = m.group(1)
    base = os.path.join(STEAM_CACHE, appid)
    for fn in ("logo.png", "library_600x900.jpg", "header.jpg"):
        p = os.path.join(base, fn)
        if os.path.isfile(p):
            b = _png_b64_from_file(p)
            if b:
                return b
    # запасной вариант — маленький hash.jpg (иконка 32x32 из старого кэша Steam)
    if os.path.isdir(base):
        try:
            smalls = sorted(
                (os.path.getsize(os.path.join(base, f)), os.path.join(base, f))
                for f in os.listdir(base) if f.lower().endswith(".jpg")
            )
            for size, p in smalls:
                if size < 8000:
                    b = _png_b64_from_file(p)
                    if b:
                        return b
        except Exception:
            pass
    return ""


def exe_icons_batch(pairs):
    """pairs = [(id, exe_path)] → {id: base64 png}. Один вызов PowerShell на пачку."""
    if not pairs or os.name != "nt":
        return {}
    items = ",".join(
        "@{id='%s';path='%s'}" % (str(i).replace("'", "''"), str(p).replace("'", "''"))
        for i, p in pairs
    )
    ps = (
        "Add-Type -AssemblyName System.Drawing;"
        "$res=@{};"
        "foreach($p in @(%s)){"
        " try{$i=[System.Drawing.Icon]::ExtractAssociatedIcon($p.path);"
        " if($i){$b=$i.ToBitmap();$ms=New-Object System.IO.MemoryStream;"
        "$b.Save($ms,[System.Drawing.Imaging.ImageFormat]::Png);"
        "$res[$p.id]=[Convert]::ToBase64String($ms.ToArray());$b.Dispose()}}catch{}};"
        "$res|ConvertTo-Json -Compress" % items
    )
    try:
        out = subprocess.check_output(["powershell", "-NoProfile", "-Command", ps],
                                      text=True, timeout=60)
        data = json.loads(out or "{}")
        return data if isinstance(data, dict) else {}
    except Exception as e:
        print("exe_icons_batch failed:", e)
        return {}


def with_icons(apps):
    """Дополнить список полем icon (data-uri png), кэшируя по id."""
    icons = load_icons()
    changed = False
    exe_queue = []
    for a in apps:
        key = a.get("id") or app_id(a.get("url", ""))
        if icons.get(key):
            continue
        url = a.get("url", "")
        if url.startswith("steam://rungameid/"):
            b = steam_icon_b64(url)
            icons[key] = b
            changed = True
        elif a.get("kind") == "exe" and url.lower().endswith(".exe") and os.path.isfile(url):
            exe_queue.append((key, url))
        else:
            icons[key] = ""
            changed = True
    if exe_queue:
        got = exe_icons_batch(exe_queue)
        for key, _p in exe_queue:
            icons[key] = got.get(key, "")
        changed = True
    if changed:
        save_icons(icons)
    out = []
    for a in apps:
        b = dict(a)
        key = a.get("id") or app_id(a.get("url", ""))
        b64 = icons.get(key) or ""
        if b64:
            b["icon"] = "data:image/png;base64," + b64
        out.append(b)
    return out


# ------------------- разбор ярлыков Windows -------------------

def parse_url_file(path):
    """Ярлык .url — текстовый INI, берём строку URL= (steam:// тоже там)."""
    try:
        with open(path, "r", encoding="utf-8", errors="ignore") as f:
            text = f.read()
        m = re.search(r"^URL=(.+)$", text, re.MULTILINE | re.IGNORECASE)
        if m:
            return m.group(1).strip()
    except Exception:
        pass
    return None


def resolve_lnk(path):
    """Ярлык .lnk — бинарный, цель достаём через PowerShell (COM WScript.Shell)."""
    ps = (
        "$s=(New-Object -ComObject WScript.Shell).CreateShortcut('%s');"
        "@($s.TargetPath, $s.Arguments) | ConvertTo-Json" % path.replace("'", "''")
    )
    try:
        out = subprocess.check_output(
            ["powershell", "-NoProfile", "-Command", ps],
            text=True, timeout=10
        )
        arr = json.loads(out)
        if not isinstance(arr, list):
            arr = [arr]
        target = (arr[0] or "").strip() if len(arr) > 0 else ""
        arguments = (arr[1] or "").strip() if len(arr) > 1 else ""
        return target, arguments
    except Exception as e:
        print("resolve_lnk failed for %s: %s" % (path, e))
        return None, None


def resolve_lnk_many(paths):
    """Пачка ярлыков за один вызов PowerShell. → {path: (target, args)}."""
    result = {}
    chunk = 40
    for i in range(0, len(paths), chunk):
        part = paths[i:i + chunk]
        lst = ",".join("'" + p.replace("'", "''") + "'" for p in part)
        ps = (
            "$o=@{};foreach($p in @(%s)){"
            "try{$s=(New-Object -ComObject WScript.Shell).CreateShortcut($p);"
            "$o[$p]=@($s.TargetPath,$s.Arguments)}catch{$o[$p]=@('','')}};"
            "$o|ConvertTo-Json -Compress" % lst
        )
        try:
            out = subprocess.check_output(
                ["powershell", "-NoProfile", "-Command", ps],
                text=True, timeout=120
            )
            data = json.loads(out or "{}")
            if isinstance(data, dict):
                for k, v in data.items():
                    if isinstance(v, list) and v:
                        result[k] = (str(v[0] or "").strip(), str(v[1] or "").strip() if len(v) > 1 else "")
        except Exception as e:
            print("resolve_lnk_many failed: %s" % e)
    return result


def add_resolved(name, path, target, arguments, category):
    """Добавить запись из уже разрешённого ярлыка."""
    m = re.search(r"-applaunch\s+(\d+)", arguments or "")
    if "steam.exe" in os.path.basename(target).lower() and m:
        return add_app(name, "steam://rungameid/" + m.group(1), kind="url", category=category)[0]
    return add_app(name, target, kind="exe", args=arguments or "", category=category)[0]


def add_file(path, category=None):
    """Добавить один ярлык (.url или .lnk). Возвращает добавленную запись или None."""
    if not os.path.isfile(path):
        return None
    name = os.path.splitext(os.path.basename(path))[0]
    lower = path.lower()

    if lower.endswith(".url"):
        url = parse_url_file(path)
        if url:
            return add_app(name, url, kind="url", category=category)[0]

    elif lower.endswith(".lnk"):
        target, arguments = resolve_lnk(path)
        if target:
            # Ярлык на Steam-игру (steam.exe -applaunch <id>) превращаем в URI
            m = re.search(r"-applaunch\s+(\d+)", arguments or "")
            if "steam.exe" in os.path.basename(target).lower() and m:
                return add_app(name, "steam://rungameid/" + m.group(1), kind="url", category=category)[0]
            return add_app(name, target, kind="exe", args=arguments or "", category=category)[0]
    return None


# ------------------- запуск приложений -------------------

def launch_entry(entry):
    url = entry.get("url", "")
    kind = entry.get("kind", "url")
    args = entry.get("args", "")
    if os.name == "nt":
        if kind == "exe" and url.lower().endswith(".exe") and args:
            subprocess.Popen([url] + args.split())
        else:
            os.startfile(url)  # steam://, http:// и прочие URI + .exe без аргументов
    else:
        subprocess.Popen(["xdg-open", url])


# ------------------- скан рабочего стола / меню Пуск / SendTo -------------------

def scan_shortcut_dirs():
    """Папки, где лежат ярлыки: два Desktop, два Programs, SendTo."""
    home = os.path.expanduser("~")
    appdata = os.environ.get("APPDATA", os.path.join(home, "AppData", "Roaming"))
    programdata = os.environ.get("ProgramData", r"C:\ProgramData")
    users = os.path.dirname(home)
    return [
        os.path.join(home, "Desktop"),
        os.path.join(users, "Public", "Desktop"),
        os.path.join(appdata, "Microsoft", "Windows", "Start Menu", "Programs"),
        os.path.join(programdata, "Microsoft", "Windows", "Start Menu", "Programs"),
        os.path.join(appdata, "Microsoft", "Windows", "SendTo"),
    ]


def scan_shortcuts(max_files=1500):
    """Один проход по папкам с ярлыками. Новые записи попадают в inbox.

    Разрешение .lnk идёт одной пачкой PowerShell, иначе на сотню ярлыков уходят минуты.
    Возвращает (added_names, seen_count).
    """
    known = {a.get("id") for a in load_apps()}
    added = []
    files = []
    for root in scan_shortcut_dirs():
        if not os.path.isdir(root):
            continue
        for dirpath, dirnames, filenames in os.walk(root):
            dirnames[:] = [d for d in dirnames if not d.startswith(".")]
            for fn in filenames:
                if fn.lower().endswith((".lnk", ".url")):
                    files.append(os.path.join(dirpath, fn))
                    if len(files) >= max_files:
                        break
            if len(files) >= max_files:
                break
        if len(files) >= max_files:
            break

    lnks = [p for p in files if p.lower().endswith(".lnk")]
    resolved = resolve_lnk_many(lnks) if lnks else {}
    seen_targets = set()

    for p in files:
        name = os.path.splitext(os.path.basename(p))[0]
        try:
            if p.lower().endswith(".url"):
                entry = add_file(p, category="inbox")
            else:
                target, arguments = resolved.get(p, (None, None))
                if not target:
                    continue
                key = (name.lower(), target.lower())
                if key in seen_targets:
                    continue
                seen_targets.add(key)
                entry = add_resolved(name, p, target, arguments, "inbox")
        except Exception as e:
            print("scan skip %s: %s" % (name, e))
            continue
        if entry and entry.get("id") not in known:
            known.add(entry.get("id"))
            added.append(entry.get("name", name))
    return added, len(files)


# ------------------- автоскан библиотеки Steam -------------------

def scan_steam():
    """Собрать установленные Steam-игры из appmanifest_*.acf."""
    libs = [STEAM_LIBRARY_FALLBACK]
    vdf = os.path.join(STEAM_LIBRARY_FALLBACK, "libraryfolders.vdf")
    if os.path.isfile(vdf):
        try:
            with open(vdf, "r", encoding="utf-8", errors="ignore") as f:
                for m in re.finditer(r'"path"\s+"([^"]+)"', f.read()):
                    p = m.group(1).replace("\\\\", "\\")
                    libs.append(os.path.join(p, "steamapps"))
        except Exception:
            pass
    games = []
    for lib in libs:
        if not os.path.isdir(lib):
            continue
        for fn in os.listdir(lib):
            if not fn.startswith("appmanifest_") or not fn.endswith(".acf"):
                continue
            try:
                with open(os.path.join(lib, fn), "r", encoding="utf-8", errors="ignore") as f:
                    content = f.read()
                appid = re.search(r'"appid"\s+"(\d+)"', content)
                name = re.search(r'"name"\s+"([^"]*)"', content)
                if appid:
                    games.append({
                        "id": app_id("steam://" + appid.group(1)),
                        "name": name.group(1) if name else ("App " + appid.group(1)),
                        "url": "steam://rungameid/" + appid.group(1),
                        "kind": "url",
                        "args": ""
                    })
            except Exception:
                continue
    return games


# ------------------- HTTP -------------------

class AgentHandler(BaseHTTPRequestHandler):
    def log_message(self, format, *args):
        pass

    def _send(self, code, text):
        body = text.encode("utf-8")
        self.send_response(code)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Content-Type", "text/plain; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _send_json(self, code, obj):
        self._send(code, json.dumps(obj, ensure_ascii=False))

    def _read_json(self):
        try:
            length = int(self.headers.get("Content-Length") or 0)
            raw = self.rfile.read(length) if length else b"{}"
            data = json.loads(raw.decode("utf-8"))
            return data if isinstance(data, dict) else {}
        except Exception:
            return {}

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    def do_GET(self):
        path = self.path.split("?")[0]
        query = {}
        if "?" in self.path:
            for part in self.path.split("?", 1)[1].split("&"):
                if "=" in part:
                    k, v = part.split("=", 1)
                    query[k] = v

        if path == "/ping":
            self._send_json(200, {"ok": True, "agent": "online", "version": 3})
        elif path == "/status":
            self._send_json(200, {
                "ok": True,
                "running": bool(is_running()),
                "process": PROCESS_NAME,
                "start_cmd": START_CMD,
            })
        elif path == "/start":
            start_server()
            self._send(200, "started")
        elif path == "/stop":
            stop_server()
            self._send(200, "stopped")
        elif path == "/restart":
            stop_server()
            time.sleep(1.5)
            start_server()
            self._send(200, "restarted")
        elif path == "/apps":
            apps = with_icons(load_apps())
            cat = query.get("category")
            if cat in CATEGORIES:
                apps = [a for a in apps if a.get("category") == cat]
            counts = {c: 0 for c in CATEGORIES}
            for a in load_apps():
                counts[a.get("category", "inbox")] = counts.get(a.get("category", "inbox"), 0) + 1
            self._send_json(200, {"ok": True, "apps": apps, "counts": counts})
        elif path == "/scan":
            added, seen = scan_shortcuts()
            self._send_json(200, {"ok": True, "added": added, "scanned": seen})
        elif path == "/steam_import":
            games = scan_steam()
            count = 0
            for g in games:
                entry, created = add_app(g["name"], g["url"], kind="url")
                if created:
                    count += 1
            self._send_json(200, {"ok": True, "imported": count})
        else:
            self._send(404, "unknown")

    def do_POST(self):
        if self.path == "/add":
            data = self._read_json()
            entry, _created = add_app(data.get("name", ""), data.get("url", ""),
                                      kind=data.get("kind", "url"), args=data.get("args", ""),
                                      category=data.get("category"))
            self._send_json(200, {"ok": bool(entry), "app": entry})

        elif self.path == "/set_category":
            data = self._read_json()
            cat = data.get("category")
            if cat not in CATEGORIES:
                self._send_json(400, {"ok": False, "error": "bad category"})
                return
            apps = load_apps()
            hit = None
            for a in apps:
                if a.get("id") == data.get("id"):
                    a["category"] = cat
                    hit = a
                    break
            if not hit:
                self._send_json(404, {"ok": False, "error": "app not found"})
                return
            save_apps(apps)
            self._send_json(200, {"ok": True, "app": hit})

        elif self.path == "/scan":
            added, seen = scan_shortcuts()
            self._send_json(200, {"ok": True, "added": added, "scanned": seen})

        elif self.path in ("/start", "/stop", "/restart"):
            if self.path == "/start":
                start_server()
                self._send(200, "started")
            elif self.path == "/stop":
                stop_server()
                self._send(200, "stopped")
            else:
                stop_server()
                time.sleep(1.5)
                start_server()
                self._send(200, "restarted")

        elif self.path == "/add_files":
            data = self._read_json()
            paths = data.get("paths") or []
            added, failed = [], []
            for p in paths:
                entry = add_file(p)
                if entry:
                    added.append(entry["name"])
                else:
                    failed.append(os.path.basename(str(p)))
            self._send_json(200, {"ok": True, "added": added, "failed": failed})

        elif self.path == "/launch":
            data = self._read_json()
            apps = load_apps()
            entry = None
            if data.get("id"):
                for a in apps:
                    if a.get("id") == data["id"]:
                        entry = a
                        break
            elif data.get("url"):
                entry = {"url": data["url"], "kind": data.get("kind", "url"), "args": data.get("args", "")}
            if not entry:
                self._send_json(404, {"ok": False, "error": "app not found"})
                return
            try:
                launch_entry(entry)
                self._send_json(200, {"ok": True, "launched": entry.get("name", entry["url"])})
            except Exception as e:
                self._send_json(500, {"ok": False, "error": str(e)})

        elif self.path == "/remove":
            data = self._read_json()
            apps = load_apps()
            kept = [a for a in apps if a.get("id") != data.get("id")]
            save_apps(kept)
            self._send_json(200, {"ok": len(kept) != len(apps)})

        else:
            self._send(404, "unknown")


def is_running():
    if os.name == "nt":
        out = subprocess.check_output("tasklist", shell=True).decode("cp866", errors="ignore")
        return PROCESS_NAME.lower() in out.lower()
    else:
        res = subprocess.run(["pgrep", "-f", PROCESS_NAME], stdout=subprocess.DEVNULL)
        return res.returncode == 0


def start_server():
    if not is_running():
        subprocess.Popen(START_CMD, shell=True, cwd=os.path.dirname(START_CMD) or None)


def stop_server():
    if STOP_CMD:
        subprocess.run(STOP_CMD, shell=True)
    elif os.name == "nt":
        subprocess.run("taskkill /F /IM %s" % PROCESS_NAME, shell=True)
    else:
        subprocess.run(["pkill", "-f", PROCESS_NAME])


if __name__ == "__main__":
    print("Assi Server Agent v2 listening on port %d..." % PORT)
    print("Apps store: %s" % APPS_FILE)
    ThreadingHTTPServer(("127.0.0.1", PORT), AgentHandler).serve_forever()
