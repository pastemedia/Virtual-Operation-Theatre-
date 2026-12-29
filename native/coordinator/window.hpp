#pragma once
#include <cstdint>
#include <numeric>
#include <stdexcept>
#include <limits>

namespace omega {
using Tick = std::int64_t;
enum class Phase { ready, running, mechanics, physiology, persisting, paused, fault, finished };
struct Request {
    Tick epoch, sequence, target, steps;
    bool operator==(const Request&) const = default;
};
class Coordinator {
    Tick mechanical, physiological, window;
    Tick epoch = 1, sequence = 0, committed = 0;
    Phase phase = Phase::ready;
    Request pending{};
    void require(bool ok) {
        if (!ok) {
            phase = Phase::fault;
            throw std::logic_error("Invalid transition or uncertain window");
        }
    }
public:
    Coordinator(Tick m, Tick p): mechanical(m), physiological(p) {
        require(m > 0 && p > 0 && m / std::gcd(m,p) <= 100000000 / p);
        window = std::lcm(m,p);
    }
    Tick time() const { return committed; }
    Phase state() const { return phase; }
    void run() {
        require(phase == Phase::ready || phase == Phase::paused);
        phase = Phase::running;
    }
    void pause() { require(phase == Phase::running); phase = Phase::paused; }
    void finish() { require(phase == Phase::running && committed > 0); phase = Phase::finished; }
    void fault() { phase = Phase::fault; }
    void reset_after_reload() {
        require(phase == Phase::fault || phase == Phase::paused || phase == Phase::finished);
        ++epoch;
        committed = sequence = 0;
        phase = Phase::ready;
    }
    Request begin() {
        require(phase == Phase::running && committed <= std::numeric_limits<Tick>::max()-window);
        phase = Phase::mechanics;
        return pending = {epoch, ++sequence, committed+window, window/mechanical};
    }
    Request mechanics_done(Request reply, Tick actual, bool quality) {
        require(phase == Phase::mechanics && pending == reply && actual == pending.target && quality);
        phase = Phase::physiology;
        return pending = {epoch, ++sequence, pending.target, window/physiological};
    }
    void physiology_done(Request reply, Tick actual, bool quality) {
        require(phase == Phase::physiology && pending == reply && actual == pending.target && quality);
        phase = Phase::persisting;
    }
    void persisted(bool ok) {
        require(phase == Phase::persisting && ok);
        committed = pending.target;
        phase = Phase::running;
    }
};
}
