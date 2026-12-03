import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
const out = '/home/ubuntu/.agents/artifacts/tenet-pg-management/2026-12-03/theme-contrast-dashboard-b9c2b69';
mkdirSync(out, { recursive: true });
const api='http://localhost:8000/api/v1';
const loginRes=await fetch(`${api}/auth/login`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:'admin@pgmanagement.local',password:process.env.TENET_CAPTURE_ADMIN_PASSWORD})});
const login=(await loginRes.json()).data;
const auth={state:{user:login.user,accessToken:login.accessToken,refreshToken:login.refreshToken,isAuthenticated:true},version:0};
const browser=await chromium.launch({headless:true});
for (const [width,modes] of [[1440,['light','dark']],[1024,['light']]]) {
 for (const mode of modes) {
  const context=await browser.newContext({viewport:{width,height:900}});
  await context.addInitScript(({auth,mode})=>{localStorage.setItem('pg-auth-storage',JSON.stringify(auth));localStorage.setItem('tenet-theme',JSON.stringify({preset:'brutalist',mode}));},{auth,mode});
  const page=await context.newPage();
  await page.route('**/api/v1/app-config**',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({success:true,data:{theme:{preset:'brutalist',mode}}})}));
  await page.goto('http://localhost:3012/dashboard',{waitUntil:'domcontentloaded'});
  await page.waitForTimeout(3000);
  const path=`${out}/admin-dashboard-${width}-${mode}.png`;
  await page.screenshot({path,fullPage:false});
  console.log(path);
  await context.close();
 }
}
await browser.close();
