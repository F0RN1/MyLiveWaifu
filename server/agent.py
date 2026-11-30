import os
import subprocess
import time
from http.server import BaseHTTPRequestHandler, HTTPServer

# === НАСТРОЙКИ ТВОЕГО СЕРВЕРА ===
PORT = 8090
PROCESS_NAME = "java.exe"          # Имя процесса (например: java.exe, python.exe, node.exe)
START_CMD = r"C:\Server\start.bat" # Путь к скрипту запуска сервера
STOP_CMD = ""                      # Оставь пустым для авто-остановки по PROCESS_NAME или впиши свою команду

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
        subprocess.run(f"taskkill /F /IM {PROCESS_NAME}", shell=True)
    else:
        subprocess.run(["pkill", "-f", PROCESS_NAME])

class AgentHandler(BaseHTTPRequestHandler):
    def log_message(self, format, *args):
        pass

    def _send(self, code, text):
        self.send_response(code)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Content-Type", "text/plain; charset=utf-8")
        self.end_headers()
        self.wfile.write(text.encode("utf-8"))

    def do_GET(self):
        if self.path == "/status":
            self._send(200, "online" if is_running() else "offline")
        elif self.path == "/start":
            start_server()
            self._send(200, "started")
        elif self.path == "/stop":
            stop_server()
            self._send(200, "stopped")
        elif self.path == "/restart":
            stop_server()
            time.sleep(1.5)
            start_server()
            self._send(200, "restarted")
        else:
            self._send(404, "unknown")

if __name__ == "__main__":
    print(f"Server agent listening on port {PORT}...")
    HTTPServer(("0.0.0.0", PORT), AgentHandler).serve_forever()
