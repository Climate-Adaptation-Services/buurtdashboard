import { chromium } from '@playwright/test'
const b = await chromium.launch()
const namen=['Groen','Water','Boomkroonbedekking','Gevoelstemperatuur','Schaduw totaal','Groen per inwoner','Bodemdaling','Verhardingsgraad','Lage grondwaterstand']
let fout=0, n=0
for (const [h,g] of [[900,'?gemeente=GM0363'],[800,'?gemeente=GM0363'],[700,'?gemeente=GM0363'],[650,'?gemeente=GM0363'],[600,'?gemeente=GM0363'],[900,''],[700,'']]) {
  const p = await b.newPage({ viewport:{width:1440,height:h} })
  await p.addInitScript(()=>localStorage.setItem('buurtdashboard-tutorial-seen','true'))
  await p.goto('http://localhost:5174/'+g,{waitUntil:'domcontentloaded',timeout:60000})
  await p.waitForSelector('.custom-multiselect',{timeout:25000}); await p.waitForTimeout(9000)
  await p.locator('.custom-multiselect .input-container').click()
  await p.waitForSelector('.dropdown-menu',{timeout:10000})
  let t=0
  for (const nm of namen){ if(t>=7) break
    const it=p.locator('.indicator-item').filter({hasText:new RegExp('^'+nm+'$')}).first()
    if(await it.count()){ await it.click({timeout:4000}).catch(()=>{}); await p.waitForTimeout(200); t++ } }
  await p.waitForTimeout(600)
  const m = await p.evaluate(()=>{
    const menu=document.querySelector('.dropdown-menu'); const mr=menu.getBoundingClientRect()
    const kolom=document.querySelector('.container > .indicators')
    const cs=getComputedStyle(kolom)
    const probe=document.createElement('div'); probe.id='probe'
    probe.style.cssText=`position:fixed;left:${mr.left}px;top:${mr.top}px;width:${mr.width}px;height:${mr.height}px;z-index:10000;`
    kolom.appendChild(probe)
    const mid=document.elementFromPoint(mr.left+mr.width/2, mr.top+mr.height/2)
    const wint = menu.contains(mid)
    probe.remove()
    menu.scrollTop=menu.scrollHeight
    const items=[...menu.querySelectorAll('.indicator-item')]; const lr=items[items.length-1].getBoundingClientRect()
    return { kolomPos:cs.position, kolomZ:cs.zIndex, tags:document.querySelectorAll('.tag').length,
      beside:menu.classList.contains('beside'), menuH:Math.round(mr.height),
      past: mr.bottom<=window.innerHeight+1 && mr.top>=-1, laatste: lr.bottom<=window.innerHeight+1, bovenop:wint }
  })
  n++; const ok = m.past && m.laatste && m.bovenop && m.kolomPos==='relative' && m.kolomZ==='1'
  if(!ok) fout++
  console.log(`${ok?'OK  ':'FOUT'} ${String(h)}px ${g?'gemeente':'landelijk'} ${m.tags} tags ${m.beside?'NAAST':'onder'} menu ${m.menuH}px | past:${m.past} laatste:${m.laatste} bovenop:${m.bovenop} kolom:${m.kolomPos}/${m.kolomZ}`)
  await p.close()
}
console.log(`\n${n-fout}/${n} geslaagd op dev`)
await b.close()
