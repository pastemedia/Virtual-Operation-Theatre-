"""Exercise browser-local progress with deterministic mock sessions, not trainee data."""
from pathlib import Path
import csv
from playwright.sync_api import sync_playwright

out=Path('out/results53')
def run(slot,start,duration,manual=False):
    return dict(mode='renal',slot=slot,start=1700000000000+start*1000,seconds=duration,
                ended=True,mm=[duration,20],samples=[[0]*7],
                anatomy=dict(completed=True,manual=manual,cuts=9,bleeds=0))

rows=[run('B',4,30),run('A',3,61,True),run('A',2,70),run('A',1,80)]
for item,misses in zip(rows[-2:],(0,2)):
    item['anatomy'].update(course='lavage',sectors=3,verified=1,seals=1,aimMisses=misses)
older=run('A',0,100)
older['anatomy'].update(course='lavage',sectors=3,verified=1,seals=1,aimMisses=0)
rows.append(older)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True)
    page=browser.new_page()
    page.route('**/*',lambda route:route.fulfill(path=out/'dashboard.html',content_type='text/html')
               if route.request.url=='https://omega.test/' else route.abort())
    page.goto('https://omega.test/')
    page.evaluate("runs=>localStorage.setItem('omega.practice.v1',JSON.stringify(runs))",rows)
    page.reload()
    page.click('#instructor')
    assert '-10.0 s' in page.inner_text('.comparison')
    assert 'previous median 90.0 s (2 runs) · -20.0 s vs median' in page.inner_text('.comparison')
    assert '+1.0 goals' in page.inner_text('.comparison')
    assert '-2.0 errors' in page.inner_text('.comparison')
    page.select_option('#slot','B')
    assert page.locator('.comparison').count()==0
    assert page.locator('#summary button.row').count()==1
    with page.expect_download() as event:
        page.click('#courseCSV')
    export=event.value
    with open(export.path()) as file:
        data=list(csv.DictReader(file))
    assert len(data)==1 and data[0]['slot']=='B'
    print('PASS local slot selection, same-setting comparison and filtered CSV with mock fixtures')
    scores=[run('A',n,60) for n in range(7)]
    for n,row in enumerate(scores):
        row['anatomy'].update(course='exposure',partialCuts=6-n,lostView=0,earlyCuts=0,flushTicks=25,
                              verified=1,stops=0,scopeStops=0,collisions=0,earlyEnergy=0,wrongTool=0)
    page.evaluate("runs=>localStorage.setItem('omega.practice.v1',JSON.stringify(runs))",scores)
    page.reload()
    page.click('#instructor')
    meters=page.locator('.comparison meter')
    assert meters.evaluate_all('items=>items.map(i=>i.value)')==[80,85,90,95,100]
    page.locator('.comparison').screenshot(path=out/'trend-fixture.png')
    print('PASS rolling five-score history with mock fixtures')
    browser.close()
