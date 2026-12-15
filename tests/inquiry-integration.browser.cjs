// Requires an existing Playwright runtime. Only loopback previews are accepted.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const base=process.argv[2]||'http://127.0.0.1:8801';
assert.match(base,/^http:\/\/127\.0\.0\.1:\d+$/);
const receiptURL='https://script.google.com/macros/s/BMA_INTEGRATION_PREVIEW_ONLY/exec';
const out=process.env.EVIDENCE_DIR; assert.ok(out,'EVIDENCE_DIR is required');
fs.mkdirSync(out,{recursive:true});
const cases=[
 {id:'006',path:'/courses/ai-action-proposal/',label:'洽詢 AI 行動提案工作坊',query:'ai-action-proposal',need:'企業內訓',source:'AI 行動提案工作坊課程頁',entries:1},
 {id:'008',path:'/articles/execution-driven-team-building/',label:'邀請演講／工作坊',query:'execution-driven-team-building',need:'演講、工作坊與活動合作',source:'執行力驅動的團隊建構文章',entries:1},
 {id:'009',path:'/courses/enterprise-ai-change/',label:'預約企業 AI 落地診斷',query:'enterprise-ai-change',need:'企業內訓',source:'AI 變革推動實戰班課程頁',entries:2},
 {id:'010',path:'/ai-enterprise/',label:'填寫聯絡表單，找 Blake 討論',query:'ai-enterprise-subsidy',need:'企業內訓',source:'AI 企業培訓補助頁',entries:2},
];
(async()=>{
 const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
 const results=[];
 try{
 for(const width of [390,1440]){
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',bypassCSP:true});
  const posts=[],errors=[]; let receiptMode='success';
  await context.route('**/*',async route=>{
   const r=route.request();
   if(r.method()==='POST'&&r.url()===receiptURL){
    const body=Object.fromEntries(new URLSearchParams(r.postData()));
    posts.push({body,receiptMode,url:r.url()});
    if(receiptMode==='network') return route.abort('failed');
    return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({source:'blake-google-contact',requestId:receiptMode==='invalid'?'wrong-id':body['送單識別碼'],success:receiptMode!=='failure',notificationSent:true})});
   }
   if(r.method()==='GET'&&r.url().startsWith(base+'/'))return route.continue();
   return route.abort();
  });
  const p=await context.newPage(); p.on('pageerror',e=>errors.push(e.message));
  const source=()=>p.locator('[name="名單來源"]').inputValue();
  const open=async path=>{
   await p.goto(base+path);
   const consent=p.getByRole('button',{name:'僅使用必要功能'});
   if(await consent.isVisible())await consent.click();
  };
  const submit=async(expectedSource,expectedNeed,mode='success')=>{
   receiptMode=mode;
   await p.locator('#name').fill('BMA 整合攔截驗收');
   await p.locator('#contact').fill('integration@example.invalid');
   await p.locator('#company').fill('虛構驗收單位');
   await p.locator('#challenge').fill('僅本機驗收，不寫入正式名單');
   const before=posts.length;
   await p.getByRole('button',{name:'送出需求',exact:true}).click();
   await p.locator(`[data-form-status].is-${mode==='success'?'success':'error'}`).waitFor();
   assert.equal(posts.length,before+1);
   const body=posts.at(-1).body;
   assert.equal(body['名單來源'],expectedSource);
   assert.equal(body['需求類型'],expectedNeed);
   assert.equal(body.blake_response,'json'); assert.ok(body['送單識別碼']);
   assert.equal(await p.locator('#name').inputValue(),mode==='success'?'':'BMA 整合攔截驗收');
   return body;
  };
  for(const c of cases){
   for(let entry=0;entry<c.entries;entry++)for(let repeat=1;repeat<=2;repeat++){
    await open(c.path);
    const links=p.getByRole('link',{name:c.label}); assert.equal(await links.count(),c.entries);
    await links.nth(entry).click();
    await p.waitForURL(base+`/contact/?inquiry=${c.query}#contact-form`);
    assert.equal(await p.locator('#need').inputValue(),c.need);
    assert.equal(await source(),c.source);
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    const box=await p.locator('#contact-form').boundingBox(); assert.ok(box.y<900&&box.y+box.height>0);
    if(repeat===1)await p.screenshot({path:`${out}/${c.id}-${width}-entry${entry+1}-anchor.png`});
    const initial=await submit(c.source,c.need);
    assert.equal(await source(),c.source);
    await p.locator('#need').selectOption('AI 應用或創業顧問'); assert.equal(await source(),c.source);
    await p.locator('#need').selectOption(c.need); assert.equal(await source(),c.source);
    await p.locator('#need').selectOption('媒體、內容與其他合作');
    const changed=await submit(c.source,'媒體、內容與其他合作'); assert.equal(await source(),c.source);
    await p.locator('#need').selectOption('AI 應用或創業顧問');
    await p.locator('[data-contact-form]').evaluate(f=>f.reset()); assert.equal(await source(),c.source);
    results.push({width,case:c.id,entry:entry+1,repeat,url:p.url(),initial,changed,manualResetSource:await source()});
   }
   await open(`/contact/?inquiry=${c.query}`);
   await p.locator('#need').selectOption('企業內訓');
   for(const mode of ['failure','invalid','network']){
    await submit(c.source,'企業內訓',mode);
    assert.equal(await source(),c.source);
   }
   const retried=await submit(c.source,'企業內訓');assert.equal(await source(),c.source);
   assert.equal(await p.evaluate(()=>window.dataLayer.some(x=>x.event==='generate_lead')),false);
   results.push({width,case:c.id,regression:'failure-invalid-network-retry',retried});
  }
  const general='BLAKE 官網聯絡頁';
  const workshop='AI Agent 企業工作實作課程頁｜6 小時部門實作班';
  for(const [path,label,query,need,expected] of [
   ['/contact/',null,'','AI 應用或創業顧問',general],
   ['/ai-transform/','說明目前的企業問題','ai-advisory','AI 應用或創業顧問','BLAKE AI 顧問頁'],
   ['/courses/','安排企業內訓','enterprise-training','企業內訓',general],
   ['/contact/?inquiry=enterprise-training&course=ai-agent&format=department-workshop',null,null,'企業內訓',workshop],
   ['/contact/?inquiry=enterprise-training&course=ai-agent&format=department-workshop&from=token-economy',null,null,'企業內訓','Token 不是報價單 → 6 小時部門實作班'],
   ['/contact/?inquiry=unknown&source=EVIL&from=EVIL',null,null,'企業內訓',general],
   ['/contact/?inquiry=__proto__',null,null,'企業內訓',general],
   ['/contact/?inquiry=ai-enterprise-subsidy&course=ai-agent&track=hr',null,null,'企業內訓','AI Agent 企業工作實作課程頁｜HR'],
   ['/contact/?inquiry=ai-enterprise-subsidy&course=ai-agent&format=department-workshop&from=token-economy',null,null,'企業內訓','Token 不是報價單 → 6 小時部門實作班'],
   ...cases.map(c=>[`/contact/?inquiry=${c.query}&source=EVIL&from=EVIL`,null,null,c.need,c.source]),
  ]){
   await open(path);
   if(label){await p.getByRole('link',{name:label}).click();await p.waitForURL(base+`/contact/?inquiry=${query}#contact-form`);assert.equal(await p.locator('#need').inputValue(),need);}
   await p.locator('#need').selectOption(need);
   const payload=await submit(expected,need);
   const afterReset=await source();
   assert.equal(afterReset,expected.includes('6 小時')?general:expected);
   results.push({width,regression:path,payload,afterReset});
  }
  await open('/contact/?inquiry=enterprise-training&course=ai-agent&format=department-workshop');
  await p.locator('#need').selectOption('AI 應用或創業顧問');assert.equal(await source(),general);
  assert.equal(await p.locator('#company').evaluate(e=>e.required),false);
  assert.equal(await p.locator('[data-department-workshop-note]').isVisible(),false);
  await p.locator('#need').selectOption('企業內訓');assert.equal(await source(),workshop);
  assert.equal(await p.locator('#company').evaluate(e=>e.required),true);
  assert.equal(await p.locator('[data-department-workshop-note]').isVisible(),true);
  results.push({width,regression:'AI-Agent-toggle',passed:true});
  for(const c of cases){
   await open(`/contact/?inquiry=${c.query}`);
   await p.evaluate(()=>localStorage.setItem('blake_analytics_consent_v1','granted')); await p.reload();
   await submit(c.source,c.need);
   const events=await p.evaluate(()=>window.dataLayer.filter(x=>x.event==='generate_lead'));
   assert.equal(events.length,1);assert.equal(events[0].lead_source,c.source);assert.equal(events[0].inquiry_type,c.need);
   results.push({width,case:c.id,regression:'consented-analytics',events});
  }
  assert.deepEqual(errors,[]);
  results.push({width,postsIntercepted:posts.length,pageErrors:errors});
  await context.close();
 }
 fs.writeFileSync(`${out}/integration-results.json`,JSON.stringify(results,null,2));
 console.log(JSON.stringify({rows:results.length,widths:[390,1440],clicks:results.filter(x=>x.entry).length,posts:results.filter(x=>x.postsIntercepted).map(x=>({width:x.width,count:x.postsIntercepted})),externalRequests:'blocked',formalPOSTs:0},null,2));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
