"""Local Godot adapter. The native clock gates each durable two-engine window."""
import base64
from contextlib import suppress
import ctypes as ct
import json
import math
import os
from pathlib import Path
import queue
import sqlite3
import subprocess
import sys
import threading
import time
import traceback
import uuid

sys.path.insert(0, str(Path(__file__).resolve().parent))
from diagnose import (ROOT, CHANNELS, check_baseline, check_inventory, check_modules,
                      digest, require, verify_pulse, verify_runtime)

LIMIT = 2048
WIN = os.name == "nt"


# Bilateral alignment on a synthetic practice pad. Coordinates are metres.
PAIRS = ((.034,.016), (.018,0.), (.034,-.016))
RADIUS = .005
HOLD = 10


def align(points, pair, dwell):
    if pair == len(PAIRS):
        return pair, 0
    half, y = PAIRS[pair]
    if any(math.hypot(points[2*i]-x, points[2*i+1]-y) > RADIUS
           for i, x in enumerate((-half,half))):
        return pair, 0
    return (pair+1, 0) if dwell+1 == HOLD else (pair, dwell+1)


def collide(before, after, diameter):
    """Closest approach of two disks moving along linear paths in one window."""
    a = [before[i]-before[i+2] for i in range(2)]
    v = [after[i]-after[i+2]-a[i] for i in range(2)]
    norm = sum(x*x for x in v)
    t = max(0., min(1., -sum(x*y for x,y in zip(a,v))/norm)) if norm else 0.
    return math.hypot(*(x+t*y for x,y in zip(a,v))) < diameter-1e-10


class Transfer:
    """One kinematic bead per tip. A dropped bead can be picked up again."""
    def __init__(self):
        self.beads = [-.034,.016,.034,.016]
        self.tips = [-.05,0.,.05,0.]
        self.held = [False, False]
        self.blocked = False

    def plan(self, axes, grip):
        target = [max(-limit,min(limit,x+u*.0016)) for x,u,limit in
                  zip(self.tips,axes,(.1,.06,.1,.06),strict=True)]
        moving = self.beads.copy()
        for i in range(2):
            span = slice(2*i,2*i+2)
            if not grip[i]:
                self.held[i] = False
            elif math.dist(self.tips[span], self.beads[span]) <= .005+1e-10:
                self.held[i] = True
            if self.held[i]:
                moving[span] = target[span]
        self.blocked = collide(self.tips,target,.008) or collide(self.beads,moving,.010)
        if self.blocked:
            # Cancel a fresh pickup if snapping onto the tip would overlap.
            for i in range(2):
                if self.tips[2*i:2*i+2] != self.beads[2*i:2*i+2]:
                    self.held[i] = False
            return [0]*4
        return axes

    def commit(self, tips):
        self.tips = tips
        states = []
        for i, x in enumerate((-.034,.034)):
            span = slice(2*i,2*i+2)
            if self.held[i]:
                self.beads[span] = tips[span]
                states.append("held")
            elif math.dist(self.beads[span], (x,-.016)) <= .005+1e-10:
                states.append("placed")
            elif math.dist(tips[span],self.beads[span]) <= .005+1e-10:
                states.append("contact")
            else:
                states.append("free")
        return dict(beads=self.beads.copy(), states=states, blocked=self.blocked)


class Clock:
    def __init__(self, path):
        self.lib = ct.CDLL(str(path))
        self.fn = self.lib.omega_clock
        i64 = ct.c_int64
        self.fn.argtypes = [ct.c_int, i64, i64, ct.POINTER(i64), ct.POINTER(i64)]
        self.fn.restype = i64
        if WIN:
            require(self.lib.omega_supervise(), "Windows job assignment failed")

    def call(self, op, a=0, b=0):
        seq, steps = ct.c_int64(), ct.c_int64()
        tick = self.fn(op, a, b, ct.byref(seq), ct.byref(steps))
        require(tick >= 0, "Clock disagreement or invalid transition")
        return tick, seq.value, steps.value


