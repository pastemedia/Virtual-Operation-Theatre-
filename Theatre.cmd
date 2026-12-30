@echo off
echo Starting Omega Virtual OT 6.0 Operating Theatre (SQLite + Laparoscopic Suite)...
echo Open http://127.0.0.1:8760/ in your desktop browser. Press Ctrl+C to stop.
if exist "%~dp0workers\mechanics\python\python.exe" (
  "%~dp0workers\mechanics\python\python.exe" -I -B "%~dp0build\scripts\theatre_server.py" --port 8760
) else (
  python -B "%~dp0build\scripts\theatre_server.py" --port 8760
)
