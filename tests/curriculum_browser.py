"""Headless 3D skills integration test with browser pointer events."""
import csv
from pathlib import Path
from playwright.sync_api import sync_playwright

out=Path('out/results55')
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True,
        args=['--disable-dev-shm-usage','--enable-unsafe-swiftshader'])
    page=browser.new_page(viewport={'width':1320,'height':960})
    page.set_default_timeout(16000)
    errors=[]
    page.on('pageerror',lambda err:errors.append(str(err)))
    page.route('**/*',lambda route:route.fulfill(path=out/'dashboard.html',content_type='text/html')
               if route.request.url=='https://omega.test/' else route.abort())
    page.goto('https://omega.test/')
    page.click('#setup summary')
    page.check('#balanced')
    page.check('#fine')
    page.click('#volume')
    f=page.frames[1]
    canvas=f.locator('canvas[data-builds]')
    rect=canvas.bounding_box()
    def move(x,y):
        page.mouse.move(rect['x']+(x+48)/96*rect['width'],rect['y']+(30-y)/60*rect['height'])
    f.eval_on_selector('#depth',"(e)=>{e.value=12;e.dispatchEvent(new Event('input'))}")
    move(0,22)
    page.mouse.down()
    move(0,-22)
    page.mouse.up()
    print(f.inner_text('#task'),f.inner_text('#guide'))
    assert 'Separate by' in f.inner_text('#task')
    for length in (11,9):
        move(12,0)
        page.mouse.down()
        page.wait_for_timeout(300)
        builds=canvas.get_attribute('data-builds')
        warps=int(canvas.get_attribute('data-warps'))
        for i in range(1,13):
            move(12+length*i/12,0)
            page.wait_for_timeout(70)
        assert ("Ease back" if length==11 else "Release") in f.inner_text("#bottom")
        assert "ms/build" in f.inner_text("#profile")
        frames=int(canvas.get_attribute('data-warps'))-warps
        print('pull',length,'mm, warps',frames,'builds',builds,canvas.get_attribute('data-builds'))
        assert frames>=2 and builds==canvas.get_attribute('data-builds')
        page.mouse.up()
        page.wait_for_timeout(400)
    page.screenshot(path=out/'balanced.png')
    page.click('#finish')
    print(page.inner_text('#details'))
    assert 'Practice goals 2/3' in page.inner_text('#details')
    page.click('#close')
    page.click('#instructor')
    with page.expect_download() as event:
        page.click('#courseCSV')
    path=out/'balanced.csv'
    event.value.save_as(path)
    with path.open() as file:
        row=next(csv.DictReader(file))
    assert row['goals_of_3']=='2' and row['grip_retries']=='1'
    assert 49<float(row['smaller_pct'])<=50 and float(row['build_ms'])>0
    assert not errors,errors
    print('PASS balanced separation, overshoot, retry and exported rubric')
    browser.close()
