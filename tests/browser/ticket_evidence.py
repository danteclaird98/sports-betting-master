"""Real browser, isolated databases and synthetic evidence; no providers or production."""
import base64
import json
import os
from pathlib import Path
import socket
import subprocess
import tempfile
import time
from urllib.request import urlopen
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[2]
PNG = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=')
def port():
    with socket.socket() as sock:
        sock.bind(('127.0.0.1',0))
        return sock.getsockname()[1]
with tempfile.TemporaryDirectory(prefix='ticket-browser-') as temp:
    public, private = port(), port()
    while private == public: private = port()
    env={key:value for key,value in os.environ.items() if key in ('PATH','TMPDIR','SYSTEMROOT')}
    env.update(HOST='127.0.0.1',PORT=str(public),FUSION_INTERNAL_PORT=str(private),EDGEBOARD_DB=str(Path(temp)/'edgeboard.sqlite3'),EDGEFUSION_DB=str(Path(temp)/'fusion.sqlite3'))
    child=subprocess.Popen(['node','dist/server.mjs'],cwd=ROOT,env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    try:
        base=f'http://127.0.0.1:{public}'
        for _ in range(100):
            try:
                with urlopen(base+'/health',timeout=1) as response:
                    if response.status == 200: break
            except OSError: time.sleep(.1)
        else: raise AssertionError('Isolated gateway did not become ready')
        with sync_playwright() as playwright:
            browser=playwright.chromium.launch(headless=True)
            page=browser.new_page(viewport={'width':1440,'height':1050})
            failures=[]
            page.on('pageerror',lambda error:failures.append(str(error)))
            page.goto(base+'/edgeboard/#tickets')
            expect(page.get_by_role('heading',name='Ticket evidence',exact=True)).to_be_visible()
            page.get_by_label('venue',exact=True).fill('')
            page.get_by_label('participant',exact=True).fill('Synthetic Home')
            page.get_by_label('event',exact=True).fill('Synthetic fixture')
            page.get_by_label('market',exact=True).fill('spread')
            page.get_by_label('side',exact=True).fill('Home')
            page.get_by_label('line',exact=True).fill('0')
            page.get_by_label('period',exact=True).fill('Full game')
            page.get_by_label('Screenshot (optional, 300 KiB maximum)',exact=True).set_input_files({'name':'qa-ticket.png','mimeType':'image/png','buffer':PNG})
            expect(page.get_by_alt_text('Selected ticket screenshot',exact=True)).to_be_visible()
            reviewed=page.get_by_role('checkbox',name='I reviewed the transcription;',exact=False)
            reviewed.check()
            page.get_by_role('button',name='Save private evidence',exact=True).click()
            expect(page.get_by_role('status')).to_contain_text('Venue')
            expect(page.get_by_label('venue',exact=True)).to_be_enabled()
            page.get_by_label('venue',exact=True).fill('Synthetic QA')
            page.get_by_label('Mode',exact=True).select_option('paper')
            expect(reviewed).not_to_be_checked()
            reviewed.check()
            # The save commits, but the acknowledgement is deliberately lost.
            posts=[]
            def lose_reply(route):
                if route.request.method=='POST':
                    posts.append(route.request.post_data_json['requestId'])
                    response=route.fetch()
                    assert response.status==200
                    return route.fulfill(status=503,json={'error':'Synthetic acknowledgement loss'})
                return route.continue_()
            page.route('**/edgeboard-api/ticket-captures',lose_reply)
            page.get_by_role('button',name='Save private evidence',exact=True).click()
            expect(page.get_by_role('alert')).to_contain_text('Pending request')
            expect(page.get_by_label('venue',exact=True)).to_be_disabled()
            assert len(posts)==1
            page.get_by_role('button',name='Reload saved receipts',exact=True).click()
            expect(page.get_by_role('status')).to_have_text('Recovered the saved capture.')
            assert len(posts)==1, 'Recovery must not submit another save'
            page.unroute('**/edgeboard-api/ticket-captures',lose_reply)
            expect(page.get_by_role('button',name='Save private evidence',exact=True)).to_be_disabled()
            page.get_by_role('button',name='Synthetic QA · Unknown ticket ID',exact=False).click()
            expect(page.get_by_alt_text('Exact saved user-reported ticket screenshot',exact=True)).to_be_visible()
            assert page.get_by_alt_text('Exact saved user-reported ticket screenshot',exact=True).get_attribute('src').split(',')[1] == base64.b64encode(PNG).decode()
            expect(page.get_by_text('Image SHA-256:',exact=False)).to_be_visible()
            page.reload()
            page.get_by_role('button',name='Synthetic QA · Unknown ticket ID',exact=False).click()
            expect(page.get_by_alt_text('Exact saved user-reported ticket screenshot',exact=True)).to_be_visible()
            page.set_viewport_size({'width':390,'height':844})
            overflow = page.evaluate('''() => [...document.querySelectorAll('body *')].filter(el => el.getBoundingClientRect().right > innerWidth + 1 && getComputedStyle(el).position !== 'fixed').map(el => ({tag:el.tagName, class:el.className, width:el.getBoundingClientRect().width, right:el.getBoundingClientRect().right})).slice(0,15)''')
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), f'Mobile ticket overflow: {overflow}'
            assert not failures, failures
            print('PASS: ticket screenshot/manual review/rejected-input recovery/lost acknowledgement/history/exact bytes/reload/mobile; no duplicate POST or provider requests')
            browser.close()
    finally:
        child.terminate()
        child.wait(timeout=10)
