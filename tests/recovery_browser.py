"""Test progressive release, scope interlocks and staged recovery."""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

import sys, csv
organ=sys.argv[1] if len(sys.argv)>1 else 'renal'
course=sys.argv[2] if len(sys.argv)>2 else "recovery"
out = Path('out/results55')
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium', headless=True,
        args=['--disable-dev-shm-usage', '--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport={'width':1360, 'height':1000})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.route('**/*', lambda route: route.fulfill(path=out/'dashboard.html', content_type='text/html')
               if route.request.url=='https://omega.test/' else route.abort())
    page.goto('https://omega.test/')
    page.click('#setup summary')
    page.select_option('#course',course)
    page.check('#manual')
    page.click('#'+organ)
    frame=page.frames[1]
    frame.locator('canvas[data-renders]').wait_for()
    def move(x,y):
        r=frame.locator('canvas').bounding_box()
        page.mouse.move(r['x']+r['width']*(.5+x/94),r['y']+r['height']*(.5-y/60))
    def until(condition):
        for _ in range(300):
            if frame.evaluate(condition):
                return
            page.wait_for_timeout(100)
        raise AssertionError(condition)
    def set_value(name,value):
        frame.eval_on_selector('#'+name, "(e,v)=>{e.value=v;e.dispatchEvent(new Event('input'))}",value)
    def hold(name,condition):
        frame.hover('#'+name)
        page.mouse.down()
        until(condition)
        page.mouse.up()
    set_value('insert',12)
    assert frame.input_value('#insert')=='0'
    set_value('insert',9)
    if organ=='liver':
        page.wait_for_timeout(400)
        page.screenshot(path=out/'scope.png')
    move(0,0)
    page.mouse.down()
    page.mouse.up()
    assert frame.evaluate('lab.scope[2]===9 && lab.tips[1][0]===26')
    set_value('insert',0)
    set_value('lamp',70)
    move(-12,9)
    page.mouse.down()
    move(*frame.evaluate('lab.guide'))
    page.mouse.up()
    for i,site in enumerate(frame.evaluate('lab.sites'),1):
        if course=='exposure':
            if i in (4,7):
                move(*frame.evaluate('lab.tips[0]'))
                page.mouse.down()
                move(*frame.evaluate('lab.guide'))
                page.mouse.up()
            until('lab.ready')
            if i==1:
                page.screenshot(path=out/'retraction.png')
        frame.select_option('#tool','shears')
        move(*site)
        page.mouse.down()
        if i==1:
            until('lab.sliceTicks>0')
            page.mouse.up()
            until('lab.recoil===0 && lab.stats.partialCuts===1')
            page.mouse.down()
        until(f'lab.count==={i}')
        page.mouse.up()
        print('Released',i)
        if i==(4 if organ=='renal' else 6):
            frame.select_option('#tool','bipolar')
            hold('seal','lab.stats.earlyEnergy===1')
            if course=='exposure':
                frame.select_option('#tool','suction')
                frame.hover('#flush')
                page.mouse.down()
                until('lab.stats.flushTicks>=25')
                page.screenshot(path=out/'mix.png')
                page.mouse.up()
            frame.select_option('#tool','pad')
            page.screenshot(path=out/(organ+'-leak.png'))
            hold('pressure','lab.stabilized')
            frame.select_option('#tool','bipolar')
            page.screenshot(path=out/(organ+'-seal.png'))
            hold('seal','!lab.wound')
            if course=="visibility":
                assert frame.evaluate("lab.obscured")
                page.screenshot(path=out/(organ+"-smoke.png"))
            frame.select_option('#tool','suction')
            hold('aspirate','!lab.volume && !lab.obscured')
            if course=='lavage':
                frame.click('#rinse')
                assert frame.evaluate('lab.stats.aimMisses===1')
                before=int(frame.locator('canvas').get_attribute('data-deformations'))
                for n,angle in enumerate((-30,0,30),1):
                    set_value('nozzle',angle)
                    if n==2:
                        page.screenshot(path=out/'lavage.png')
                    hold('rinse',f'lab.stats.sectors==={n}')
                assert int(frame.locator('canvas').get_attribute('data-deformations'))==before
                assert frame.evaluate('!lab.stats.verified && lab.stats.rinsePool>1.79')
                hold('aspirate','!lab.stats.rinsePool')
            if course=='recheck':
                until('lab.stats.recurrences===1')
                page.screenshot(path=out/'return.png')
                frame.select_option('#tool','pad')
                hold('pressure','lab.stabilized')
                frame.select_option('#tool','bipolar')
                hold('seal','!lab.wound')
                frame.select_option('#tool','suction')
                hold('aspirate','!lab.volume')
            until('lab.stats.verified===1')
    move(*frame.evaluate('lab.tips[0]'))
    page.mouse.down()
    page.mouse.up()
    assert frame.evaluate('lab.done')
    if course=='recheck':
        until("document.querySelector('canvas').dataset.divided==='54'")
    page.click('#finish')
    assert 'fields verified 1' in page.inner_text('#details')
    with page.expect_download() as event:
        page.click('#download')
    event.value.save_as(out/(organ+"-"+course+'.json'))
    page.click('#close')
    page.click('#instructor')
    with page.expect_download() as event:
        page.click('#courseCSV')
    path=out/(organ+"-"+course+'.csv')
    event.value.save_as(path)
    with path.open() as f:
        row=next(csv.DictReader(f))
    assert row['course']==course and row['verified_fields']=='1'
    assert row['early_energy']=='1' and row['partial_cuts']=='1' and int(row['scope_stops'])>=1
    if course=="visibility":
        assert row["goals_of_3"]=="1" and float(row["vent_s"])>0 and float(row["peak_haze"])>.9
        assert min(float(row[k]) for k in ("left_peak","right_peak"))>0
    if course=='lavage':
        assert row['goals_of_3']=='1' and row['sectors']=='3' and row['aim_misses']=='1'
        assert abs(float(row['rinse_drained'])-1.8)<1e-8 and float(row['rinse_remaining'])==0
    if course=='exposure':
        assert 0<int(row['practice_score'])<100 and float(row['flush_s'])>=.5
        assert float(row['peak_rinse_fraction'])>0 and row['rinse_remaining']=='0'
        assert abs(float(row['rinse_added'])-float(row['rinse_drained'])-float(row['rinse_spill']))<1e-7
        print('Mixed field practice score',row['practice_score'])
    if course=='recheck':
        assert row['strips_divided']=='54' and row['recurrent_leaks']=='1' and float(row['return_response_s'])>0
    assert not errors,errors
    print("PASS",course,organ,'nine releases, scope, pressure, sealing, suction, JSON and CSV')
    browser.close()
