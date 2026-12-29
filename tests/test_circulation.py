"""Test previous-window contact qualification without invoking either engine."""
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'build/scripts'))
from anatomy import Trial


class ContactTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.t = Trial.__new__(Trial)
        self.t.folder = Path(tmp.name)
        self.t.fem, self.t.phys = Mock(), Mock()
        self.t.contact, self.t.tick, self.t.loss = None, 0, 0
        self.t.phys.collect.return_value = (0,0,[72,12,110,70,.98,.1])

    def press(self, x=0, depth=-3, force=.03):
        self.t.fem.collect.return_value = (0,0,(.03,force,1,bytes(748*6)))
        return self.t.step(self.t.tick+1,[0,3,0,x,depth,0],1)['applied']

    def test_contact_window(self):
        self.assertEqual(self.press(),2)
        self.assertEqual(self.press(),1)
        self.assertEqual(self.press(x=10),2)
        self.assertEqual(self.press(x=10,depth=2),2)
        self.assertEqual(self.press(x=10,force=0),2)
        self.assertEqual(self.press(x=10),2)
        self.assertEqual(self.press(x=10),1)
        self.assertEqual([c.args[1][0] for c in self.t.phys.submit.call_args_list],[2,1,2,2,2,2,1])

    def test_regressing_volume(self):
        self.press()
        self.t.phys.collect.return_value = (0,0,[72,12,110,70,.98,.01])
        with self.assertRaises(ValueError):
            self.press()
        self.assertEqual(self.t.tick,1)
        self.assertEqual(len((self.t.folder/'frames.jsonl').read_text().splitlines()),1)
