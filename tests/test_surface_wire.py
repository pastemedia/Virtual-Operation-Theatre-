"""The full frame is the authoritative record for all transport encodings."""
import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'build/scripts'))
from anatomy import wire_frame


class SurfaceWire(unittest.TestCase):
    def test_full_and_sparse(self):
        previous = (0,)*187
        frame = dict(tick=2, um=previous, force=[0,0], pulse=[1]*6)
        self.assertEqual(json.loads(wire_frame(frame,None))['um'],list(previous))
        same = json.loads(wire_frame(frame,previous))
        self.assertEqual(same['patch'],[])
        self.assertEqual(same['base'],1)
        frame['um'] = (-32768,) + (0,)*185 + (32767,)
        sparse = json.loads(wire_frame(frame,previous))
        self.assertEqual(sparse['patch'],[0,-32768,186,32767])
        self.assertNotIn('um', sparse)
        self.assertEqual(frame['um'][0],-32768)
        frame['um'] = (1,)*187
        self.assertEqual(json.loads(wire_frame(frame,previous))['um'],[1]*187)

    def test_nonfinite(self):
        with self.assertRaises(ValueError):
            wire_frame(dict(tick=1,um=(0,)*187,force=[float('inf')]),None)
