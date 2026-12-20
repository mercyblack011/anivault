const cv=(b,c)=>`<svg viewBox="-6 -10 112 120" width="118" height="126" style="flex:none"><path d="M0 0V100H100" stroke="#4A4A54" fill="none" stroke-width="1.5"/><path d="M0 100C${b[0]*100} ${100-b[1]*100} ${b[2]*100} ${100-b[3]*100} 100 0" stroke="${c}" stroke-width="5" fill="none" stroke-linecap="round"/></svg>`;
P('Motion: speeds and curves','night',`<div class="g c2" style="gap:64px"><div><h2 style="margin-bottom:14px">Five durations</h2>${[['instant',80,'Press, hover, tick'],['quick',160,'Chips, tabs, anything small leaving'],['standard',240,'Band, menu, a row moving'],['scene',400,'Sheet, poster to Details'],['showcase',600,'Completing a series, nothing else']].map((d,k)=>`<div style="margin-bottom:13px"><div class="f sb"><span><b>${d[0]}</b> &nbsp;${d[2]}</span><b>${d[1]} ms</b></div><div style="height:22px;margin-top:4px;width:${d[1]/6}%;background:${k==4?'#FFC93C':'#E5252F'}"></div></div>`).join('')}<h2 style="margin:22px 0 10px">Choosing one</h2>${rules(['A bigger area or longer distance takes a longer step. Never invent a value in between.','Leaving is one step faster than arriving.','On Windows, menus and panels go one step faster. A mouse expects it.'])}</div><div><h2 style="margin-bottom:8px">Three curves and one spring</h2>${[['enter',[.05,.7,.1,1],'#4FD08A','Things arriving. Fast start, soft landing.'],['exit',[.3,0,.8,.15],'#FF7276','Things leaving. Slow start, quick finish.'],['move',[.2,0,0,1],'#5CC8FF','Things already on screen going somewhere else.']].map(c=>`<div class="f" style="gap:24px">${cv(c[1],c[2])}<div><h2>${c[0]}</h2><code>cubic-bezier(${c[1].join(', ')})</code><p>${c[3]}</p></div></div>`).join('')}<div style="margin-top:14px"><h2>spring</h2><code>mass 1, stiffness 380, damping 30</code><p>Only for things a finger is holding: dragged rows, sheets, swipes. It keeps the finger’s speed on release and settles with barely any bounce.</p></div></div></div>`,'A PDF cannot move, so the next pages draw each animation as frames with exact times.');

const fr=(s,ob,cap,t,ps='',b='')=>`<div>${b?po(1,s,ps,ob).replace(/<b>.*?<\/b>/,b):po(1,s,ps,ob)}<b style="display:block;margin-top:10px">${t}</b><p class="small">${cap}</p></div>`;
const tl=(tot,r)=>`<div class="tl">${r.map(x=>`<span>${x[0]}</span><div><b style="left:${x[1]/tot*100}%;width:${(x[2]-x[1])/tot*100}%;--c:${x[4]||'#F6F4F4'}">${x[3]}</b></div>`).join('')}<span></span><div style="background:none;display:flex;justify-content:space-between">${[0,.25,.5,.75,1].map(k=>`<span>${Math.round(tot*k)} ms</span>`).join('')}</div></div>`;
P('Motion: the band wraps on','night',`<div class="g" style="grid-template-columns:repeat(5,1fr);gap:40px">${fr('','','The poster sits 3% smaller under the finger.','0 ms, press','transform:scale(.97)')}${fr('want','transform:scaleX(.35);transform-origin:0 0','The band grows from the left edge.','140 ms','','<b></b>')}${fr('want','transform:scaleX(.85);transform-origin:0 0','The icon scales up from 60%.','220 ms','','<b></b>')}${fr('want','','The band lands. The count starts to fade in.','280 ms','','<b style="opacity:.4">12 ep</b>')}${fr('want','','Everything is at rest. The undo message is up.','400 ms, done')}</div><div class="g" style="grid-template-columns:1.6fr 1fr;gap:56px;margin-top:24px">${tl(400,[['Poster press and release',0,160,'instant, twice'],['Band, left to right',80,320,'standard, enter','#5CC8FF'],['Icon, 60% to 100%',160,320,'quick, enter','#FFC93C'],['Episode count, fade',240,320,'instant','#4FD08A'],['Message, 16 px up',160,400,'standard, enter','#A78BFF']])}${rules(['This is the signature animation. It runs only when a person sets a status.','It never runs when a screen loads: bands are simply there.','Removing a title reverses it in 160 ms, with exit.'])}</div>`);

