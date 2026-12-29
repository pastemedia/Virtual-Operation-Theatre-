import io
import json
import os
from pathlib import Path
import sqlite3
import subprocess
import sys
import unittest
from unittest.mock import Mock

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT/"build/scripts"))
from live import Lines, Worker, validate


class ProtocolTests(unittest.TestCase):
    def test_close_after_broken_worker_pipe(self):
        worker = Worker.__new__(Worker)
        worker.proc = Mock()
        worker.proc.poll.return_value = None
        worker.proc.stdin.flush.side_effect = BrokenPipeError
        worker.proc.stdin.close.side_effect = BrokenPipeError
        worker.close()
        worker.proc.wait.assert_called_once()
        worker.proc.stdout.close.assert_called_once()

    def test_input(self):
        good = dict(id=1, action="step", session="a", axes=[-1,0,1,0,0,1])
        self.assertEqual(validate(json.dumps(good), "a", 1), ("step", good["axes"]))
        for change in (dict(id=True),dict(id=2),dict(session="b"),dict(action="pause"),
                       dict(axes=[0]*3),dict(axes=[True]*4),dict(axes=[1.01]*4),
                       dict(axes=[float("nan")]*4),dict(extra=True)):
            with self.assertRaises(ValueError):
                validate(json.dumps(good | change), "a", 1)

    def test_bounds(self):
        for data in (b"",b"partial",b"x"*2048+b"\n"):
            with self.assertRaises(ValueError):
                Lines(io.BytesIO(data)).receive(1)

    def test_worker_in_flight(self):
        worker = Worker.__new__(Worker)
        worker.role = "PULSE"
        worker.proc = subprocess.CompletedProcess([], 0)
        worker.proc.stdin = io.BytesIO()
        worker.reader = Lines(io.BytesIO(b"PULSE 1 20 72 14 114 74 0.98\n"))
        with self.assertRaises(ValueError):
            worker.collect()
        worker.submit((20,1,1))
        with self.assertRaises(ValueError):
            worker.submit((40,2,1))
        self.assertEqual(worker.collect()[:2],(1,20))
        with self.assertRaises(ValueError):
            worker.collect()

    def test_worker_reply(self):
        for line in ("SOFA 3 20 "+"0 "*38, "SOFA 1 21 "+"0 "*38, "SOFA 1 20 nan "+"0 "*37,
                     "SOFA 1 20 0 .09 "+"0 "*36, "PULSE 1 20 1 2 3 4 2"):
            worker = Worker.__new__(Worker)
            worker.role = line.split()[0]
            worker.proc = subprocess.CompletedProcess([], 0)
            worker.proc.stdin = io.BytesIO()
            worker.reader = Lines(io.BytesIO((line+"\n").encode()))
            with self.assertRaises(ValueError):
                worker.advance((20,1,1))

    @unittest.skipUnless(sys.platform == "linux" and os.getenv("OMEGA_TEST_LIVE"), "requires local engines")
    def test_paused_worker_loss(self):
        with subprocess.Popen([sys.executable,"-I","-B",ROOT/"build/scripts/live.py"],
                              stdin=subprocess.PIPE, stdout=subprocess.PIPE) as proc:
            try:
                pipe = Lines(proc.stdout)
                hello = json.loads(pipe.receive(60))
                self.assertEqual(hello["kind"], "ready")
                sid = hello["session"]
                for index, action in enumerate(("step","pause"),1):
                    request = dict(id=index,session=sid,action=action)
                    if index == 1:
                        request["axes"] = [0]*6
                    proc.stdin.write((json.dumps(request)+"\n").encode())
                    proc.stdin.flush()
                    self.assertEqual(json.loads(pipe.receive(10))["ns"], 20000000)
                children = subprocess.check_output(["ps","-o","pid=","--ppid",str(proc.pid)],text=True).split()
                self.assertEqual(len(children), 2)
                pulse, = [pid for pid in children if Path(f"/proc/{pid}/exe").resolve() == ROOT/"out/pulse/PulseWorker"]
                os.kill(int(pulse), 15)
                self.assertEqual(json.loads(pipe.receive(5))["kind"], "fault")
                self.assertEqual(proc.wait(10), 1)
                db = sqlite3.connect(ROOT/"out/live"/sid/"live.sqlite")
                try:
                    self.assertEqual(list(db.execute("SELECT status FROM attempts")), [("incomplete",)])
                    self.assertEqual(list(db.execute("SELECT ns FROM windows")), [(20000000,)])
                finally:
                    db.close()
            finally:
                if proc.poll() is None:
                    proc.kill()


