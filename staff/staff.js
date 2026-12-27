// JonesyCo staff intranet. This file is public, so it holds no staff information:
// everything internal is loaded from /api/staff/ after someone signs in.
const $=s=>document.querySelector(s),main=$('#main .wrap'),said=$('#said');
let me=null,content=null,timer;
// el('p',{class:'x'},'text',child): builds elements from text, never from HTML strings.
function el(tag,attrs={},...kids){const n=document.createElement(tag);for(const[k,v]of Object.entries(attrs)){if(v==null||v===false)continue;if(k.startsWith('on'))n.addEventListener(k.slice(2),v);else if(v===true)n.setAttribute(k,'');else n.setAttribute(k,v)}n.append(...kids.flat().filter(k=>k!=null&&k!==false));return n}
const show=(...n)=>main.replaceChildren(...n.flat().filter(Boolean));
function say(t){said.textContent=t;clearTimeout(timer);timer=setTimeout(()=>said.textContent='',5000)}
async function api(path,data){
  let r;try{r=await fetch('/api/staff/'+path,data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{cache:'no-store'})}catch{throw Error('No connection. Check your internet and try again.')}
  const v=await r.json().catch(()=>({error:'The staff intranet is not available right now.'}));
  if(!r.ok){if(r.status===401&&me){me=null;content=null;frame();signIn('You were signed out. Please sign in again.')}throw Error(v.error||'Something went wrong.')}
  return v;
}
async function stretch(email,password){
  const enc=new TextEncoder(),key=await crypto.subtle.importKey('raw',enc.encode(password.normalize('NFKC')),'PBKDF2',false,['deriveBits']);
  const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt:enc.encode('jonesyco-staff:'+email.trim().toLowerCase())},key,256);
  return[...new Uint8Array(bits)].map(b=>b.toString(16).padStart(2,'0')).join('');
}
const date=t=>new Date(t).toLocaleDateString('en-US',{year:'numeric',month:'long',day:'numeric'});
const input=(label,attrs={},hint)=>el('label',{},label,attrs.rows?el('textarea',attrs,attrs.value||''):el('input',attrs),hint&&el('span',{class:'hint'},hint));
// A form that shows its own errors and keeps what was typed.
function form(fields,button,save,cancel){
  const err=el('p',{class:'err',role:'alert'}),go=el('button',{class:'button',type:'submit'},button);
  return el('form',{class:'form',onsubmit:async e=>{e.preventDefault();err.textContent='';go.disabled=true;try{await save(Object.fromEntries(new FormData(e.target)))}catch(x){err.textContent=x.message}go.disabled=false}},...fields,err,el('div',{class:'row'},go,cancel&&el('button',{type:'button',class:'quiet',onclick:cancel},'Cancel')));
}
const newPassword=()=>[input('New password',{name:'password',type:'password',autocomplete:'new-password',minlength:12,required:true},'At least 12 characters. A few unrelated words work well.'),input('Type it again',{name:'again',type:'password',autocomplete:'new-password',minlength:12,required:true})];
function checkNew(v,email){if(v.password.length<12)throw Error('Use at least 12 characters.');if(v.password!==v.again)throw Error('The two passwords do not match.');if(v.password.toLowerCase().includes(email.split('@')[0].toLowerCase()))throw Error('Leave your email name out of your password.')}

