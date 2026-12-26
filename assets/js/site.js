document.documentElement.classList.add('js');
const nav=document.querySelector('.nav'),menu=document.querySelector('.menu-button');
if(menu)menu.addEventListener('click',()=>{const open=nav.classList.toggle('open');menu.setAttribute('aria-expanded',String(open));menu.textContent=open?'Close':'Menu';});
if(nav&&menu)nav.addEventListener('click',e=>{if(e.target.closest('.nav-side a')&&nav.classList.contains('open'))menu.click();});
document.querySelectorAll('[data-year]').forEach(el=>{el.textContent=new Date().getFullYear();});

// Hero reel: changes every 7 seconds until paused. Starts paused for reduced motion.
const reel=document.querySelector('.reel');
if(reel){
  const slides=[...reel.querySelectorAll('figure')],toggle=reel.querySelector('.reel-toggle');
  let current=0,timer=null;
  const next=()=>{slides[current].classList.remove('on');current=(current+1)%slides.length;slides[current].classList.add('on');};
  const set=paused=>{clearInterval(timer);timer=paused?null:setInterval(next,7000);toggle.setAttribute('aria-pressed',String(paused));toggle.setAttribute('aria-label',paused?'Play slideshow':'Pause slideshow');};
  toggle.hidden=false;
  toggle.addEventListener('click',()=>set(timer!==null));
  set(matchMedia('(prefers-reduced-motion: reduce)').matches);
}

// Brand shelf buttons
const shelf=document.querySelector('.shelf');
if(shelf){
  const [prev,fwd]=document.querySelectorAll('.shelf-buttons button');
  const step=()=>shelf.children[1].offsetLeft-shelf.children[0].offsetLeft;
  const update=()=>{prev.disabled=shelf.scrollLeft<8;fwd.disabled=shelf.scrollLeft+shelf.clientWidth>shelf.scrollWidth-8;};
  const move=d=>shelf.scrollBy({left:d*step()*2,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
  prev.addEventListener('click',()=>move(-1));fwd.addEventListener('click',()=>move(1));
  shelf.addEventListener('scroll',update,{passive:true});addEventListener('resize',update);update();
}

// Brand filters
const filters=document.querySelectorAll('[data-filter]');
filters.forEach(button=>button.addEventListener('click',()=>{
  filters.forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
  document.querySelectorAll('[data-division-group]').forEach(g=>{g.hidden=button.dataset.filter!=='all'&&g.dataset.divisionGroup!==button.dataset.filter;});
}));
if(location.hostname.endsWith('.pages.dev'))document.querySelectorAll('[data-impact-link]').forEach(a=>{a.href='https://jonesco-impact.pages.dev/';});
