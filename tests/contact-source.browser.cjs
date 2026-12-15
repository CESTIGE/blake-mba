const {chromium}=require('playwright');
const fs=require('fs');
const assert=require('node:assert/strict');
const phase=process.argv[2]||'before';
const out=process.env.EVIDENCE_DIR || __dirname;
fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
 const results=[];
 try {
 for(const width of [390,1440]) {
 const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',
  storageState:{cookies:[],origins:[{origin:'http://127.0.0.1:8763',localStorage:[
   {name:'blake_analytics_consent_v1',value:'denied'}
  ]}]}});
 // No external traffic is allowed. Google form POSTs receive an in-memory receipt.
 const posts=[];
 await context.route('**/*',async route=>{
  const req=route.request();
  if(req.url().startsWith('http://127.0.0.1:8763/'))return route.continue();
  if(req.method()==='POST'&&req.url().startsWith('https://script.google.com/macros/s/')){
   const body=Object.fromEntries(new URLSearchParams(req.postData()));posts.push(body);
   return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({source:'blake-google-contact',requestId:body['送單識別碼'],success:true,notificationSent:true})});
  }
  return route.abort();
 });
 const p=await context.newPage();
 const source=()=>p.locator('[name="名單來源"]').inputValue();
 const submit=async(expected,need)=>{
  if(need)await p.locator('#need').selectOption({label:need});
  await p.locator('#name').fill('BMA-003 模擬驗收');await p.locator('#contact').fill('bma003@example.invalid');
  await p.locator('#company').fill('測試公司');await p.locator('#challenge').fill('僅模擬端點，不寫入正式名單');
  const n=posts.length;await p.getByRole('button',{name:'送出需求'}).click();
  await p.locator('[data-form-status].is-success').waitFor();assert.equal(posts.length,n+1);
  assert.equal(posts.at(-1)['名單來源'],expected);assert.equal(posts.at(-1).blake_response,'json');
  assert.ok(posts.at(-1)['送單識別碼']);
  assert.equal(await p.locator('#name').inputValue(),'');
  assert.match(await p.locator('[data-form-status]').innerText(),/需求已送出/);
  return posts.at(-1);
 };
 await p.goto('http://127.0.0.1:8763/ai-transform/');
 await p.getByRole('link',{name:'說明目前的企業問題',exact:true}).click();
 await p.waitForURL('**/contact/?inquiry=ai-advisory#contact-form');
 const expected=phase==='before'?'BLAKE 官網聯絡頁':'BLAKE AI 顧問頁';
 assert.equal(await p.locator('#need').inputValue(),'AI 應用或創業顧問');assert.equal(await source(),expected);
 await p.screenshot({path:`${out}/${phase}-${width}-contact.png`,fullPage:true});
 results.push({width,case:'CTA',url:p.url(),source:await source(),need:await p.locator('#need').inputValue()});
 results.push({width,case:'submit',payload:await submit(expected)});
 assert.equal(await source(),expected);
 results.push({width,case:'changed-need-after-reset',payload:await submit(expected,'媒體、內容與其他合作')});
 assert.equal(await p.evaluate(()=>window.dataLayer.some(x=>x.event==='generate_lead')),false);
 if(phase==='after'){
 for(const [query,expectedSource,need] of [
  ['', 'BLAKE 官網聯絡頁','AI 應用或創業顧問'],
  ['?inquiry=untrusted&source=EVIL&from=EVIL','BLAKE 官網聯絡頁','企業內訓'],
  ['?inquiry=__proto__','BLAKE 官網聯絡頁','企業內訓'],
  ['?inquiry=ai-advisory&source=EVIL&from=EVIL','BLAKE AI 顧問頁',null],
  ['?inquiry=enterprise-training&course=ai-agent&format=department-workshop','AI Agent 企業工作實作課程頁｜6 小時部門實作班',null],
  ['?inquiry=enterprise-training&course=ai-agent&format=department-workshop&from=token-economy','Token 不是報價單 → 6 小時部門實作班',null],
  ['?inquiry=ai-advisory&course=ai-agent&format=department-workshop','BLAKE 官網聯絡頁',null],
 ]){
  await p.goto('http://127.0.0.1:8763/contact/'+query);
  results.push({width,case:query||'general',payload:await submit(expectedSource,need)});
 }
 await p.goto('http://127.0.0.1:8763/contact/?inquiry=enterprise-training&course=ai-agent&format=department-workshop');
 await p.locator('#need').selectOption('AI 應用或創業顧問');assert.equal(await source(),'BLAKE 官網聯絡頁');
 assert.equal(await p.locator('#company').evaluate(e=>e.required),false);
 await p.locator('#need').selectOption('企業內訓');assert.equal(await source(),'AI Agent 企業工作實作課程頁｜6 小時部門實作班');
 results.push({width,case:'workshop-change-and-return',passed:true});
 await p.goto('http://127.0.0.1:8763/contact/?inquiry=ai-advisory');
 await p.evaluate(()=>localStorage.setItem('blake_analytics_consent_v1','granted'));await p.reload();
 await submit('BLAKE AI 顧問頁');
 const event=await p.evaluate(()=>window.dataLayer.filter(x=>x.event==='generate_lead'));
 assert.equal(event.length,1);assert.equal(event[0].lead_source,'BLAKE AI 顧問頁');results.push({width,case:'consented-analytics',event});
 }
 await context.close();
 }
 fs.writeFileSync(`${out}/${phase}-results.json`,JSON.stringify(results,null,2));console.log(`${phase}: ${results.length} checks passed; all form POSTs mocked; external requests blocked`);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