function frame(){for(const id of['#nav','#you'])$(id).hidden=!me}
const door=(title,intro,...rest)=>show(el('div',{class:'door'},el('h1',{},title),el('p',{class:'muted'},intro),...rest));
function signIn(note){
  door('Staff sign in',note||'For JonesyCo staff. Use the email your invitation was sent to.',
    form([input('Email',{name:'email',type:'email',autocomplete:'username',required:true}),input('Password',{name:'password',type:'password',autocomplete:'current-password',required:true})],'Sign in',async v=>{me=(await api('login',{email:v.email,proof:await stretch(v.email,v.password)})).user;await enter()}),
    el('p',{class:'muted'},'Forgot your password? Ask your administrator for a new sign-in link.'));
}
function setup(keySet){
  if(!keySet)return door('Not open yet','The staff intranet is waiting for its setup key. The site owner adds it in Cloudflare, then returns to this page.');
  door('Set up the staff intranet','This creates the first administrator. It can only be done once.',
    form([input('Setup key',{name:'key',type:'password',autocomplete:'off',required:true},'The STAFF_SETUP_KEY value from Cloudflare.'),input('Your name',{name:'name',autocomplete:'name',required:true}),input('Job title (optional)',{name:'title',autocomplete:'organization-title'}),input('Email',{name:'email',type:'email',autocomplete:'username',required:true}),...newPassword()],'Create administrator',async v=>{checkNew(v,v.email);await api('setup',{key:v.key,name:v.name,title:v.title,email:v.email,proof:await stretch(v.email,v.password)});await start()}));
}
async function join(token){
  let p;try{p=await api('invite',{token})}catch(x){return door('This link does not work',x.message,el('div',{class:'actions'},el('a',{class:'button',href:'/staff/'},'Go to sign in')))}
  door(p.reset?'Choose a new password':'Welcome, '+p.name.split(' ')[0]+'.',p.reset?'This is for '+p.email+'.':'Choose a password to finish setting up your staff account for '+p.email+'.',
    form([el('input',{type:'email',value:p.email,autocomplete:'username',readonly:true,hidden:true}),...newPassword()],'Save and sign in',async v=>{checkNew(v,p.email);await api('join',{token,proof:await stretch(p.email,v.password)});history.replaceState(null,'','/staff/');await start()}));
}

// Simple text formatting: "## Heading", "- list item", blank lines, and web addresses.
function rich(text){
  const box=el('div',{class:'text'});let list=null,para=[];
  const inline=s=>s.split(/(https:\/\/[^\s<>"]+[^\s<>".,;:!?)])/).map((x,i)=>i%2?el('a',{href:x,target:'_blank',rel:'noopener noreferrer'},x):x);
  const flush=()=>{if(para.length)box.append(el('p',{},para.flatMap((l,i)=>i?[el('br'),...inline(l)]:inline(l))));para=[]};
  for(const line of text.split(/\r?\n/)){
    if(line.startsWith('- ')){flush();if(!list)box.append(list=el('ul'));list.append(el('li',{},inline(line.slice(2))));continue}
    list=null;if(line.startsWith('## ')){flush();box.append(el('h3',{},line.slice(3)))}else if(line.trim())para.push(line);else flush();
  }
  flush();return box;
}
const NAMES={news:['announcement','Post announcement'],guide:['guide','Save guide'],link:['link','Save link']};
const isAdmin=()=>me.role==='admin',posts=k=>content.posts.filter(p=>p.kind===k);
async function reload(){content=await api('content')}
function editPost(kind,p){
  const back=()=>route(),one=NAMES[kind][0];
  show(el('div',{class:'head'},el('h1',{},(p?'Edit ':'Add ')+(p?'':kind==='news'?'an ':'a ')+one)),el('div',{class:'sheet'},form([
    input('Title',{name:'title',maxlength:160,required:true,value:p?.title}),
    kind==='link'?input('Web address',{name:'url',type:'url',required:true,value:p?.url,placeholder:'https://'}):null,
    kind==='link'?input('Short note (optional)',{name:'body',maxlength:200,value:p?.body}):input('Text',{name:'body',rows:14,required:true,maxlength:30000,value:p?.body},'Start a line with ## for a heading or a dash for a list. Web addresses become links. Leave out passwords and customer details.')
  ].filter(Boolean),p?'Save changes':NAMES[kind][1],async v=>{const r=await api('post',{...v,kind,id:p?.id});await reload();if(kind==='guide'&&location.hash!=='#guides/'+r.id)location.hash='#guides/'+r.id;else route();say('Saved.')},back)));
  main.querySelector('input').focus();
}
const postTools=p=>isAdmin()&&el('div',{class:'tools'},el('button',{type:'button',onclick:()=>editPost(p.kind,p),'aria-label':'Edit '+p.title},'Edit'),el('button',{type:'button',class:'bad','aria-label':'Delete '+p.title,onclick:async()=>{if(!confirm('Delete “'+p.title+'”? This cannot be undone.'))return;try{await api('post/delete',{id:p.id});await reload();if(p.kind==='guide'&&location.hash!=='#guides')location.hash='#guides';else route();say('Deleted.')}catch(x){say(x.message)}}},'Delete'));
const add=(kind,label)=>isAdmin()&&el('button',{type:'button',class:kind==='link'?'quiet':'button',onclick:()=>editPost(kind)},label);