const pw=(lab,h,extra='')=>`<span class="po"><svg viewBox="0 0 200 300"><use href="#p6"/></svg>${obi('watching',18,24,`--h:${h}%`).replace('18/24',lab)}${extra}</span>`;
const wipe=(h,sc=1,fl=0)=>`<span class="obi done" style="z-index:2;clip-path:inset(${100-h}% 0 0 0)"><i class="i fill" style="transform:scale(${sc})">check</i><b>24 ep</b>${fl?'<span style="position:absolute;inset:0;background:#fff;opacity:.3;z-index:2"></span>':''}</span>`;
const fs=a=>`<div class="g c3" style="gap:22px">${a.map(f=>`<div>${f[0]}<b style="display:block;margin-top:8px">${f[1]}</b><p class="small">${f[2]}</p></div>`).join('')}</div>`;
P('Motion: one more episode, and the last one','night',`<div class="g c2" style="gap:72px"><div><h2 style="margin-bottom:12px">Episode marked</h2>${fs([[pw('18/24',75),'0 ms','18 of 24 watched.'],[pw('18/24',77.5),'120 ms','The fill is rising.'],[pw('19/24',79.2),'240 ms, done','19 of 24 watched.']])}<div style="margin-top:22px">${rules(['The fill rises over 240 ms with move. The old number slides up and out, the new one follows from below.','Five quick taps make one movement to the final value, not five in a row.','Unmarking runs the same way in reverse.'])}</div></div><div><h2 style="margin-bottom:12px">Series completed</h2>${fs([[pw('24/24',100,wipe(45)),'160 ms','Matcha wipes up over Fuji.'],[pw('24/24',100,wipe(100,1,1)),'400 ms','The tick lands. The band lightens once by 30%.'],[pw('24/24',100,wipe(100)),'600 ms, done','At rest.']])}<div style="margin-top:22px">${rules(['The only animation that uses showcase, 600 ms. No confetti, no sound.','A light haptic tick on Android at 400 ms.','Switching between any two statuses uses the same wipe in 240 ms, without the lightening.'])}</div></div></div>`);