class Lines:
    def __init__(self, stream, limit=LIMIT):
        self.limit = limit
        self.q = queue.Queue(2)
        threading.Thread(target=self.read, args=(stream,), daemon=True).start()

    def read(self, stream):
        try:
            while True:
                data = stream.readline(self.limit+1)
                if len(data) > self.limit or not data.endswith(b"\n"):
                    break
                self.q.put(data)
        finally:
            self.q.put(None)

    def receive(self, timeout):
        try:
            line = self.q.get(timeout=timeout)
        except queue.Empty:
            raise TimeoutError("Request timed out") from None
        require(line is not None, "Pipe closed or oversized frame")
        return line.decode("ascii").strip()


class Worker:
    def __init__(self, role, argv, cwd, folder):
        self.role = role
        with (folder/(role+".log")).open("wb") as log:
            self.proc = subprocess.Popen([str(a) for a in argv], cwd=cwd, stdin=subprocess.PIPE,
                stdout=subprocess.PIPE, stderr=log, creationflags=subprocess.CREATE_NO_WINDOW if WIN else 0)
        self.reader = Lines(self.proc.stdout, 8192 if role=="FEM" else LIMIT)

    def ready(self, dt):
        if self.role == "FEM":
            require(self.reader.receive(45) == "READY 4 SOFA 1000000", "FEM handshake failed")
            return
        require(self.reader.receive(45) == f"READY {3 if self.role == 'SOFA' else 1} {self.role} {dt}", f"{self.role} handshake failed")

    def advance(self, request, axes=()):
        self.submit(request, axes)
        return self.collect()

    def submit(self, request, axes=()):
        require(getattr(self, "_pending", None) is None, "Outstanding worker request")
        target, seq, count = request
        self._pending = (target, seq)
        msg = " ".join(map(str, ("ADVANCE", seq, count, *axes)))+"\n"
        self.proc.stdin.write(msg.encode("ascii"))
        self.proc.stdin.flush()

    def collect(self):
        require(getattr(self, "_pending", None) is not None, "No worker request")
        target, seq = self._pending
        response = self._decode(target, seq)
        self._pending = None
        return response

    def _decode(self, target, seq):
        reply = self.reader.receive(5).split()
        if self.role == "FEM":
            require(len(reply)==7 and reply[:3]==["FEM",str(seq),str(target)], "FEM correlation failed")
            left,right,jac=map(float,reply[3:6])
            mesh=base64.b64decode(reply[6],validate=True)
            require(0<=left<10 and 0<=right<10 and .05<jac<4 and len(mesh)==4488
                    and not any(mesh[:1122]), "Invalid FEM response")
            return seq,target,(left,right,jac,mesh)
        size = 38 if self.role == "SOFA" else (6 if self.role == "LOSS" else 5)
        require(len(reply) == size+3 and reply[0] == ("PULSE" if self.role == "LOSS" else self.role), f"Bad {self.role} reply")
        values = list(map(float, reply[3:]))
        require(all(map(math.isfinite, values)), f"Non-finite {self.role} value")
        if self.role == "SOFA":
            require(all(abs(x) <= .012 for x in values[4:]), "Edge displacement out of bounds")
            require(all(abs(x) <= bound+1e-9 for x, bound in zip(values, (.1,.06,.1,.06))), "Probe out of bounds")
        else:
            require(0 <= values[4] <= 1, "Invalid oxygen fraction")
        require(int(reply[1]) == seq and int(reply[2]) == target, f"{self.role} correlation failed")
        return int(reply[1]), int(reply[2]), values

    def close(self):
        try:
            if self.proc.poll() is None:
                self.proc.stdin.write(b"STOP\n")
                self.proc.stdin.flush()
                self.proc.wait(4)
        except (OSError, subprocess.TimeoutExpired):
            self.proc.kill()
            self.proc.wait()
        finally:
            # A dead worker can reject buffered STOP again during close.
            with suppress(BrokenPipeError):
                self.proc.stdin.close()
            self.proc.stdout.close()