const SITES=[['RJ Visuals','https://www.rjvisuals.online'],['Teejaye Deloach','https://www.teejayedeloach.com'],['Ronn Voyage','https://www.ronnvoyage.com'],['Silver State Notary Co.','https://www.silverstatenc.com'],['The Scented Gent LV','https://www.scentedgentlv.com'],['JonesyCo Newsroom','https://jonesycoent.com/newsroom/']];
const out=(title,url,note)=>el('a',{href:url,target:'_blank',rel:'noopener noreferrer'},title,note&&el('small',{},note));
function home(){
  const news=posts('news'),links=posts('link');
  show(el('div',{class:'head'},el('h1',{},'Hello, '+me.name.split(' ')[0]+'.'),add('news','Post an announcement')),
    el('div',{class:'cols'},el('section',{'aria-label':'Announcements'},news.length?el('ul',{class:'news'},news.map(p=>el('li',{},el('h2',{},p.title),el('p',{class:'when'},p.author+', '+date(p.created_at)),rich(p.body),postTools(p)))):el('div',{class:'sheet'},el('h2',{},'No announcements yet'),el('p',{class:'muted'},isAdmin()?'Post the first one and everyone will see it here when they sign in.':'Company news will appear here.'))),
    el('aside',{},el('div',{class:'sheet links'},el('h2',{},'Work tools'),links.length?el('ul',{},links.map(p=>el('li',{},out(p.title,p.url,p.body),postTools(p)))):el('p',{class:'muted'},isAdmin()?'Add sign-in pages, shared folders, and calendars your staff use.':'Links to shared tools will appear here.'),add('link','Add a link')),
    el('div',{class:'sheet links'},el('h2',{},'Our websites'),el('ul',{},SITES.map(([t,u])=>el('li',{},out(t,u))))))));
}
function guides(id){
  const p=id&&posts('guide').find(x=>x.id===id);
  if(p)return show(el('p',{},el('a',{class:'link',href:'#guides'},'All guides')),el('div',{class:'sheet'},el('h1',{},p.title),el('p',{class:'when'},'Updated '+date(p.updated_at)),rich(p.body),postTools(p)));
  const list=posts('guide').sort((a,b)=>a.title.localeCompare(b.title));
  show(el('div',{class:'head'},el('div',{},el('h1',{},'Guides'),el('p',{class:'lede'},'How we do things, written down.')),add('guide','Add a guide')),el('div',{class:'sheet links guides'},list.length?el('ul',{},list.map(p=>el('li',{},el('a',{href:'#guides/'+p.id},p.title,el('small',{},'Updated '+date(p.updated_at)))))):el('p',{class:'muted'},isAdmin()?'No guides yet. Good first ones: how to request time off, who to call, and how to answer customer email.':'No guides yet.')));
}
const BRANDS=[
 ['JonesyCo Enterprises','Creativity. Community. Impact.',0,'Royal Gold D99A2E,Antique Gold B87312,Royal Purple 6A2CA0,Midnight Navy 0D1326,Platinum F2F2F2,Pure White FFFFFF'],
 ['JonesyCo Mail','',0,'Forest Green 174D35,Growth Lime 82C341,Soft Sage DCEBCF,Warm Cream F8F5EA,Digital Charcoal 24332B,Pure White FFFFFF'],
 ['Ronn Voyage','',0,'Midnight Navy 0A1E3F,Ocean Teal 0E9BAE,Sunset Coral FF5A5F,Tropical Pink E91E63,Golden Sand F6E7BA,Sea Foam F0F4F7,Pure White FFFFFF'],
 ['Phoenix Pride Project','',0,'Flame Orange FF6B35,Deep Plum 5D2E8C,Pride Gold FFC857,Healing Teal 3FB8AF,Charcoal 2E2E2E,Soft Pearl White FAFAF7'],
 ['Teejaye Deloach','',0,'Deep Ocean Green 078D70,Turquoise 26CEAA,Mint Green 98E8C1,Pure White FFFFFF,Sky Blue 7BADE2,Indigo 5049CC,Deep Violet 3D1A78'],
 ['RJ Visuals','Las Vegas Family & Personal Brand Photographer.',1,'Signature Slate 293B46,Warm Copper B66A50,Portrait Beige D5B9A3,Soft Linen E7D9CB,Gallery Cream F8F4EE,Studio Charcoal 252525'],
 ['The Reader Room','',1,'Literary Terracotta A44A32,Clay D18B63,Parchment E9D5B5,Library Brown 49352B,Paper Ivory FAF6ED'],
 ['The Scented Gent LV','',1,'Espresso 30231D,Copper B87333,Sandalwood C6A58B,Warm Stone 8D8982,Cashmere Cream F1E7DA'],
 ['Silver State Notary Co.','',1,'Authority Blue 164B7A,Steel Blue 4E88B7,Nevada Silver A8B2BD,Graphite 343C44,Document Gray F1F4F7,Pure White FFFFFF'],
 ['Vibe & Vision Collective','Create Freely. Connect Authentically.',1,'Electric Green 39FF14,Electric Magenta D6007F,Ultra Violet 7540EE,Creative Black 181818,Canvas White F5F5F0']];
