const menuButton=document.querySelector('.menu-button');
const navLinks=document.querySelector('.nav-links');
if(menuButton&&navLinks){
  menuButton.addEventListener('click',()=>{
    const open=navLinks.classList.toggle('open');
    menuButton.setAttribute('aria-expanded',String(open));
    menuButton.textContent=open?'Close':'Menu';
  });
  navLinks.addEventListener('click',e=>{
    if(e.target.closest('a')){navLinks.classList.remove('open');menuButton.setAttribute('aria-expanded','false');menuButton.textContent='Menu';}
  });
}
document.querySelectorAll('[data-year]').forEach(el=>{el.textContent=new Date().getFullYear();});
const reduce=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
if(!reduce&&'IntersectionObserver' in window){
  const observer=new IntersectionObserver(entries=>{
    entries.forEach(entry=>{if(entry.isIntersecting){entry.target.classList.add('visible');observer.unobserve(entry.target);}});
  },{threshold:.1,rootMargin:'0px 0px -40px 0px'});
  document.querySelectorAll('.reveal').forEach(el=>observer.observe(el));
}else{
  document.querySelectorAll('.reveal').forEach(el=>el.classList.add('visible'));
}
const filters=document.querySelectorAll('[data-filter]');
if(filters.length){
  const groups=document.querySelectorAll('[data-division-group]');
  filters.forEach(button=>button.addEventListener('click',()=>{
    const value=button.dataset.filter;
    filters.forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
    groups.forEach(group=>{group.hidden=value!=='all'&&group.dataset.divisionGroup!==value;});
  }));
}

if(location.hostname.endsWith('.pages.dev')){
  document.querySelectorAll('[data-impact-link]').forEach(link=>{link.href='https://jonesco-impact.pages.dev/';});
}
