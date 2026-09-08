const {chromium}=require('playwright-core');
const fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const base=process.env.PEER_TEST_URL||'https://flip-blocks.test/Flip-Blocks/';
(async()=>{
 const browser=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'}),headless:true});
 const errors=[],sockets=[];
 try {
 const pages=[];
 for(let i=0;i<3;i++) {
  const context=await browser.newContext({viewport:{width:1440,height:1100}});
  // Only static assets are intercepted locally. PeerServer and WebRTC are real.
  if(!process.env.PEER_TEST_URL) await context.route(base+'**',async route=>{
   const file=new URL(route.request().url()).pathname.slice('/Flip-Blocks/'.length)||'index.html';
   const mime=file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.svg')?'image/svg+xml':'text/html';
   try{await route.fulfill({status:200,contentType:mime,body:await fs.readFile(path.join(root,'docs',file))});}catch{await route.fulfill({status:404,body:''});}
  });
  const page=await context.newPage();pages.push(page);page.on('pageerror',e=>errors.push(e.message));page.on('websocket',ws=>sockets.push(ws.url()));
  await page.goto(base);await page.locator('#network-panel summary').click();
 }
 const [host,guest,extra]=pages;
 await host.locator('#host').click();
 await host.waitForFunction(()=>!document.querySelector('#room-share').hidden,{},{timeout:30000});
 const code=await host.locator('#room-display').inputValue();console.log('Created browser room');
 await host.locator('#copy-invite').click();const invite=await host.locator('#invite-link').inputValue();assert.equal(new URL(invite).hash,'#room='+code);
 await guest.goto(invite);await guest.waitForFunction(code=>document.querySelector('#room-code').value===code,code);assert.equal(await guest.locator('#room-code').inputValue(),code);await guest.locator('#join-room').click();
 await guest.waitForFunction(()=>document.querySelector('#network-status').textContent.includes('你是玩家2'),{},{timeout:30000});
 console.log('WebRTC connected');
 await extra.locator('#room-code').fill(code);await extra.locator('#join-room').click();
 await extra.waitForFunction(()=>document.querySelector('#network-status').textContent.includes('房間已滿'),{},{timeout:30000});
 await host.locator('#ready').click();await guest.locator('#ready').click();await host.locator('#start').click();await guest.waitForFunction(()=>document.querySelector('#overlay').hidden);
 await guest.locator('#board').focus();await guest.keyboard.press('Enter');await host.waitForFunction(()=>document.querySelector('#p2-locked').textContent==='1');
 await host.locator('#board').focus();await host.keyboard.press('Space');await guest.waitForFunction(()=>document.querySelector('#p1-locked').textContent==='1');
 assert.equal(await guest.locator('[data-owner="0"][data-action="drop"]').isDisabled(),true);
 await guest.locator('#pause').click();await host.waitForFunction(()=>document.querySelector('#overlay-title').textContent==='對戰已暫停');
 assert.equal(await host.locator('#board').getAttribute('aria-label'),await guest.locator('#board').getAttribute('aria-label'));
 if(process.env.SCREENSHOT_DIR) await host.screenshot({path:path.join(process.env.SCREENSHOT_DIR,'flip-blocks-peer-desktop.png'),fullPage:true});
 await host.locator('#start').click();await guest.waitForFunction(()=>document.querySelector('#overlay').hidden);
 await host.locator('#network-panel summary').click();
 await host.locator('#restart').click();await host.waitForFunction(()=>document.querySelector('#start').disabled);await guest.waitForFunction(()=>!document.querySelector('#ready').hidden);
 await guest.locator('#leave').click();await host.waitForFunction(()=>document.querySelector('#network-status').textContent.includes('房號保留'));
 await guest.locator('#join-room').click();await guest.waitForFunction(()=>document.querySelector('#network-status').textContent.includes('你是玩家2'));
 await host.locator('#leave').click();await guest.waitForFunction(()=>document.querySelector('#network-status').textContent.includes('已停止'));
 await guest.setViewportSize({width:390,height:844});if(process.env.SCREENSHOT_DIR) await guest.screenshot({path:path.join(process.env.SCREENSHOT_DIR,'flip-blocks-peer-mobile.png'),fullPage:true});
 assert.equal(await guest.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await host.locator('#start').click();await host.locator('#board').focus();await host.keyboard.press('Enter');await host.keyboard.press('Space');
 assert.equal(await host.locator('#p1-locked').textContent(),'1');assert.equal(await host.locator('#p2-locked').textContent(),'1');
 if(new URL(base).hostname.endsWith('.github.io')) {await extra.locator('#network-mode').selectOption('server');await extra.locator('#host').click();assert.match(await extra.locator('#network-status').textContent(),/靜態遊戲頁面/);}
 assert.ok(sockets.some(url=>url.includes('0.peerjs.com')));assert.ok(!sockets.some(url=>url.includes('/match')));assert.deepEqual(errors,[]);
 console.log('PASS: public signaling + real WebRTC under Pages HTTPS origin, room/full-room, ready, both controls, pause/resume, rematch, guest replacement, host departure, local mode, mobile, no /match server.');
 } catch(error) {console.error('Browser errors:',errors);for(const context of browser.contexts())for(const page of context.pages())console.error('Status:',await page.locator('#network-status').textContent().catch(()=>''));throw error;}
 finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
