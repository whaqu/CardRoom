# 브라우저 화면 테스트: 서버를 PORT=3111 BOT_DELAY=150 으로 띄운 뒤 실행
from playwright.sync_api import sync_playwright
U='http://localhost:3111'; O='/tmp/shots/'
import os; os.makedirs(O,exist_ok=True)
errs=[]
n=[int(__import__('time').time())%100000]
with sync_playwright() as p:
    b=p.chromium.launch()
    def signup(g):
        n[0]+=1; g.fill('#nick',f'tester{n[0]}'); g.fill('#pin','123456'); g.click('#signup'); g.wait_for_selector('#logout')
    def page(w,h,mobile=True,anon=False):
        c=b.new_context(viewport={'width':w,'height':h},device_scale_factor=2 if mobile else 1,is_mobile=mobile,has_touch=mobile)
        g=c.new_page(); g.on('pageerror',lambda e:errs.append(str(e))); g.on('console',lambda m:m.type=='error' and errs.append(m.text)); g.goto(U); g.wait_for_selector('#tut'); g.wait_for_timeout(500)
        if not anon: signup(g)
        return g
    a=page(390,780); a.screenshot(path=O+'home.png')
    # 친구 2명 + AI 5
    a.click('#make'); a.wait_for_selector('.code'); code=a.inner_text('.code')
    f=page(1280,760,False); f.fill('#code',code); f.click('#join'); f.wait_for_selector('.code')
    for i in range(6): a.click('#bot'); a.wait_for_timeout(100)
    a.screenshot(path=O+'lobby.png'); assert a.locator('#start').is_disabled(); f.click('#ready'); a.wait_for_selector('#start:not([disabled])'); a.click('#start')
    def play(g,n=1):
        for _ in range(n):
            if g.locator('#call').count(): g.click('#call'); return True
            if g.locator('#next').count(): g.click('#next'); return True
        return False
    shot=set()
    for k in range(120):
        a.wait_for_timeout(200)
        if a.locator('#raise').count() and 'r' not in shot and a.locator('.board .card').count()>=3:
            a.click('#raise'); a.wait_for_timeout(500); a.screenshot(path=O+'poker8_raise.png'); f.screenshot(path=O+'poker8_pc.png'); a.click('#raise'); shot.add('r')
        if a.locator('.win-note').count() and 'w' not in shot and a.locator('.board .card').count()==5:
            a.wait_for_timeout(500); a.screenshot(path=O+'poker8_show.png'); shot.add('w')
        if len(shot)==2: break
        play(a); play(f)
    print('poker shots',shot)
    # 튜토리얼 끝까지
    t=page(360,640,anon=True); t.click('#tut'); 
    for k in range(8):
        t.wait_for_timeout(450)
        if k in (2,6): t.screenshot(path=O+f'tut{k}.png')
        t.locator('.hl').first.click()
    t.wait_for_selector('#tut'); t.click('#ranks'); t.wait_for_timeout(300); t.screenshot(path=O+'ranks.png')
    for key in ['blackjack','doubt','color','onecard']:
        g=page(390,780); g.click(f'[data-game={key}]'); g.click('#solo'); g.wait_for_selector('.table')
        for k in range(15):
            g.wait_for_timeout(250)
            try:
                if g.locator('[data-btn]').count(): g.locator('[data-btn]').first.click(timeout=800)
                elif g.locator('.hand .card:not(.no)').count() and g.locator('#play').count():
                    g.locator('.hand .card:not(.no)').first.click(position={'x':8,'y':20},timeout=800); g.click('#play',timeout=800)
                    if g.locator('#modal [data-v]').count(): g.locator('#modal [data-v]').first.click(timeout=800)
            except Exception as e: pass  # 화면이 바뀌며 버튼이 사라진 경우
        g.screenshot(path=O+key+'.png')
    b.close()
print('errors',errs)