class PhantomTests(unittest.TestCase):
    def test_both_tips_required_and_dwell_resets(self):
        from live import align
        for points in ([-.034,.016,.040,.016], [-.028,.016,.034,.016],
                       [.034,.016,-.034,.016], [-.034,.016,.034,.022]):
            self.assertEqual(align(points,0,9), (0,0))

    def test_pair_sequence_and_terminal_state(self):
        from live import align
        state = (0,0)
        for index, (half,y) in enumerate(((.034,.016),(.018,0),(.034,-.016))):
            points = [-half,y,half,y]
            for k in range(9):
                state = align(points,*state)
                self.assertEqual(state,(index,k+1))
            state = align(points,*state)
            self.assertEqual(state,(index+1,0))
        self.assertEqual(align([0]*4,*state),(3,0))


class ElasticPadTests(unittest.TestCase):
    def test_missing_or_corrupt_offsets(self):
        from verify_live import verify_pad
        with self.assertRaisesRegex(ValueError, "Missing deformation"):
            verify_pad([], [])
        frames = [(1,0,"[]","[-0.05,0,0.05,0]")]*100
        for values in ([0.]*33, [.001]*34, [float("nan")]*34):
            with self.assertRaises(ValueError):
                verify_pad(frames, [(1,json.dumps(values))]*100)

    def test_oversized_displacement(self):
        worker = Worker.__new__(Worker)
        worker.role = "SOFA"
        worker.proc = subprocess.CompletedProcess([],0)
        worker.proc.stdin = io.BytesIO()
        worker.reader = Lines(io.BytesIO(b"SOFA 1 20 "+b"0 "*37+b"0.013\n"))
        with self.assertRaisesRegex(ValueError, "Edge displacement"):
            worker.advance((20,1,20))

    @unittest.skipUnless(os.getenv("OMEGA_TEST_LIVE"), "requires local SOFA")
    def test_independent_loading_and_release(self):
        import tempfile
        for side in (0,1):
            # Move only one probe onto the first marker, hold it and withdraw.
            dx = 1 if side == 0 else -1
            commands = []
            for step, direction in enumerate([1]*10+[0]*20+[-1]*10+[0]*35):
                axes = [0]*4
                axes[2*side:2*side+2] = [dx*direction,direction]
                commands.append(" ".join(map(str, ["ADVANCE",2*step+1,20,*axes])))
            with tempfile.TemporaryDirectory() as folder:
                result = subprocess.run([sys.executable, "-I", "-B", ROOT/"python/mechanics/live.py",
                                         os.environ["SOFA_ROOT"]], cwd=folder, check=True,
                                        input="\n".join(commands+["STOP",""]), text=True,
                                        capture_output=True, timeout=45)
            hello,*frames = result.stdout.splitlines()
            self.assertEqual(hello, "READY 3 SOFA 1000000")
            self.assertEqual(len(frames),75)
            offsets = [list(map(float, line.split()[7:])) for line in frames]
            for data in offsets:
                self.assertEqual(len(data),34)
                self.assertLess(max(map(abs,data[17:] if side == 0 else data[:17])),1e-12)
            self.assertAlmostEqual(offsets[29][17*side+4],-dx*.008,delta=.0005)
            self.assertLess(max(map(abs,offsets[-1])),1e-6)


class TransferTests(unittest.TestCase):
    def test_pickup_release_and_regrasp(self):
        from live import Transfer
        task = Transfer()
        task.plan([0]*4,[1,1])
        self.assertEqual(task.commit(task.tips)["states"],["free","free"])
        task.tips[:2] = [-.034,.016]
        task.plan([1,0,0,0],[1,0])
        self.assertEqual(task.commit([-.0324,.016,.05,0])["states"],["held","free"])
        task.plan([0]*4,[0,0])
        drop = task.commit(task.tips)
        self.assertEqual(drop["states"],["contact","free"])
        task.plan([0]*4,[1,0])
        self.assertEqual(task.commit(task.tips)["states"],["held","free"])
        self.assertEqual(drop["beads"],[-.0324,.016,.034,.016])

    def test_crossing_and_backing_out(self):
        from live import collide, Transfer
        self.assertTrue(collide([-.02,0,.02,0],[.02,0,-.02,0],.008))
        task = Transfer()
        task.tips = [-.0045,0,.0045,0]
        self.assertEqual(task.plan([1,0,-1,0],[0,0]),[0]*4)
        self.assertTrue(task.blocked)
        self.assertEqual(task.plan([-1,0,1,0],[0,0]),[-1,0,1,0])
        self.assertFalse(task.blocked)

    def test_bead_clearance(self):
        from live import Transfer
        task = Transfer()
        task.tips = [-.0055,0,.0055,0]
        task.beads = task.tips.copy()
        self.assertEqual(task.plan([1,0,0,0],[1,1]),[0]*4)
        self.assertTrue(task.blocked)

    def test_invalid_grip(self):
        for grip in (True,2,-1,.3):
            msg = dict(id=1,session="a",action="step",axes=[0,0,0,0,grip,0])
            with self.assertRaises(ValueError):
                validate(json.dumps(msg),"a",1)
