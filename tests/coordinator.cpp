#include "window.hpp"
#include <stdexcept>
using namespace omega;
void check(bool ok) { if(!ok) throw std::runtime_error("check failed"); }
template<class F> void rejects(F f) {
    try { f(); } catch (std::logic_error&) { return; }
    throw std::runtime_error("invalid operation accepted");
}
int main() {
    rejects([]{Coordinator bad(0,1);});
    rejects([]{Coordinator bad(100000001,1);});
    Coordinator c(3000000, 20000000);
    c.run();
    for (int i=0;i<10000;++i) {
        auto m=c.begin();
        check(m.steps==20);
        auto p=c.mechanics_done(m,m.target,true);
        check(p.steps==3);
        c.physiology_done(p,p.target,true);
        check(c.time()==m.target-60000000);
        c.persisted(true);
        check(c.time()==m.target);
    }
    c.pause(); c.run(); c.finish(); c.reset_after_reload(); c.run();
    auto stale=c.begin();
    c.fault();
    rejects([&]{c.begin();});
    c.reset_after_reload(); c.run(); c.begin();
    rejects([&]{c.mechanics_done(stale,stale.target,true);});
    for(int failure=0;failure<4;failure++) {
        c.reset_after_reload(); c.run();
        rejects([&]{
            auto m=c.begin();
            auto p=c.mechanics_done(m,m.target+(failure==0),failure!=1);
            c.physiology_done(p,p.target,failure!=2);
            c.persisted(false);
        });
        check(c.state()==Phase::fault && c.time()==0);
    }
}