def validate(line, session, index, fem=False):
    msg = json.loads(line)
    require(isinstance(msg, dict) and msg.get("session") == session and
            type(msg.get("id")) is int and msg["id"] == index, "Unexpected session or request")
    action = msg.get("action")
    require(action in ("step", "pause", "resume", "stop"), "Unsupported action")
    require(set(msg) == ({"session","id","action","axes"} if action == "step" else {"session","id","action"}),
            "Unexpected command fields")
    axes = msg.get("axes", [])
    if action == "step" and fem:
        require(isinstance(axes,list) and len(axes)==6 and
                all(type(x) in (int,float) and lo<=x<=hi for x,lo,hi in
                    zip(axes,[-56,-6,-32]*2,[56,36,32]*2)), "Invalid FEM tool positions")
    elif action == "step":
        require(isinstance(axes,list) and len(axes)==6 and all(type(x) is int and x in (0,1) for x in axes[4:]) and
                all(type(x) in (int,float) and -1 <= x <= 1 for x in axes), "Invalid input")
    return action, axes


def emit(kind, session, index, **values):
    print(json.dumps(dict(kind=kind, session=session, id=index, **values),
                     allow_nan=False, separators=(",",":")), flush=True)


def paths():
    if WIN:
        mech = ROOT/"workers/mechanics"
        phys = ROOT/"workers/physiology"
        return mech/"sofa", phys/"PulseWorker.exe", phys/"data", phys/"data/states/StandardMale.json", ROOT/"core/OmegaClock.dll"
    return (Path(os.environ["SOFA_ROOT"]), ROOT/"out/pulse/PulseWorker",
            Path(os.environ["OMEGA_DATA"]), Path(os.environ["OMEGA_BASELINE"]), ROOT/"out/pulse/OmegaClock.so")