const bx=b=>`<div style="height:170px;background:#1D1D21;border-radius:12px;position:relative;overflow:hidden">${b}</div>`;
const mp=(x,y,w,o=1,i=0)=>`<span style="position:absolute;left:${x}px;top:${y}px;width:${w}px;opacity:${o}">${po(i,'')}</span>`;
const ln=(x,y,w,o=1)=>`<span style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:12px;border-radius:3px;background:#E5252F;opacity:${o}"></span>`;
P('Motion: moving around the app','night',`<div class="g c3" style="gap:30px 32px">${[
['Poster opens Details','scene 400, move',mp(20,50,44,.25)+mp(104,34,66,.5)+mp(214,14,94)+ln(322,30,70)+ln(322,54,50,.5),'The poster itself travels to its place in Details. Other content fades in from 160 ms. Back reverses it in 240 ms.'],
['Switching tabs','quick 160, fade only',mp(30,32,66,.25,3)+mp(106,32,66,.25,4)+mp(230,32,66,1,7)+mp(306,32,66,1,8),'Tabs are neighbours, not levels, so nothing slides. The selected pill widens in 160 ms.'],
['Trending appears','standard 240 each, 40 ms apart',[0,1,2,3].map(k=>`<span style="position:absolute;left:24px;top:${10+k*38+k*k*1.5}px;font:400 24px/1 'Dela Gothic One';opacity:${1-k*.25}">${k+1}</span>`+ln(70,16+k*38+k*k*1.5,290-k*30,1-k*.25)).join(''),'Rows rise 12 px in rank order, once per visit. The tenth row starts at 360 ms and lands at 600.'],
['Dragging a row','spring',ln(34,24,320,.3)+ln(34,56,320,.3)+`<span style="position:absolute;left:18px;top:82px;width:376px;height:40px;border-radius:8px;background:#4A4A54;transform:rotate(-1deg)"></span>`+ln(40,96,280)+ln(34,142,320,.3),'The row lifts to 103% and gains a shadow. Others make room in 240 ms. The drop settles with the spring.'],
['Sheet or menu','scene 400 in, standard 240 out',`<span style="position:absolute;inset:0;background:#050506;opacity:.5"></span><span style="position:absolute;left:100px;right:100px;top:54px;bottom:0;background:#4A4A54;border-radius:16px 16px 0 0"></span>`+ln(124,84,140)+ln(124,114,170,.6),'Android: the sheet follows the finger, then springs. Windows: the menu grows from 96% at the pointer in 160 ms.'],
['Waiting for data','1200 ms loop, linear',[0,1,2,3].map(k=>`<span style="position:absolute;left:${24+k*94}px;top:26px;width:80px;height:118px;border-radius:8px;background:#F6F4F4;opacity:${[.14,.2,.26,.32][k]}"></span>`).join(''),'Placeholders breathe between 14% and 32% opacity, all together. The four boxes show one at four moments. Posters fade in over 160 ms.']].map(x=>`<div>${bx(x[2])}<h2 style="font-size:18px;margin-top:10px">${x[0]}</h2><code>${x[1]}</code><p class="small" style="margin-top:4px">${x[3]}</p></div>`).join('')}</div>`);

P('Motion rules','coral',`<div class="g c2" style="gap:64px"><div><h2 style="margin-bottom:12px">Always</h2>${rules(['Animate position, scale, opacity and clip only. Never width, height or blur.','Let people interrupt. A new tap starts from where things are now.','Respond to a press within 80 ms, even if the data is slow.','Save the status first, then animate. Closing the app mid-animation loses nothing.','Keep to one focal movement at a time. Everything else may only fade.','Hold 60 frames a second on a mid-range phone. If a motion cannot, remove it.'])}<h2 style="margin:26px 0 12px">Never</h2>${rules(['Loop anything except loading.','Delay reading or tapping until an animation ends.','Move posters while scrolling: no parallax, tilt or zoom.','Autoplay a trailer or move artwork by itself.','Use bounce on anything a finger did not throw.'])}</div><div><h2 style="margin-bottom:6px">When “reduce motion” is on</h2><p style="margin-bottom:8px">Android (Remove animations) and Windows (Animation effects) both reach the app as prefers-reduced-motion. Settings has its own switch too. The app must feel finished, not broken.</p>${tab(['Normally','Reduced'],[['Band wraps on','Band fades in, 80 ms'],['Episode fill rises','Jumps to the new height'],['Completion wipe','Colour changes at once, no lightening'],['Poster travels to Details','160 ms cross-fade'],['Trending rows rise in turn','All rows appear together'],['Sheet slides','80 ms fade in place'],['Dragged row lifts and springs','Row follows the finger, then snaps'],['Placeholders breathe','Still, at 20% opacity']])}</div></div>`);

