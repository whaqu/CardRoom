from playwright.sync_api import sync_playwright
U='http://localhost:3222/CardRoom/'; errs=[]
with sync_playwright() as p:
    b=p.chromium.launch()
    def page():
        g=b.new_context(viewport={'width':390,'height':780},is_mobile=True,has_touch=True).new_page(); g.on('pageerror',lambda e:errs.append(str(e))); g.goto(U); g.wait_for_selector('#tut'); return g
    def auth(g,n,btn): g.fill('#nick',n); g.tap('#pin'); g.keyboard.type('2468'); assert g.input_value('#pin')=='2468'; g.click(btn); g.wait_for_selector('#logout')
    a=page(); auth(a,'지수','#signup'); f=page(); auth(f,'태현','#signup'); print('signup ok')
    a.click('#make'); a.wait_for_selector('.code'); code=a.inner_text('.code')
    f.goto(U+'?room='+code); f.wait_for_selector('#ready')
    a.wait_for_selector('.rd:not(.on)', timeout=10000); assert a.locator('#start').is_disabled(); f.click('#ready'); a.wait_for_selector('#start:not([disabled])'); a.click('#bot'); a.wait_for_timeout(600); a.click('#start')
    a.wait_for_selector('.stage.pk'); f.wait_for_selector('.stage.pk'); print('start ok')
    hands=0
    for k in range(160):
        a.wait_for_timeout(250)
        for g in (a,f):
            try:
                if g.locator('#call').count(): g.click('#call',timeout=600)
                elif g.locator('#next').count(): g.click('#next',timeout=600); hands+=1
            except Exception: pass
        if hands>=2: break
    print('hands',hands); a.screenshot(path='/tmp/shots/e2e.png')
    a2=page(); a2.fill('#nick','지수'); a2.fill('#pin','2468'); a2.click('#login'); a2.wait_for_selector('.stage.pk'); a.wait_for_selector('#nick',timeout=15000); print('takeover ok')
    a2.reload(); a2.wait_for_selector('.stage.pk'); print('reload ok')
    a2.click('#leave'); a2.click('#yes'); a2.wait_for_selector('#rank'); a2.click('#rank'); a2.wait_for_selector('.rk'); a2.screenshot(path='/tmp/shots/rank.png'); a2.click('[data-close]')
    for key in ['blackjack','doubt','color','onecard']:
        a2.click(f'[data-game={key}]'); a2.click('#solo'); a2.wait_for_selector('.table')
        for k in range(14):
            a2.wait_for_timeout(350)
            try:
                if a2.locator('[data-btn]').count(): a2.locator('[data-btn]').first.click(timeout=600)
                elif a2.locator('.hand .card:not(.no)').count() and a2.locator('#play').count():
                    a2.locator('.hand .card:not(.no)').first.click(position={'x':8,'y':20},timeout=600); a2.click('#play',timeout=600)
                    if a2.locator('#modal [data-v]').count(): a2.locator('#modal [data-v]').first.click(timeout=600)
            except Exception: pass
        print(key,'log:',a2.locator('.log').inner_text().replace('\n',' | ')[-90:])
        a2.click('#leave'); a2.click('#yes'); a2.wait_for_selector('#solo')
    print('errors',errs); b.close()
