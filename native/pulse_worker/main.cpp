#include "engine/PulseEngine.h"
#include "cdm/engine/SEPatientConfiguration.h"
#include "cdm/system/physiology/SEBloodChemistrySystem.h"
#include "cdm/system/physiology/SECardiovascularSystem.h"
#include "cdm/system/physiology/SERespiratorySystem.h"
#include "cdm/properties/SEScalarFrequency.h"
#include "cdm/properties/SEScalarPressure.h"
#include "cdm/properties/SEScalarTime.h"
#include "cdm/patient/actions/SEHemorrhage.h"
#include "cdm/properties/SEScalarVolumePerTime.h"
#include "cdm/properties/SEScalarVolume.h"
#include <cmath>
#include <sstream>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <stdexcept>
#include <string_view>

#ifdef _WIN32
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <psapi.h>

// Keep the capture in-process so even a very short probe records its loaded DLLs.
static void capture_modules(const std::string& output) {
    HMODULE handles[2048]{};
    DWORD bytes = 0;
    if (!K32EnumProcessModules(GetCurrentProcess(), handles, sizeof(handles), &bytes) ||
        !bytes || bytes > sizeof(handles) || bytes % sizeof(HMODULE))
        throw std::runtime_error("Incomplete in-process module inventory");
    std::ofstream modules(output + ".modules", std::ios::binary);
    modules.exceptions(std::ios::badbit | std::ios::failbit);
    for (size_t i = 0; i < bytes / sizeof(HMODULE); ++i) {
        wchar_t name[32768]{};
        const DWORD length = GetModuleFileNameW(handles[i], name, ARRAYSIZE(name));
        if (!length || length >= ARRAYSIZE(name)) throw std::runtime_error("Invalid DLL path");
        char path[4 * ARRAYSIZE(name)]{};
        if (!WideCharToMultiByte(CP_UTF8, WC_ERR_INVALID_CHARS, name, -1,
                                 path, sizeof(path), nullptr, nullptr))
            throw std::runtime_error("Module path encoding failed");
        modules << path << '\n';
    }
    modules.close();
}
#endif

