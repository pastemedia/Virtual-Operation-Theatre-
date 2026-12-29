import sqlite3
from pathlib import Path
import tempfile
import unittest

from build.scripts.reports import history, summary


class ReportTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name)
        self.path = self.folder/('a'*32)/'live.sqlite'
        self.path.parent.mkdir()
        db = sqlite3.connect(self.path)
        self.addCleanup(db.close)
        db.executescript("""
            PRAGMA user_version=4;
            CREATE TABLE attempts(session,status);
            CREATE TABLE windows(id,ns,latency_ms);
            CREATE TABLE transfer(id,snapshot);
            INSERT INTO windows VALUES(1,20000000,4),(4,40000000,6);
            INSERT INTO transfer VALUES(1,'{}'),(4,'{"states":["placed","free"]}');
        """)
        db.execute("INSERT INTO attempts VALUES(?,'finished')", (self.path.parent.name,))
        db.commit()
        self.db = db

    def test_pause_and_resume_ids(self):
        before = self.path.read_bytes()
        row = summary(self.path)
        self.assertEqual((row['seconds'],row['worker_p95_ms'],row['placed']), (.04,6,1))
        self.assertEqual(before, self.path.read_bytes())

    def test_fem_peak_incomplete(self):
        self.db.executescript("""
            PRAGMA user_version=5;
            CREATE TABLE fem(id,a_n,b_n);
            INSERT INTO fem VALUES(1,0,.1),(4,.05,0);
            UPDATE attempts SET status='incomplete';
        """)
        row = summary(self.path)
        self.assertEqual((row['status'],row['peak_n']), ('incomplete',.1))

    def test_drift_and_unreadable_journal(self):
        self.db.executescript('UPDATE windows SET ns=10;')
        broken = self.folder/('b'*32)
        broken.mkdir()
        (broken/'live.sqlite').write_bytes(b'unreadable')
        self.assertEqual([r['status'] for r in history(self.folder)], ['unavailable']*2)
