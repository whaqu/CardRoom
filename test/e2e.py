from playwright.sync_api import sync_playwright
import sys
U='http://localhost:3222/CardRoom/'; errs=[]; S='/tmp/shots/'
with sync_playwright() as p:
    b=p.chromium.launch()
    def page():
        g=b.new_context(viewport={'width':390,'height':780},is_mobile=True,has_touch=True).new_page(); g.on('pageerror',lambda e:errs.append(str(e))); g.goto(U); g.wait_for_selector('#tut'); return g
    def auth(g,n,btn): g.fill('#nick',n); g.tap('#pin'); g.keyboard.type('2468'); assert g.input_value('#pin')=='2468'; g.click(btn); g.wait_for_selector('#logout')
    def box(g,q): r=g.locator(q).first.bounding_box(); return r['x']+r['width']/2, r['y']+r['height']/2
    def drag(g,q,to):
        x,y=box(g,q); X,Y=box(g,to); g.mouse.move(x,y); g.mouse.down(); g.mouse.move((x+X)/2,(y+Y)/2,steps=4); g.mouse.move(X,Y,steps=4)
    def out(g): g.click('#leave'); g.click('#yes'); g.wait_for_selector('#solo')
    a=page(); auth(a,'지수','#signup'); f=page(); auth(f,'태현','#signup')
    a.click('[data-size="3"]'); a.wait_for_timeout(200); a.screenshot(path=S+'home.png',full_page=True)
    # 1:1:1 초대방: 모자라면 시작 불가, 줄이기 가능
    a.click('#make'); a.wait_for_selector('.code'); code=a.inner_text('.code')
    f.goto(U+'?room='+code); f.wait_for_selector('#ready'); f.click('#ready'); a.wait_for_selector('.rd.on',timeout=10000)
    assert a.locator('#start').is_disabled(); a.screenshot(path=S+'lobby.png'); a.click('[data-size="2"]'); a.wait_for_selector('#start:not([disabled])')
    g=page(); auth(g,'민호','#signup'); g.fill('#code',code); g.click('#join'); g.wait_for_timeout(900); assert g.locator('#ready').count()==0; print('full room ok')
    a.click('#start'); a.wait_for_selector('.pick'); a.screenshot(path=S+'seven_pick.png')
    for q in (a,f):
        q.locator('[data-pick]').nth(0).click(); q.locator('[data-pick]').nth(1).click()
    hands=0; raised=0
    for k in range(200):
        a.wait_for_timeout(150)
        for q in (a,f):
            try:
                if q.locator('[data-pick]').count(): q.locator('[data-pick]').nth(0).click(timeout=600); q.locator('[data-pick]').nth(1).click(timeout=600)
                elif raised<2 and q.locator('#raise').count():
                    q.click('#raise',timeout=600); drag(q,'[data-chip] >> nth=2','.stage.pk'); 
                    if not raised: q.screenshot(path=S+'drag.png')
                    q.mouse.up(); drag(q,'[data-chip] >> nth=1','.stage.pk'); q.mouse.up(); q.wait_for_timeout(400)
                    if not raised: q.screenshot(path=S+'pile.png')
                    lab=q.inner_text('#confirm'); q.click('#confirm',timeout=600); raised+=1; q.wait_for_timeout(300); print('raise',lab,'| bets',q.locator('.bet').all_inner_texts())
                elif q.locator('#call').count(): q.click('#call',timeout=600)
                elif q.locator('#next').count():
                    if not hands: q.screenshot(path=S+'seven_end.png')
                    q.click('#next',timeout=600); hands+=1
            except Exception as e: print('..',str(e)[:90])
        if hands>=3: break
    print('seven hands',hands); a.evaluate("banner('플러시','AI1')"); a.wait_for_timeout(700); a.screenshot(path=S+'banner.png')
    out(a); a.click('[data-kind=poker]'); a.click('[data-size="5"]'); a.click('#solo'); a.wait_for_selector('.stage.pk'); a.wait_for_timeout(500); assert a.locator('.seat').count()==5; a.screenshot(path=S+'holdem5.png'); out(a)
    for key in ['onecard','color','doubt','blackjack']:
        a.click(f'[data-game={key}]'); a.click('[data-size="4"]'); a.click('#solo'); a.wait_for_selector('.cards-game'); thr=0
        if key!='blackjack':
            a.wait_for_timeout(300); x,y=box(a,'.wheel'); i0=a.get_attribute('.wheel .focus','data-id'); a.mouse.move(x+90,y); a.mouse.down(); a.mouse.move(x-60,y,steps=6); a.mouse.up(); a.wait_for_timeout(900); print(key,'spin',i0,'->',a.get_attribute('.wheel .focus','data-id'))
        for k in range(45):
            a.wait_for_timeout(350)
            try:
                if a.locator('#again').count(): break
                if a.locator('#modal:not([hidden]) [data-v]').count(): a.locator('#modal [data-v]').first.click(timeout=600); continue
                if key!='blackjack' and a.evaluate("!!room.view.select") and a.locator('.wheel .card:not(.no)').count():
                    a.wait_for_timeout(700)
                    if a.locator('.wheel .focus:not(.no)').count():
                        n=a.locator('.wheel .card').count(); x,y=box(a,'.wheel .focus'); a.mouse.click(x,y)
                        if key=='doubt': a.wait_for_timeout(150); a.click('#play',timeout=600)
                        a.wait_for_timeout(170); thr+=1
                        if thr==1: a.screenshot(path=S+key+'_throw.png')
                        if thr==4: a.wait_for_timeout(700); a.screenshot(path=S+key+'.png')
                        continue
                if a.locator('[data-btn]').count(): a.locator('[data-btn]').first.click(timeout=600)
            except Exception as e: print('..',str(e)[:90])
        print(key,'thrown',thr,'log:',a.locator('.log').inner_text().replace('\n',' | ')[-90:])
        if key=='blackjack': a.screenshot(path=S+'bj.png')
        out(a)
    a2=page(); auth(a2,'지수','#login'); a.wait_for_selector('#nick',timeout=20000) if False else None; a2.click('#rank'); a2.wait_for_selector('.rk'); print('rank ok')
    a2.click('[data-close]'); a2.click('#ranks'); a2.wait_for_timeout(200); a2.screenshot(path=S+'ranks.png'); a2.click('[data-close]'); a2.click('#tut'); a2.wait_for_selector('.coach')
    for k in range(40):
        a2.wait_for_timeout(120)
        q=a2.locator('.hl'); 
        if q.count(): q.first.click(timeout=800)
        else: break
    print('tutorial steps',k)
    print('errors',errs); b.close()
