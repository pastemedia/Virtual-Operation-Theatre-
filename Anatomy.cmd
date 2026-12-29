@echo off
echo Open the printed local link in your browser. Press Ctrl+C to stop.
"%~dp0workers\mechanics\python\python.exe" -I -B "%~dp0build\scripts\anatomy.py"
