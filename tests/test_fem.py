import base64
import io
import json
from pathlib import Path
import sys
import unittest
from types import SimpleNamespace

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'build/scripts'))
from live import Lines, Worker, validate
from verify_fem import geometry,volumes


class FEMTests(unittest.TestCase):
    def test_volume_sign_and_sum(self):
        rest,cells=geometry()
        ref=volumes(rest,cells)
        self.assertEqual(abs(ref).sum()/6,128*80*24)
        cells[0,[0,1]]=cells[0,[1,0]]
        self.assertLess((volumes(rest,cells)/ref).min(),0)

    def test_tool_bounds(self):
        for bad in (-6.1,36.1,True,float('nan')):
            msg=json.dumps(dict(session='s',id=1,action='step',axes=[0,bad,0,0,0,0]))
            with self.assertRaises(ValueError):
                validate(msg,'s',1,True)

    def reply(self,header,mesh):
        w=Worker.__new__(Worker)
        w.role='FEM'
        w.proc=SimpleNamespace(stdin=io.BytesIO())
        w.reader=Lines(io.BytesIO(header+base64.b64encode(mesh)+b'\n'),8192)
        return w.advance((20000000,1,20),[0]*6)

    def test_invalid_replies(self):
        valid=b'FEM 1 20000000 0 0 1 '
        raw=bytes(4488)
        self.assertEqual(self.reply(valid,raw)[2][3],raw)
        for line,mesh in [(valid,raw[:-1]),(valid,b'1'+raw[1:]),
                          (b'FEM 1 20000001 0 0 1 ',raw),
                          (b'FEM 1 20000000 nan 0 1 ',raw),
                          (b'FEM 1 20000000 0 0 -1 ',raw)]:
            with self.assertRaises(ValueError):
                self.reply(line,mesh)
