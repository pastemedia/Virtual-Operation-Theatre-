"""Inventory the calling x64 Windows process without external utilities."""
import ctypes as c
from ctypes import wintypes as w
from pathlib import Path
import os
import sys


def modules(sofa):
    kernel = c.WinDLL("kernel32", use_last_error=True)
    enum = kernel.K32EnumProcessModules
    enum.argtypes = [w.HANDLE, c.POINTER(w.HMODULE), w.DWORD, c.POINTER(w.DWORD)]
    path = kernel.GetModuleFileNameW
    path.argtypes = [w.HMODULE, w.LPWSTR, w.DWORD]
    handles = (w.HMODULE * 2048)()
    needed = w.DWORD()
    if not enum(w.HANDLE(-1), handles, c.sizeof(handles), c.byref(needed)):
        raise c.WinError(c.get_last_error())
    if needed.value > c.sizeof(handles):
        raise RuntimeError("Module list truncated")
    names = []
    roots = [sofa, Path(sys.executable).resolve().parent, Path(os.environ["SystemRoot"]).resolve()]
    for handle in handles[:needed.value // c.sizeof(w.HMODULE)]:
        buf = c.create_unicode_buffer(32768)
        if not 0 < path(handle, buf, len(buf)) < len(buf):
            raise c.WinError(c.get_last_error())
        dll = Path(buf.value).resolve(strict=True)
        if not any(dll.is_relative_to(d) for d in roots):
            raise RuntimeError(f"Unexpected DLL path: {dll}")
        if dll.name.lower().startswith("sofa") and not dll.is_relative_to(sofa):
            raise RuntimeError(f"Foreign SOFA module: {dll}")
        names.append(str(dll))
    return sorted(names)
