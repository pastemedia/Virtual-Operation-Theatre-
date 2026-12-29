"""Independently compare support events with recorded load data and CSV."""
import csv
import json
import math
from pathlib import Path
import sys


def verify(a, row):
    trace = a['handLoads']
    assert 0 < len(trace) <= 600
    for n, (t, left, right) in enumerate(trace, 1):
        assert abs(t - n / 5) < 1e-8
        assert 0 <= left <= 100 * a['leftPeakIndex'] + .5
        assert 0 <= right <= 100 * a['rightPeakIndex'] + .5
    for key, field in [('leftPeakIndex', 'left_peak_index'), ('rightPeakIndex', 'right_peak_index')]:
        assert math.isfinite(a[key]) and a[key] == float(row[field])
    assert a['rightPeakIndex'] > 0
    if a.get('organ'):
        assert not row['mean_gap_mm'] and not row['supported_pairs']
        return
    assert a['supported'] and a['completed'] and a['passes'] == 8 and a['loops'] == 2
    assert a['leftPeakIndex'] == .96
    assert a['supportedPairs'] == [2]*4 and int(row['supported_pairs']) == 4
    assert .7 <= a['meanGapMM'] == float(row['mean_gap_mm']) < 7.2
    names = [e['name'] for e in a['events']]
    assert names.count('Support missed') == a['supportErrors'] == int(row['support_errors']) == 2
    accepted = [n for n in names if n != 'Support missed']
    expected = []
    for depth in [2,4,6,3]:
        bite = f'Needle pass {depth} mm'
        expected.extend(['Edge held',bite,'Supported stitch',bite])
    assert accepted == expected + ['Loop secured']*2


if __name__ == '__main__':
    root = Path(sys.argv[1])
    for name in ['support','kidney','liver','live-kidney','live-liver']:
        stats = json.loads((root/(name+'.json')).read_text())['anatomy']
        with (root/(name+'.csv')).open() as stream:
            row, = csv.DictReader(stream)
        verify(stats,row)
        print('PASS',name,'load samples and peaks agree with CSV')
        if name=='support':
            for bad in [{'meanGapMM':7.2}, {'supportedPairs':[2,2,2,3]},
                        {'events':stats['events'][1:]}, {'handLoads':[[.2,200,0]]}]:
                try:
                    verify({**stats,**bad},row)
                except AssertionError:
                    continue
                raise AssertionError('Accepted invalid support data')
            print('PASS rejected altered gap, support, event sequence and load')