function brands(){
  show(el('div',{class:'head'},el('div',{},el('h1',{},'Brand standards'),el('p',{class:'lede'},'Select a color to copy its code.'))),BRANDS.map(([name,line,proposed,colors])=>el('section',{class:'std'},el('h2',{},name),line&&el('p',{class:'muted'},line),proposed?el('p',{class:'stage'},'Proposed colors, waiting for final approval'):null,el('ul',{},colors.split(',').map(c=>{const hex='#'+c.slice(-6),label=c.slice(0,-7);return el('li',{},el('button',{type:'button',class:'sw',onclick:async()=>{try{await navigator.clipboard.writeText(hex);say(label+' '+hex+' copied.')}catch{say(label+' is '+hex)}}},el('i',{style:'background:'+hex}),el('b',{},label),hex))})))));
}
function people(shared){
  const act=(path,data,done)=>async()=>{try{const r=await api(path,data);await reload();done?done(r):(people(),say('Saved.'))}catch(x){say(x.message)}};
  const linkBox=(name,token)=>{const url=location.origin+'/staff/#join/'+token,box=el('input',{value:url,readonly:true,'aria-label':'Sign-in link for '+name,onfocus:e=>e.target.select()});
    return el('div',{class:'copybox',tabindex:'-1'},el('h2',{},'Send this link to '+name),el('p',{class:'muted'},'Send it only to '+name+', by text or email. It works once, for 7 days, and lets them choose their password. It will not be shown again.'),box,el('button',{type:'button',class:'button',onclick:async()=>{try{await navigator.clipboard.writeText(url);say('Link copied.')}catch{box.select()}}},'Copy link'))};
  const invite=()=>{show(el('div',{class:'head'},el('h1',{},'Add a person')),el('div',{class:'sheet'},form([input('Name',{name:'name',required:true,maxlength:100}),input('Email',{name:'email',type:'email',required:true,maxlength:254}),input('Job title (optional)',{name:'title',maxlength:100}),el('label',{},'Access',el('select',{name:'role'},el('option',{value:'staff'},'Staff: can read everything here'),el('option',{value:'admin'},'Administrator: can also post, edit, and manage people')))],'Create sign-in link',async v=>{const r=await api('person',v);await reload();people([v.name,r.token])},()=>people())));main.querySelector('input').focus()};
  const row=p=>{const self=p.id===me.id,state=!p.active?'Access is off':p.joined?(p.last_seen?'Last signed in '+date(p.last_seen):'Joined'):p.invited?'Invited, not joined yet':'Invitation expired';
    return el('tr',{class:isAdmin()&&!p.active?'off':null},el('th',{scope:'row'},p.name,p.title&&el('div',{class:'muted',style:'font-weight:400'},p.title)),el('td',{},el('a',{href:'mailto:'+p.email},p.email),p.phone&&el('div',{},el('a',{href:'tel:'+p.phone.replace(/[^\d+]/g,'')},p.phone))),
      isAdmin()&&el('td',{},p.role==='admin'?'Administrator':'Staff',el('div',{class:'muted'},state)),
      isAdmin()&&el('td',{},self?'You':el('div',{class:'tools'},p.active&&el('button',{type:'button','aria-label':(p.joined?'Reset password for ':'New invitation for ')+p.name,onclick:act('person/invite',{id:p.id},r=>people([p.name,r.token]))},p.joined?'Reset password':'New invitation'),
        p.active&&p.joined&&el('button',{type:'button','aria-label':(p.role==='admin'?'Make staff: ':'Make administrator: ')+p.name,onclick:act('person/access',{id:p.id,active:true,role:p.role==='admin'?'staff':'admin'})},p.role==='admin'?'Make staff':'Make administrator'),
        el('button',{type:'button','aria-label':(p.active?'Turn off access for ':'Turn on access for ')+p.name,onclick:act('person/access',{id:p.id,active:!p.active,role:p.role})},p.active?'Turn off access':'Turn on access'),
        !p.active&&el('button',{type:'button',class:'bad','aria-label':'Remove '+p.name,onclick:()=>confirm('Remove '+p.name+' from the list? This cannot be undone.')&&act('person/delete',{id:p.id})()},'Remove'))))};
  show(el('div',{class:'head'},el('h1',{},'People'),isAdmin()&&el('button',{type:'button',class:'button',onclick:invite},'Add a person')),shared&&linkBox(...shared),
    el('table',{class:'table'},el('thead',{},el('tr',{},['Name','Contact',...(isAdmin()?['Access','Manage']:[])].map(t=>el('th',{scope:'col'},t)))),el('tbody',{},content.people.map(row))));
  if(shared)main.querySelector('.copybox').focus();
}
function account(){
  const mine=content.people.find(p=>p.id===me.id)||me;
  show(el('div',{class:'head'},el('h1',{},'My account')),el('div',{class:'cols',style:'grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr))'},
    el('div',{class:'sheet'},el('h2',{},'Your details'),el('p',{class:'muted'},'Everyone on staff can see these on the People page.'),form([input('Name',{name:'name',required:true,maxlength:100,value:mine.name}),input('Job title',{name:'title',maxlength:100,value:mine.title}),input('Phone (optional)',{name:'phone',type:'tel',maxlength:40,value:mine.phone})],'Save details',async v=>{await api('account',v);Object.assign(me,v);await reload();say('Saved.')})),
    el('div',{class:'sheet'},el('h2',{},'Change password'),el('p',{class:'muted'},'This signs you out everywhere else.'),form([el('input',{type:'email',value:me.email,autocomplete:'username',readonly:true,hidden:true}),input('Current password',{name:'current',type:'password',autocomplete:'current-password',required:true}),...newPassword()],'Change password',async v=>{checkNew(v,me.email);await api('password',{current:await stretch(me.email,v.current),proof:await stretch(me.email,v.password)});account();say('Password changed.')}))));
}
const PAGES={home,guides,brands,people:()=>people(),account};
function route(){
  const[page,id]=location.hash.slice(1).split('/');
  if(page==='join'&&id){if(me){me=null;content=null}frame();return join(id)}
  if(!me)return;
  const name=PAGES[page]?page:'home';PAGES[name](id);
  document.querySelectorAll('.bar a[href^="#"]').forEach(a=>a.getAttribute('href')==='#'+name?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
}
async function enter(){await reload();frame();route()}
async function start(){
  if(location.hash.startsWith('#join/'))return route();
  try{const s=await api('me');me=s.user;if(me)return await enter();frame();s.setup?setup(s.setupKeySet):signIn()}
  catch(x){door('Staff sign in is not available',x.message)}
}
addEventListener('hashchange',()=>{route();$('#main').focus({preventScroll:true});scrollTo(0,0)});
$('.bar .logo').addEventListener('click',e=>{if(me){e.preventDefault();location.hash='#home'}});
$('#out').addEventListener('click',async()=>{try{await api('logout',{})}catch(x){return say(x.message)}me=null;content=null;history.replaceState(null,'','/staff/');frame();signIn('You are signed out.')});
start();
