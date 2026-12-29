#include "window.hpp"
#include <optional>
#ifdef _WIN32
#define API extern "C" __declspec(dllexport)
#else
#define API extern "C" __attribute__((visibility("default")))
#endif

// One coordinator instance per dedicated bridge process. Nothing crosses the
// ABI except integer fields. No C++ exceptions may escape to the pipe adapter.
using namespace omega;
static std::optional<Coordinator> clock_state;
static Request pending{};
API Tick omega_clock(int op, Tick a, Tick b, Tick* sequence, Tick* steps) noexcept {
    try {
        if (!sequence || !steps) return -1;
        if (op == 0 && !clock_state) {
            clock_state.emplace(a, b);
            clock_state->run();
            return 0;
        }
        if (!clock_state) return -1;
        auto& clock = *clock_state;
        switch (op) {
            case 1: pending = clock.begin(); break;
            case 2:
            case 3: {
                auto reply = pending;
                reply.sequence = a;
                if (op == 2) pending = clock.mechanics_done(reply, b, true);
                else clock.physiology_done(reply, b, true);
                break;
            }
            case 4: clock.persisted(a == 1); return clock.time();
            case 5: clock.pause(); return clock.time();
            case 6: clock.run(); return clock.time();
            case 7: clock.finish(); return clock.time();
            default: clock.fault(); return -1;
        }
        *sequence = pending.sequence;
        *steps = pending.steps;
        return pending.target;
    } catch (...) {
        if (clock_state) clock_state->fault();
        return -1;
    }
}

#ifdef _WIN32
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
// The adapter owns the only (non-inheritable) job handle until process exit.
API int omega_supervise() noexcept {
    static HANDLE job = CreateJobObjectW(nullptr, nullptr);
    JOBOBJECT_EXTENDED_LIMIT_INFORMATION limits{};
    limits.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
    return job && SetInformationJobObject(job, JobObjectExtendedLimitInformation, &limits, sizeof(limits))
        && AssignProcessToJobObject(job, GetCurrentProcess());
}
#endif
