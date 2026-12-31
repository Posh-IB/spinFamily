// Guest UI fixture. Serve tracked files only. No Identity, booking, analytics or remote calls.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const catalog=require('../assets/local/events.json');
const origin='http://localhost:4317';
const mime={'.mjs':'text/javascript','.js':'text/javascript','.html':'text/html','.json':'application/json','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp'};
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-gpu']});
  try{
    for(const width of [320,390,768,1440]){
      const page=await browser.newPage({viewport:{width,height:850},reducedMotion:'reduce',timezoneId:'America/Los_Angeles'});
      const errors=[],reads=[];
      page.on('pageerror',e=>errors.push(e.message));
      page.setDefaultTimeout(5000);
      await page.clock.setFixedTime(new Date(catalog.reviewedAt));
      let fail=false,identity=null;
      const records={alice:new Set(),bob:new Set()};
      await page.addInitScript(()=>{
        window.spinFamilyFavoriteOwner=()=>window.testIdentity||null;
      });
      await page.route('**/*',async route=>{
        const url=new URL(route.request().url());
        if(url.origin!==origin){
          if(['fetch','xhr'].includes(route.request().resourceType()))errors.push('Unexpected request '+url.origin);
          return route.abort();
        }
        const file=url.pathname==='/'?'index.html':url.pathname.slice(1);
        if(file==='api/account/event-favorites'){
          const request=route.request();
          const key=request.headers()['x-spinfamily-account'];
          if(!key||key!==identity)return route.fulfill({status:409,json:{}});
          const rows=records[key];
          if(request.method()==='POST'){
            const {id,save}=request.postDataJSON();
            if(save)rows.add(id);else rows.delete(id);
          }
          return route.fulfill({json:{ids:[...rows]}});
        }
        if(file==='api/local/events'||file.endsWith('imported.json'))return route.fulfill({status:503,body:'offline'});
        if(file.startsWith('assets/local/')&&file.endsWith('.json'))reads.push(file);
        if(fail&&file.endsWith('events.json'))return route.fulfill({status:503,body:'offline'});
        if(file==='assets/plus-client.js')return route.fulfill({contentType:mime['.js'],body:''});
        const src=file;
        if(src!=='index.html'&&src!=='src/family-fit.js'&&!src.startsWith('assets/'))return route.abort();
        const body=await fs.readFile(src).catch(()=>null);
        if(!body)return route.abort();
        await route.fulfill({contentType:mime[path.extname(src)]||'application/octet-stream',body});
      });
      const loc=s=>page.locator(s);
      const click=s=>loc(s).click();
      const tab=name=>page.locator('#eventBody nav button').filter({hasText:name}).click();
      const search=q=>loc('#eventBody input[type=search]').fill(q);
      const count=async n=>assert.match(await loc('.local-summary strong').innerText(),new RegExp('^'+n+' '));
      const noOverflow=async()=>assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('dialog,#eventBody,#localGrid,#localGrid article, #localFilters, #eventBody nav')].filter(x=>x.scrollWidth>x.clientWidth+1).map(x=>x.id||x.tagName)),[]);
      const shot=async name=>{if(process.env.EVIDENCE_DIR)await page.screenshot({path:path.join(process.env.EVIDENCE_DIR,name+'-'+width+'.png')})};
      await page.goto(origin);
      assert.equal(reads.length,0);
      await shot('home');
      await click('#spinPage .local-launch');
      await count(catalog.events.length);
      await noOverflow();
      await shot('events');
      await click('#toggleLocal');
      await loc('#eventDate').fill('2027-01-05');
      await count(5);
      await search('lego');
      await count(1);
      await loc('#ageBands input').first().check();
      await loc('#ageBands input').last().check();
      await noOverflow();
      await count(1);
      await shot('filters');
      await click('#toggleLocal');
      assert.match(await loc('#localGrid h3').innerText(),/Family Challenge/);
      assert.match(await loc('#localGrid b').innerText(),/6:00 PM/);
      assert.equal(await loc('#localGrid a').getAttribute('rel'),'noopener noreferrer');
      await click('[data-pick]');
      const pending=page.waitForEvent('download');
      await click('[aria-label^="Calendar file"]');
      const download=await pending;
      assert.match(await fs.readFile(await download.path(),'utf8'),/DTSTART:20270105T230000Z/);
      await page.keyboard.press('Escape');
      await loc('#localEvents').waitFor({state:'hidden'});
      await click('[data-page=activitiesPage]');
      await shot('activities');
      await click('#activitiesPage .local-launch');
      await tab('My picks');
      await count(1);
      await page.evaluate(()=>window.dispatchEvent(new CustomEvent('spinfamily:account',{detail:{reason:'logout',subject:null}})));
      await tab('My picks');
      await count(0);
      await tab('Events');
      await click('#toggleLocal');
      await loc('#localFee').selectOption('free');
      await count(4);
      await loc('#localFee').selectOption('paid');
      await count(1);
      await click('#clearLocal');
      await loc('#area').selectOption('Boone');
      await count(0);
      await click('#localGrid button:first-of-type');
      await count(1);
      assert.match(await loc('#localGrid h3').innerText(),/Boone/);
      await click('#clearLocal');
      await count(Object.keys(catalog.providers).length);
      await search('theater');
      await count(2);
      await tab('Interests');
      await count(18);
      await click('#moreLocal');
      await noOverflow();
      await search('DUPLO');
      await count(1);
      await click('#localGrid button:first-of-type');
      assert.equal(await loc('#subject').inputValue(),'0');
      await click('#closeEvents');
      await click('[data-page=spinPage]');
      fail=true;
      await page.reload();
      await click('#spinPage .local-launch');
      await page.getByText(/Local events could not load/).waitFor();
      await click('#closeEvents');
      fail=false;
      await click('#spinPage .local-launch');
      await count(catalog.events.length);
      await click('#closeEvents');
      const switchTo=async who=>{
        identity=who;
        await page.evaluate(name=>{
          window.testIdentity=name;
          window.dispatchEvent(new CustomEvent('spinfamily:account',{detail:{reason:'refresh',subject:name}}));
        },who);
      };
      const synced=()=>page.locator('#favoriteState span').filter({hasText:'sync to your account'}).waitFor();
      await switchTo('alice');
      await click('#spinPage .local-launch');await synced();
      await loc('[data-pick]').first().click();await synced();
      assert.equal(records.alice.size,1);
      await page.reload();await switchTo('alice');
      await click('#spinPage .local-launch');await synced();
      await tab('My picks');await count(1);
      // An upgrade link must never appear with checkout disabled, or start a purchase by itself.
      assert.equal(await loc('#localJoin button').count(),0);
      await page.evaluate(()=>{for(const id of ['plusMonthly','plusAnnual'])document.getElementById(id).hidden=false});
      await tab('My picks');
      await page.getByRole('button',{name:'View Plus options'}).click();
      await loc('#localEvents').waitFor({state:'hidden'});
      await page.evaluate(()=>{for(const id of ['plusMonthly','plusAnnual'])document.getElementById(id).hidden=true});
      await click('#spinPage .local-launch');await synced();
      await switchTo('bob');await synced();
      await tab('My picks');await count(0);
      await switchTo('alice');await synced();await tab('My picks');await count(1);
      await click('[data-pick]');await synced();await count(0);
      assert.equal(records.alice.size,0);
      await switchTo(null);await tab('My picks');await count(0);
      await click('#closeEvents');
      await click('#spinBtn');
      await loc('#results.open').waitFor({timeout:15000});
      assert.ok(await loc('.plan-card').count());
      assert.deepEqual(errors,[]);
      console.log('Events, synthetic favorite isolation and wheel PASS',width);
      await page.close();
    }
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
