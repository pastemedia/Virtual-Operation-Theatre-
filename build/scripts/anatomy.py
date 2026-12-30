"""Optional single-session loopback host. Run from the configured engine environment."""
import json
import math
import os
from pathlib import Path
import secrets
import struct
import sys
import time
from http.server import BaseHTTPRequestHandler, HTTPServer

sys.path.insert(0, str(Path(__file__).resolve().parent))
from live import (ROOT, WIN, Worker, paths, check_baseline, verify_runtime, verify_pulse,
                  check_modules, check_inventory, require)


class Trial:
    def __init__(self, mode):
        require(mode in ('liver','renal'), 'Invalid scenario')
        self.workers = []
        self.tick = 0
        self.contact = None
        self.loss = 0.0
        self.last = time.monotonic()
        parent = Path(os.environ['LOCALAPPDATA'])/'Omega/VirtualOT' if WIN else ROOT/'out'
        self.folder = parent/'anatomy'/secrets.token_hex(16)
        self.folder.mkdir(parents=True)
        sofa, exe, data, state, _ = paths()
        check_baseline(state)
        python = Path(sys.executable).resolve()
        if WIN:
            config = json.loads((ROOT/'third_party.lock.json').read_text())['mechanics']
            verify_runtime(python,sofa,config)
            verify_pulse(exe,data,state)
        try:
            self.fem = Worker('FEM',[python,'-I','-B',ROOT/'python/mechanics/fem.py',sofa],self.folder,self.folder)
            self.workers.append(self.fem)
            self.phys = Worker('LOSS',[exe,'--'+mode,state,self.folder/'pulse'],data,self.folder)
            self.workers.append(self.phys)
            self.fem.ready(1000000)
            require(self.phys.reader.receive(45)=='READY 2 PULSE 20000000','Anatomy worker required')
            if WIN:
                config['sofa_binaries'] += config['fem_binaries']
                check_inventory(json.loads((self.folder/'mechanics.json').read_text()),python,sofa,config)
                check_modules(self.folder/'pulse.modules',exe.resolve(),Path(os.environ['SystemRoot']).resolve())
            self.last = time.monotonic()
        except Exception:
            self.close()
            raise

    def step(self, tick, tips, level):
        require(tick == self.tick+1 and type(level) is int and 0 <= level <= 2,'Invalid step')
        require(len(tips)==6 and all(type(v) in (int,float) and math.isfinite(v) and abs(v)<=b
                                     for v,b in zip(tips,[48,5,30]*2)), 'Invalid tip')
        ns = tick*20000000
        # Use the preceding completed FEM window to preserve parallel dispatch.
        # A lifted or relocated tip cannot inherit compression at another site.
        requested = level
        previous = self.contact
        if requested == 1 and not (previous and previous[2] > 0.001 and tips[4] < 0
                                  and math.hypot(tips[3]-previous[0], tips[5]-previous[1]) <= 3):
            level = 2
        # Never advance another
        # tick or publish either result until both replies have been validated.
        started = time.perf_counter()
        self.fem.submit((ns,tick*2-1,20),tips)
        self.phys.submit((ns,tick*2,1),[level])
        _,_,(a,b,j,mesh) = self.fem.collect()
        mechanics = time.perf_counter()
        _,_,obs = self.phys.collect()
        finished = time.perf_counter()
        timing = dict(both_ms=round((finished-started)*1000,3),
                      remaining_pulse_ms=round((finished-mechanics)*1000,3))
        require(obs[5] >= self.loss and 0 <= obs[4] <= 1, 'Invalid Pulse observation')
        require(a >= 0 and b >= 0, 'Invalid contact force')
        self.loss = obs[5]
        self.contact = (tips[3], tips[5], b) if tips[4] < 0 else None
        top = struct.unpack_from('<561h',mesh,561*6)[1::3]
        result = dict(tick=tick,force=[a,b],minJ=j,um=top,pulse=obs,requested=requested,applied=level)
        with (self.folder/'frames.jsonl').open('a') as f:
            print(json.dumps(dict(result,level=level,tips=tips,timing=timing),allow_nan=False),file=f)
        self.tick = tick
        self.last = time.monotonic()
        return result

    def close(self):
        for worker in self.workers:
            worker.close()
        self.workers.clear()


def wire_frame(frame, previous):
    """Encode only changed surface heights when shorter than a complete frame."""
    heights = frame['um']
    if previous is not None:
        patch = [n for i, value in enumerate(heights) if value != previous[i] for n in (i,value)]
        if len(patch) < len(heights):
            compact = dict(frame, patch=patch, base=frame['tick']-1)
            del compact['um']
            data = json.dumps(compact, separators=(',',':'), allow_nan=False).encode()
            if len(data) < 2*len(heights):
                return data
    return json.dumps(frame, separators=(',',':'), allow_nan=False).encode()


class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args):
        pass

    def valid(self):
        return self.path==self.server.path and self.headers.get('Host')==self.server.host

    def send(self, data, kind='application/json'):
        self.send_response(200)
        self.send_header('Content-Type',kind)
        self.send_header('Cache-Control','no-store')
        self.send_header('Referrer-Policy','no-referrer')
        self.send_header('X-Frame-Options','DENY')
        self.send_header('Content-Length',str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if not self.valid():
            return self.send_error(404)
        html = self.server.page.replace(b"default-src 'none';",b"default-src 'none'; connect-src 'self';",1)
        self.send(html.replace(b'<html lang="en">',b'<html lang="en" data-engines="1">',1),'text/html; charset=utf-8')

    def do_POST(self):
        h = self.server
        if not self.valid() or self.headers.get('Origin')!='http://'+h.host or self.headers.get('Content-Type')!='application/json':
            return self.send_error(403)
        try:
            length = int(self.headers['Content-Length'])
            require(0<length<=1024,'Invalid length')
            body = json.loads(self.rfile.read(length))
            if body['op']=='start':
                if h.trial:
                    return self.send_error(409)
                h.trial = Trial(body['mode'])
                h.previous = None
                h.uid = secrets.token_hex(16)
                return self.send(json.dumps(dict(uid=h.uid)).encode())
            if not h.trial or body['uid']!=h.uid:
                return self.send_error(409)
            if body['op']=='stop':
                h.trial.close()
                h.trial = None
                return self.send(b'{}')
            require(body['op']=='step','Invalid operation')
            reply = h.trial.step(body['tick'],body['tips'],body['level'])
            previous = h.previous if body.get('base') == reply['tick']-1 else None
            data = wire_frame(reply, previous)
            h.previous = reply['um']
            self.send(data)
        except Exception as error:
            print('Anatomy host:',error,file=sys.stderr)
            if h.trial:
                h.trial.close()
                h.trial = None
            self.send_error(400)


if __name__=='__main__':
    page = ROOT/'evidence/dashboard.html'
    if not page.exists():
        page = ROOT/'out/results54/dashboard.html'
    with HTTPServer(('127.0.0.1',0),Handler) as host:
        host.timeout = 1
        host.page = page.read_bytes()
        host.host = '127.0.0.1:'+str(host.server_port)
        host.path = '/'+secrets.token_urlsafe(24)
        host.trial = None
        print('http://'+host.host+host.path,flush=True)
        try:
            while True:
                host.handle_request()
                if host.trial and time.monotonic()-host.trial.last>180:
                    host.trial.close()
                    host.trial = None
        except KeyboardInterrupt:
            pass
        finally:
            if host.trial:
                host.trial.close()