// Lab authoring, live and fixed-duration diagnostics. The data root is the worker's cwd.
int main(int argc, char** argv) try {
    const bool anatomy = argc == 4 && (std::string_view(argv[1]) == "--liver" ||
                                      std::string_view(argv[1]) == "--renal");
    const bool live = anatomy || argc == 4 && std::string_view(argv[1]) == "--live";
    if (!live && argc != 3) throw std::runtime_error("PulseWorker --author state.json | state.json trace.csv");
    if (PulseBuildInformation::Version() != "4.4.1")
        throw std::runtime_error("Expected Pulse 4.4.1");
    auto engine = CreatePulseEngine();
    engine->GetLogger()->LogToConsole(false);
    const std::string log = std::string(argv[live ? 3 : 2]) + ".log";
    engine->GetLogger()->SetLogFile(log);
    if (std::string_view(argv[1]) == "--author") {
        SEPatientConfiguration config;
        config.SetPatientFile("StandardMale.json");
        if (!engine->InitializeEngine(config) || !engine->SerializeToFile(argv[2]))
            throw std::runtime_error("Synthetic baseline authoring failed");
        return 0;
    }
    if (!engine->SerializeFromFile(argv[live ? 2 : 1])) throw std::runtime_error("Baseline rejected");
    const auto& unit = TimeUnit::s;
    const double start = engine->GetSimulationTime(unit), dt = engine->GetTimeStep(unit);
    if (!std::isfinite(start) || !std::isfinite(dt) || dt <= 0)
        throw std::runtime_error("Invalid clock");
    if (live) {
        if (start != 0 || std::abs(dt - 0.020) > 1e-12)
            throw std::runtime_error("Unsupported live Pulse clock");
#ifdef _WIN32
        capture_modules(argv[3]);
#endif
        std::cout << std::setprecision(17) << (anatomy ? "READY 2 PULSE " : "READY 1 PULSE ") << std::llround(dt*1e9) << std::endl;
        char line[128];
        long long expected = 2;
        int previous = 0;
        while (std::cin.getline(line, sizeof(line))) {
            if (std::string_view(line) == "STOP") return 0;
            std::istringstream request(line);
            std::string op, extra;
            long long seq, count;
            int level = 0;
            if (!(request >> op >> seq >> count) ||
                (anatomy && (!(request >> level) || level < 0 || level > 2)) || request >> extra ||
                op != "ADVANCE" || seq != expected || count != 1)
                throw std::runtime_error("Unexpected Pulse request");
            expected += 2;
            if (level != previous) {
                SEHemorrhage leak;
                leak.SetCompartment(std::string_view(argv[1]) == "--liver" ?
                    eHemorrhage_Compartment::Liver : eHemorrhage_Compartment::LeftKidney);
                leak.SetType(eHemorrhage_Type::External);
                // Synthetic fixture levels only. No mapping to clinical severity.
                leak.GetFlowRate().SetValue(level == 2 ? 2.0 : level * 0.36, VolumePerTimeUnit::mL_Per_s);
                if (!engine->ProcessAction(leak)) throw std::runtime_error("Pulse action failed");
                previous = level;
            }
            if (!engine->AdvanceModelTime()) throw std::runtime_error("Pulse step failed");
            const double now = engine->GetSimulationTime(unit);
            auto c = engine->GetCardiovascularSystem();
            auto r = engine->GetRespiratorySystem();
            auto b = engine->GetBloodChemistrySystem();
            if (!std::isfinite(now) || !c || !r || !b) throw std::runtime_error("Invalid Pulse state");
            std::ostringstream result;
            result << std::setprecision(17) << "PULSE " << seq << ' ' << std::llround(now*1e9);
            for (auto x : {c->GetHeartRate(FrequencyUnit::Per_min),
                           r->GetRespirationRate(FrequencyUnit::Per_min),
                           c->GetSystolicArterialPressure(PressureUnit::mmHg),
                           c->GetDiastolicArterialPressure(PressureUnit::mmHg),
                           b->GetOxygenSaturation()}) {
                if (!std::isfinite(x)) throw std::runtime_error("Invalid Pulse channel");
                result << ' ' << x;
            }
            if (anatomy) {
                const double lost = c->GetTotalHemorrhagedVolume(VolumeUnit::mL);
                if (!std::isfinite(lost) || lost < 0) throw std::runtime_error("Invalid loss channel");
                result << ' ' << lost;
            }
            std::cout << result.str() << std::endl;
        }
        return 1;
    }
    std::ofstream out(argv[2]);
    out.exceptions(std::ios::badbit | std::ios::failbit);
    out << std::setprecision(17)
        << "step,engine_s,elapsed_s,dt_s,heart_per_min,resp_per_min,systolic_mmHg,diastolic_mmHg,oxygen_fraction,quality\n";
    double last = start;
    for (int i = 1; i <= 100; ++i) {
        if (!engine->AdvanceModelTime()) throw std::runtime_error("Pulse failed to advance");
        const auto now = engine->GetSimulationTime(unit);
        if (!std::isfinite(now) || now <= last) throw std::runtime_error("Clock stalled");
        last = now;
        auto c = engine->GetCardiovascularSystem();
        auto r = engine->GetRespiratorySystem();
        auto b = engine->GetBloodChemistrySystem();
        if (!c || !r || !b) throw std::runtime_error("Required system unavailable");
        out << i << ',' << now << ',' << now-start << ',' << dt;
        bool valid = true;
        for (auto x : {c->GetHeartRate(FrequencyUnit::Per_min),
                       r->GetRespirationRate(FrequencyUnit::Per_min),
                       c->GetSystolicArterialPressure(PressureUnit::mmHg),
                       c->GetDiastolicArterialPressure(PressureUnit::mmHg),
                       b->GetOxygenSaturation()}) {
            out << ',';
            if (std::isfinite(x)) out << x;
            else valid = false;
        }
        out << (valid ? ",OK\n" : ",UNAVAILABLE\n");
    }
    out.close();
#ifdef _WIN32
    capture_modules(argv[2]);
#endif
    return 0;
} catch (const std::exception& e) {
    std::cerr << e.what() << '\n';
    return 1;
}