P('Words and accessibility','',`<div class="g c2" style="gap:64px"><div><h2 style="margin-bottom:6px">Words</h2>${tab(['Write','Instead of'],[['Added to Want to watch','Success! Item added'],['Could not reach AniList. Try again.','Error 503'],['No match for “salt harbr”. Check the spelling or try the Japanese title.','No results'],['12 ep','12 EPISODES'],['Not rated','N/A, 0.0'],['4 Oct 2026','04/10/26']])}<div style="margin-top:24px">${rules(['Sentence case everywhere. No exclamation marks.','The four status names are fixed. Never “Plan to watch”, “Finished” or “Saved”.','Dates use the month name, so nobody mixes up day and month.'])}</div></div><div><h2 style="margin-bottom:12px">Accessibility</h2>${rules(['Status is never colour alone. Full bands carry an icon. Strips are backed by a spoken label and the status in Details.','Screen readers hear a card as one item: “Fox at the Ninth Gate, watching, 18 of 24 episodes, TV, 2025.”','Every gesture has a button or menu that does the same.','At 200% text, the grid drops one column and rows grow taller. Nothing is cut off.','Focus order follows reading order. Closing a panel returns focus to the poster that opened it.','Messages with Undo are announced, and stay until dismissed while a screen reader is on.'])}<div class="f" style="margin-top:30px;gap:28px;align-items:flex-end"><div style="width:96px;flex:none;filter:grayscale(1)">${po(4,'down')}</div><div style="width:96px;flex:none;filter:grayscale(1)">${po(6)}</div><div style="width:96px;flex:none;filter:grayscale(1)">${po(3)}</div><p class="small" style="flex:1">The greyscale test: the icon and count still tell the three statuses apart.</p></div></div></div>`);

P('Where the data comes from','tint',`${tab(['Needed for','Source','Design must allow for'],[
['Title, poster, date, year, episodes, studio, score','AniList GraphQL API. No key needed for public data.','30 requests a minute at present (normally 90). Search waits for a pause in typing, and results are kept on the device.'],
['Top 10 of the previous week','AniList daily trend records. Add up seven days per title, then take the ten highest.','AniList’s own “trending” order shows right now, not last week. Work the list out once a day and save it.'],
['IMDb rating','OMDb API, with a free key of 1,000 requests a day. IDs are matched through the open Fribb/anime-lists project.','On 19 December 2026, 8,002 of the 20,997 AniList entries there had an IMDb ID, about 38%. “Not rated” will be common.'],
['Status, priority, lists, progress','Your own database on the device','Works offline. Keeping phone and PC in step needs an account or a backup file, which is a later decision.']])}<div class="g c2" style="gap:56px;margin-top:32px"><div><h2 style="margin-bottom:10px">Rules</h2>${rules(['Show saved data first, refresh it quietly, and never blank a screen to update it.','Refresh airing titles daily and finished titles monthly.','User marks are never overwritten by new data.','Credit AniList, IMDb and OMDb in Settings.'])}</div><div><h2 style="margin-bottom:10px">Before publishing the app</h2>${rules(['AniList is free below 150 US dollars of monthly revenue. Above that it needs a licence.','OMDb content is CC BY-NC, so a paid app needs another route to ratings.','“Downloaded” is only a mark. The app does not download or play episodes.','Titles, ratings and artwork in this kit are invented samples.'])}</div></div>`);

P('Tokens for the code','night',`<div class="g c3" style="gap:36px"><pre><code>// colour, light / dark
bg          FFFFFF / 131315
surface1    F6F3F3 / 1D1D21
surface2    ECE6E6 / 2B2B31
line        CFC6C6 / 4A4A54
text        131315 / F6F4F4
textMuted   5C565A / B7B3BA
primary     D41C26 / E5252F
onPrimary   FFFFFF / FFFFFF
link        C4141E / FF7276

// status, both themes
want        5CC8FF
watching    A78BFF
downloaded  FFC93C
completed   4FD08A
onStatus    131315</code></pre><pre><code>// type: size / line / weight
display     40 / 44  Dela
headline    26 / 30  Dela
title       20 / 26  700
subtitle    16 / 22  700
body        16 / 24  400
label       14 / 20  600
caption     12 / 16  500

// space
4  8  12  16  24  32  48

// radius
posterSmall  6
poster      10
control     12
sheet       20</code></pre><pre><code>// motion
instant    80 ms
quick     160 ms
standard  240 ms
scene     400 ms
showcase  600 ms

enter  cubic-bezier(.05, .7, .1, 1)
exit   cubic-bezier(.3, 0, .8, .15)
move   cubic-bezier(.2, 0, 0, 1)

spring mass 1
       stiffness 380
       damping 30

stagger    40 ms, 10 items max</code></pre></div><div class="g c2" style="gap:56px;margin-top:48px">${rules(['Every value is a CSS variable in <code>src/styles/tokens.css</code>.','Sizes are CSS pixels, which match Android dp.'])}${rules(['The text version of these rules is <code>DESIGN.md</code>. A value used in a screen but missing here is a bug.','Bundle both fonts with the app. It must look right offline.'])}</div>`);

