// NODE_PATH=<existing Playwright runtime> EVIDENCE_DIR=<output> node tests/bma009-source.browser.cjs before|after [baseURL]
const { chromium } = require('playwright');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const phase = process.argv[2] || 'after';
const base = process.argv[3] || 'http://127.0.0.1:8799';
assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/); // Never run submissions against production.
const out = process.env.EVIDENCE_DIR;
assert.ok(out, 'EVIDENCE_DIR is required');
fs.mkdirSync(out, {recursive:true});
(async () => {
 const browser = await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
 const results = [];
 try {
 for (const width of [390, 1440]) {
  const context = await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'});
  const posts = [], errors = [];
  await context.route('**/*', async route => {
   const req = route.request();
   if (req.method() === 'POST' && req.url().startsWith('https://script.google.com/macros/s/')) {
    const body = Object.fromEntries(new URLSearchParams(req.postData()));
    posts.push(body);
    return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({source:'blake-google-contact',requestId:body['送單識別碼'],success:true,notificationSent:true})});
   }
   if (req.method() === 'GET' && req.url().startsWith(base+'/')) return route.continue();
   return route.abort();
  });
  const p = await context.newPage();
  p.on('pageerror', e => errors.push(e.message));
  const source = () => p.locator('[name="名單來源"]').inputValue();
  const submit = async expected => {
   await p.locator('#name').fill('BMA-009 攔截驗收');
   await p.locator('#contact').fill('bma009@example.invalid');
   await p.locator('#company').fill('虛構驗收公司');
   await p.locator('#challenge').fill('僅本機攔截，不寫入正式名單');
   const count = posts.length;
   await p.getByRole('button',{name:'送出需求',exact:true}).click();
   await p.locator('[data-form-status].is-success').waitFor();
   assert.equal(posts.length,count+1);
   assert.equal(posts.at(-1)['名單來源'],expected);
   assert.equal(posts.at(-1).blake_response,'json');
   assert.ok(posts.at(-1)['送單識別碼']);
   assert.equal(await p.locator('#name').inputValue(),'');
   return posts.at(-1);
  };
  for (let entry=0; entry<2; entry++) {
   for (let repeat=1; repeat<=2; repeat++) {
    await p.goto(base+'/courses/enterprise-ai-change/');
    const consent=p.getByRole('button',{name:'僅使用必要功能'});
    if(await consent.isVisible()) await consent.click();
    const links=p.getByRole('link',{name:'預約企業 AI 落地診斷'});
    assert.equal(await links.count(),2);
    await links.nth(entry).click();
    await p.waitForURL('**/contact/**');
    const url=new URL(p.url());
    assert.equal(url.hash,'#contact-form');
    assert.equal(url.searchParams.get('inquiry'),phase==='before'?'enterprise-training':'enterprise-ai-change');
    const expected=phase==='before'?'BLAKE 官網聯絡頁':'AI 變革推動實戰班課程頁';
    assert.equal(await p.locator('#need').inputValue(),'企業內訓');
    assert.equal(await source(),expected);
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    const rect=await p.locator('#contact-form').boundingBox();
    assert.ok(rect.y<900 && rect.y+rect.height>0,'form anchor in viewport');
    await p.screenshot({path:`${out}/${phase}-${width}-entry${entry+1}-contact.png`,fullPage:true});
    const initial=await submit(expected);
    assert.equal(await source(),expected);
    await p.locator('#need').selectOption('媒體、內容與其他合作');
    assert.equal(await source(),expected);
    const changed=await submit(expected);
    await p.locator('#need').selectOption('AI 應用或創業顧問');
    await p.locator('form[data-contact-form]').evaluate(f=>f.reset());
    assert.equal(await source(),expected);
    results.push({width,entry:entry+1,repeat,url:p.url(),initial,changed,manualResetSource:await source()});
   }
  }
  if(phase==='after') {
   for(const [query,expected,need] of [
    ['', 'BLAKE 官網聯絡頁','AI 應用或創業顧問'],
    ['?inquiry=enterprise-training','BLAKE 官網聯絡頁','企業內訓'],
    ['?inquiry=ai-advisory','BLAKE AI 顧問頁','AI 應用或創業顧問'],
    ['?inquiry=enterprise-training&course=ai-agent&format=department-workshop','AI Agent 企業工作實作課程頁｜6 小時部門實作班','企業內訓'],
    ['?inquiry=enterprise-training&course=ai-agent&format=department-workshop&from=token-economy','Token 不是報價單 → 6 小時部門實作班','企業內訓'],
    ['?inquiry=unknown&source=EVIL&from=EVIL','BLAKE 官網聯絡頁','媒體、內容與其他合作'],
    ['?inquiry=enterprise-ai-change&source=EVIL&from=EVIL','AI 變革推動實戰班課程頁','企業內訓'],
   ]) {
    await p.goto(base+'/contact/'+query);
    if(query && !query.includes('inquiry=unknown')) assert.equal(await p.locator('#need').inputValue(),need);
    await p.locator('#need').selectOption(need);
    const payload=await submit(expected);
    results.push({width,regression:query||'general',payload,afterReset:await source()});
   }
   await p.goto(base+'/contact/?inquiry=enterprise-training&course=ai-agent&format=department-workshop');
   await p.locator('#need').selectOption('AI 應用或創業顧問');
   assert.equal(await source(),'BLAKE 官網聯絡頁');
   assert.equal(await p.locator('#company').evaluate(e=>e.required),false);
   await p.locator('#need').selectOption('企業內訓');
   assert.equal(await source(),'AI Agent 企業工作實作課程頁｜6 小時部門實作班');
   assert.equal(await p.locator('#company').evaluate(e=>e.required),true);
   await p.goto(base+'/contact/?inquiry=enterprise-ai-change');
   await p.evaluate(()=>localStorage.setItem('blake_analytics_consent_v1','granted'));
   await p.reload();
   await submit('AI 變革推動實戰班課程頁');
   const events=await p.evaluate(()=>window.dataLayer.filter(x=>x.event==='generate_lead'));
   assert.equal(events.length,1);
   assert.equal(events[0].lead_source,'AI 變革推動實戰班課程頁');
   results.push({width,regression:'workshop-toggle-and-consented-analytics',events});
  }
  assert.deepEqual(errors,[]);
  results.push({width,postsIntercepted:posts.length,pageErrors:errors});
  await context.close();
 }
 fs.writeFileSync(`${out}/${phase}-results.json`,JSON.stringify(results,null,2));
 console.log(`${phase}: ${results.length} result rows; both entries clicked twice at 390/1440; every POST intercepted, external traffic blocked.`);
 } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