def run(folder, session, fem=False):
    workers = []
    db = sqlite3.connect(folder/"live.sqlite")
    index = 0
    try:
        db.executescript("""
            PRAGMA journal_mode=WAL;
            PRAGMA synchronous=FULL;
            CREATE TABLE attempts(session TEXT PRIMARY KEY, status TEXT, baseline TEXT);
            PRAGMA user_version=4;
            CREATE TABLE transfer(id INTEGER PRIMARY KEY, grip TEXT, snapshot TEXT);
            CREATE TABLE deformation(id INTEGER PRIMARY KEY, offsets_m TEXT NOT NULL);
            CREATE TABLE alignment(id INTEGER PRIMARY KEY, completed INTEGER, dwell INTEGER);
            CREATE TABLE controls(id INTEGER PRIMARY KEY, ns INTEGER, action TEXT);
            CREATE TABLE windows(id INTEGER PRIMARY KEY, ns INTEGER UNIQUE, axes TEXT, positions TEXT,
                observations TEXT, sofa_ns INTEGER, pulse_ns INTEGER, latency_ms REAL);
        """)
        if fem:
            db.executescript("""PRAGMA user_version=5;
                CREATE TABLE fem(id INTEGER PRIMARY KEY, a_n REAL, b_n REAL, min_j REAL, mesh_um BLOB);""")
        db.execute("INSERT INTO attempts VALUES (?, 'incomplete', NULL)", (session,))
        db.commit()
        sofa, exe, data, state, library = paths()
        clock = Clock(library)
        python = Path(sys.executable).resolve()
        if WIN:
            os.environ["PATH"] = str(Path(os.environ["SystemRoot"])/"System32")
            config = json.loads((ROOT/"third_party.lock.json").read_text())["mechanics"]
            verify_runtime(python, sofa, config)
            verify_pulse(exe, data, state)
        check_baseline(state)
        db.execute("UPDATE attempts SET baseline=?", (digest(state),))
        db.commit()
        script=ROOT/"python/mechanics"/("fem.py" if fem else "live.py")
        mech = Worker("FEM" if fem else "SOFA", [python, "-I", "-B", script, sofa], folder, folder)
        workers.append(mech)
        phys = Worker("PULSE", [exe, "--live", state, folder/"pulse"], data, folder)
        workers.append(phys)
        mech.ready(1_000_000)
        phys.ready(20_000_000)
        if WIN:
            if fem:
                config["sofa_binaries"] += config["fem_binaries"]
            check_inventory(json.loads((folder/"mechanics.json").read_text()), python, sofa, config)
            check_modules(folder/"pulse.modules", exe.resolve(), Path(os.environ["SystemRoot"]).resolve())
        clock.call(0, 1_000_000, 20_000_000)
        reader = Lines(os.fdopen(os.dup(0), "rb", buffering=0))
        now = 0
        paused = False
        transfer = Transfer()
        pair = dwell = 0
        emit("ready", session, 0, protocol=5 if fem else 4, ns=0, channels=CHANNELS,
             pairs=PAIRS, radius=RADIUS, hold=HOLD)
        while True:
            index += 1
            deadline = time.monotonic()+300
            while True:
                try:
                    line = reader.receive(.25)
                    break
                except TimeoutError:
                    require(all(w.proc.poll() is None for w in workers), "Worker terminated")
                    require(time.monotonic() < deadline, "Session idle timeout")
            require(all(w.proc.poll() is None for w in workers), "Worker terminated")
            action, axes = validate(line, session, index, fem)
            if action == "stop":
                if paused:
                    clock.call(6)
                if now:
                    clock.call(7)
                for worker in workers:
                    worker.close()
                require(all(w.proc.returncode == 0 for w in workers), "Worker shutdown failed")
                workers.clear()
                db.execute("UPDATE attempts SET status=?", ("finished" if now else "cancelled",))
                db.commit()
                emit("stopped", session, index, ns=now)
                return 0
            if action != "step":
                paused = action == "pause"
                clock.call(5 if paused else 6)
                db.execute("INSERT INTO controls VALUES(?,?,?)", (index,now,action))
                db.commit()
                emit("paused" if paused else "running", session, index, ns=now)
                continue
            start = time.perf_counter()
            if fem:
                mid, mt, solution = mech.advance(clock.call(1),axes)
            else:
                axes, grip = axes[:4], axes[4:]
                mid, mt, points = mech.advance(clock.call(1), transfer.plan(axes, grip))
            after_mech = time.perf_counter()
            pid, pt, obs = phys.advance(clock.call(2, mid, mt))
            clock.call(3, pid, pt)
            after_phys = time.perf_counter()
            latency = (after_phys-start)*1000
            if fem:
                left,right,jac,mesh=solution
                db.execute("INSERT INTO fem VALUES(?,?,?,?,?)",(index,left,right,jac,mesh))
                points=axes
                fields=dict(force=[left,right],min_j=jac,mesh=base64.b64encode(mesh).decode())
            else:
                points, offsets = points[:4], points[4:]
                snapshot = transfer.commit(points)
                db.execute("INSERT INTO transfer VALUES(?,?,?)", (index,json.dumps(grip),json.dumps(snapshot)))
                db.execute("INSERT INTO deformation VALUES(?,?)", (index,json.dumps(offsets)))
                pair, dwell = align(points, pair, dwell)
                db.execute("INSERT INTO alignment VALUES(?,?,?)", (index,pair,dwell))
                fields=dict(xy=points,transfer=snapshot,edge=offsets,completed=pair,dwell=dwell)
            db.execute("INSERT INTO windows VALUES(?,?,?,?,?,?,?,?)",
                       (index,mt,json.dumps(axes),json.dumps(points),json.dumps(dict(zip(CHANNELS,obs))),
                        mt,pt,latency))
            db.commit()
            now = clock.call(4, 1)[0]
            finished = time.perf_counter()
            stages = [round(1000*(end-begin), 3) for begin, end in
                      ((start, after_mech), (after_mech, after_phys), (after_phys, finished))]
            emit("frame", session, index, ns=now, values=obs, stage_ms=stages, **fields,
                 elapsed_ms=round((time.perf_counter()-start)*1000,2))
    except Exception as error:
        (folder/"fault.txt").write_text(traceback.format_exc())
        try:
            emit("fault", session, index, message=str(error)[:160])
        except OSError:
            pass
        return 1
    finally:
        for worker in workers:
            worker.close()
        db.close()


if __name__ == "__main__":
    session = uuid.uuid4().hex
    base = Path(os.environ["LOCALAPPDATA"])/"Omega/VirtualOT" if WIN else ROOT/"out"
    folder = base/"live"/session
    folder.mkdir(parents=True)
    sys.exit(run(folder, session, sys.argv[1:]==["--fem"]))
