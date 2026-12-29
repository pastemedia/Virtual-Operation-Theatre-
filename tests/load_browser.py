"""Compare sharing CPUs and reserving two for a staged Godot live check on Linux.

Run with a configured Wine environment and the staged kit directory as argument.
Each run starts two independent software renderers. Affinity changes apply only
to the new child processes and are restored before starting the engine.
"""
import os
from pathlib import Path
import subprocess
from playwright.sync_api import sync_playwright

import argparse
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('kit', type=Path)
parser.add_argument('--repeat', type=int, choices=range(1, 21), default=1)
args = parser.parse_args()
kit = args.kit.resolve()
page_path = kit / 'evidence/dashboard.html'
cpus = sorted(os.sched_getaffinity(0))
if len(cpus) < 4:
    raise SystemExit('Requires four available CPUs')
engine = [os.environ['WINELOADER'], 'ui/Godot.exe', '--headless', '--path',
          'apps/godot', 'live.tscn', '--', '--live-check']


def compare(browser_set, engine_set):
    print('Browser CPUs', browser_set, 'engine CPUs', engine_set, flush=True)
    os.sched_setaffinity(0, browser_set)
    try:
        with sync_playwright() as pw:
            os.sched_setaffinity(0, cpus)
            views = []
            errors = []
            for mode in ['liver', 'renal']:
                browser = pw.chromium.launch(executable_path='/usr/bin/chromium',
                    args=['--disable-dev-shm-usage', '--enable-unsafe-swiftshader'])
                page = browser.new_page(viewport={'width': 1320, 'height': 960})
                page.on('pageerror', lambda error: errors.append(str(error)))
                page.route('**/*', lambda route: route.fulfill(path=page_path, content_type='text/html')
                           if route.request.url == 'https://omega.test/' else route.abort())
                page.goto('https://omega.test/')
                page.click('#'+mode)
                frame = page.frames[1]
                frame.click('#room')
                frame.locator('#orbit').wait_for()
                views.append((browser, frame))

            def counts():
                return [int(frame.locator('canvas[data-renders]').first.get_attribute('data-renders'))
                        for _, frame in views]

            for trial in range(1, args.repeat+1):
                print('Trial', trial, 'of', args.repeat, flush=True)
                start = counts()
                subprocess.run(['taskset', '-c', ','.join(map(str, engine_set)), *engine],
                               cwd=kit, check=True, timeout=180)
                draws = [end - begin for end, begin in zip(counts(), start)]
                print('Theatre redraws during process', draws, flush=True)
                assert min(draws) > 0 and not errors, errors
                feeds = [int(frame.locator('canvas[data-feeds]').first.get_attribute('data-feeds'))
                         for _, frame in views]
                print('Scope renders since theatre entry', feeds, flush=True)
                assert all(0 < n < d for n,d in zip(feeds,draws))
            for browser, _ in views:
                browser.close()
    finally:
        os.sched_setaffinity(0, cpus)


compare(cpus, cpus)
compare(cpus[:2], cpus[2:4])
