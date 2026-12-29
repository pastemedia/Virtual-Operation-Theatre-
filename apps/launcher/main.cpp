#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <shlobj.h>
#include <strsafe.h>
#include <stdio.h>

struct Handle {
    HANDLE h;
    ~Handle() { if (h) CloseHandle(h); }
};

int wmain(int argc, wchar_t** argv) {
    const bool solo = argc == 2 && wcscmp(argv[1], L"--mechanics-only") == 0;
    if (argc != 1 && !solo) return 1;
    wchar_t root[2048]{}, system[1024]{}, python[2200]{}, output[3000]{}, command[26000]{};
    DWORD n = GetModuleFileNameW(nullptr, root, ARRAYSIZE(root));
    if (!n || n >= ARRAYSIZE(root)) return 2;
    wchar_t* leaf = wcsrchr(root, L'\\');
    if (!leaf) return 2;
    *leaf = 0;
    n = GetSystemDirectoryW(system, ARRAYSIZE(system));
    if (!n || n >= ARRAYSIZE(system) || !SetEnvironmentVariableW(L"PATH",system) ||
        !SetDllDirectoryW(L"") || !SetCurrentDirectoryW(root)) return 3;
    PWSTR local = nullptr;
    if (FAILED(SHGetKnownFolderPath(FOLDERID_LocalAppData, KF_FLAG_CREATE, nullptr, &local))) return 4;
    FILETIME now;
    GetSystemTimeAsFileTime(&now);
    HRESULT hr = StringCchPrintfW(output, ARRAYSIZE(output),
        L"%ls\\Omega\\VirtualOT\\diagnostics\\%08lx%08lx-%lu",
        local, now.dwHighDateTime, now.dwLowDateTime, GetCurrentProcessId());
    CoTaskMemFree(local);
    if (FAILED(hr)) return 4;
    if (FAILED(StringCchPrintfW(python, ARRAYSIZE(python),
        L"%ls\\workers\\mechanics\\python\\python.exe",root))) return 5;
    if (FAILED(StringCchPrintfW(command, ARRAYSIZE(command),
        L"\"%ls\" -I -B \"%ls\\build\\scripts\\diagnose.py\" --sofa \"%ls\\workers\\mechanics\\sofa\" "
        L"--pulse \"%ls\\workers\\physiology\\PulseWorker.exe\" --data \"%ls\\workers\\physiology\\data\" "
        L"--baseline \"%ls\\workers\\physiology\\data\\states\\StandardMale.json\" --output \"%ls\"",
        python, root, root, root, root, root, output))) return 5;

    if (solo && FAILED(StringCchCatW(command, ARRAYSIZE(command), L" --mechanics-only"))) return 5;
    wchar_t comparison[2400]{};
    if (FAILED(StringCchPrintfW(comparison, ARRAYSIZE(comparison),
        L" --reference \"%ls\\tests\\fixtures\\reference.json\" --tolerance-m 1e-12", root)) ||
        FAILED(StringCchCatW(command, ARRAYSIZE(command), comparison))) return 5;

    Handle job{CreateJobObjectW(nullptr, nullptr)};
    JOBOBJECT_EXTENDED_LIMIT_INFORMATION limits{};
    limits.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
    if (!job.h || !SetInformationJobObject(job.h, JobObjectExtendedLimitInformation,
                                          &limits, sizeof(limits))) return 6;
    STARTUPINFOW startup{};
    startup.cb = sizeof(startup);
    PROCESS_INFORMATION proc{};
    if (!CreateProcessW(python, command, nullptr, nullptr, FALSE, CREATE_SUSPENDED,
                        nullptr, root, &startup, &proc)) return 7;
    Handle process{proc.hProcess}, thread{proc.hThread};
    if (!AssignProcessToJobObject(job.h, process.h) || ResumeThread(thread.h) == DWORD(-1)) {
        TerminateProcess(process.h, 8);
        return 8;
    }
    wprintf(L"Omega Virtual OT | Diagnostic probes only\nEvidence: %ls\n", output);
    if (WaitForSingleObject(process.h, 510000) != WAIT_OBJECT_0) return 9;
    DWORD code = 10;
    if (!GetExitCodeProcess(process.h, &code)) return 10;
    return static_cast<int>(code);
}