P('Check every screen against this list','tint',`<div class="g c3" style="gap:48px">${[['Look',['Only tokens, no loose colours or sizes','Status colours used as the palette page allows','Ink text on every status colour','One primary button','Dela at 20 px or larger','Posters 2 : 3, one band each','Checked in light and dark']],['Behaviour',['Status changes in two taps or one key','Undo offered, no confirm box','Empty, loading, offline and error states drawn','Missing rating shows “Not rated”','Works from 400 px to full screen','Keyboard reaches everything on Windows','48 px targets on Android']],['Motion',['Duration and curve come from the tokens','Leaving is faster than arriving','Can be interrupted','Only position, scale, opacity, clip','One focal movement at a time','Reduced version built and tested','60 frames a second on a mid-range phone']]].map(c=>`<div><h2 style="font-size:24px;margin-bottom:14px">${c[0]}</h2>${c[1].map(x=>`<div style="display:flex;gap:14px;padding:15px 0;border-top:2px solid #131315;font-size:17px;line-height:1.35"><span style="width:22px;height:22px;border:2px solid #131315;border-radius:5px;flex:none"></span>${x}</div>`).join('')}</div>`).join('')}</div>`,'A screen is finished when every box is ticked.');

document.getElementById('app').innerHTML=PG.map((p,i)=>i?`<section class="pg ${p[1]}" id="s${i+1}"><h1>${p[0]}</h1>${p[3]?`<p class="lead">${p[3]}</p>`:''}<main>${p[2]}</main><div class="ft"><span>AniVault UI kit 2.0</span><span>${i+1}</span></div></section>`:`<section class="pg ${p[1]}">${p[2]}</section>`).join('');
document.getElementById('toc').innerHTML=PG.map((p,i)=>i>1?`<a href="#s${i+1}" style="display:flex;justify-content:space-between;color:inherit;text-decoration:none;border-top:1px solid #CFC6C6;padding:3px 0;font-size:15px"><span>${p[0]}</span><b>${i+1}</b></a>`:'').join('');
// Scale each page's content to fill it: largest size that clears the footer and the right margin
const low=s=>Math.max(...[...s.querySelectorAll('main *')].filter(e=>!e.closest('.po,svg')&&!e.parentElement.closest('.phone,.win')).map(e=>{const b=e.getBoundingClientRect();return b.right>s.getBoundingClientRect().left+1378?9999:b.bottom}))-s.getBoundingClientRect().top;
document.fonts.ready.then(()=>document.querySelectorAll('.pg').forEach((s,i)=>{const m=s.querySelector('main');if(!m||i==3||i==4)return;for(let z=[7,8,10,21].includes(i)?1:1.2;/* true-size pages stay at 1 */z>.84;z-=.02){m.style.zoom=z;if(low(s)<=846)break}}));
// Layout check: lowest content edge per page. Anything over 866 touches the footer.
document.fonts.ready.then(()=>{document.body.dataset.chk=[...document.querySelectorAll('.pg')].map((s,i)=>{const m=s.querySelector('main');if(!m)return'';return(i+1)+':'+Math.round(Math.max(...[...m.querySelectorAll('*')].filter(e=>!e.closest('.po,svg')&&!e.parentElement.closest('.phone,.win')).map(e=>e.getBoundingClientRect().bottom))-s.getBoundingClientRect().top)}).join(' ')});
