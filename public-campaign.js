'use strict';
const PUBLIC='https://storage.googleapis.com/giftme-public-donate-app-ff07c/';
const API='https://europe-west2-donate-app-ff07c.cloudfunctions.net/createDonationCheckout';
const $=id=>document.getElementById(id);let current,paused=true,submitting=false,lastVersion='';
const BASE=location.hostname==='ventsharm.github.io'?'/donate-site/':'/';
function alias(){const p=location.pathname.startsWith(BASE)?location.pathname.slice(BASE.length).split('/').filter(Boolean):[];const s=p.length===1?p[0]:'';try{return s&&!s.endsWith('.html')?decodeURIComponent(s):'';}catch{return '';}}
function unavailableReason(){return 'Donations are temporarily unavailable because GiftMe is in maintenance.';}
function maintenance(){location.replace(BASE+'maintenance.html?return='+encodeURIComponent(location.href));}
function notice(message,error=false){$('notice').textContent=message;$('notice').hidden=!message;$('notice').classList.toggle('error',error);}
async function json(name){const r=await fetch(PUBLIC+name,{cache:'no-cache',signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error('Public snapshot unavailable');return r.json();}
function token(){let t='';try{t=localStorage.getItem('giftmeBrowserTokenV1')||'';}catch{}if(!/^[A-Za-z0-9_-]{20,120}$/.test(t)){const b=new Uint8Array(24);crypto.getRandomValues(b);t=Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');try{localStorage.setItem('giftmeBrowserTokenV1',t);}catch{}}return t;}
function requestId(){if(crypto.randomUUID)return crypto.randomUUID();const b=new Uint8Array(16);crypto.getRandomValues(b);const h=Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20);}
function amount(text){if(!/^\d{1,6}(\.\d{1,2})?$/.test(text))throw Error('Enter a donation of at least £1, using up to two decimal places.');const p=Math.round(Number(text)*100);if(!Number.isSafeInteger(p)||p<100||p>99999999)throw Error('Enter a valid donation amount.');return p;}
function revealPhoto(photo, source = photo ) {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  if (source.complete || motion.matches || !photo.animate ||
      !motion.addEventListener || !CSS.supports('clip-path','circle(0% at center)')) return;

  let observer;
  let animation;
  function finish() {
    observer?.disconnect();
    animation?.cancel();
    source.removeEventListener('load', finish);
    source.removeEventListener('error', finish);
    motion.removeEventListener('change', finish);
  }
  function start() {
    if (source.complete) return finish();
    // Let the native load event uncover the last corners immediately.
    animation = photo.animate([
      {filter:'blur(7px)', clipPath:'circle(5% at center)'},
      {filter:'blur(7px)', clipPath:'circle(44% at center)', offset:0.35},
      {filter:'blur(7px)', clipPath:'circle(69% at center)'}
    ], {duration:3400, easing:'ease-out', fill:'both'});
  }
  source.addEventListener('load', finish);
  source.addEventListener('error', finish);
  motion.addEventListener('change', finish);
  if (source.loading === 'lazy' && window.IntersectionObserver) {
    observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer.disconnect();
      source.loading = 'eager';
      start();
    });
    observer.observe(photo);
  } else {
    start();
  }
  return finish;
}

let stopPhoto;
function displayPhoto(campaign) {
  const photo = $('photo');
  photo.hidden = !campaign.imageUrl;
  photo.alt = campaign.title;
  if (photo.getAttribute('src') === campaign.imageUrl && photo.naturalWidth) return;
  stopPhoto?.();
  if (!campaign.imageUrl) {
    photo.removeAttribute('src');
    return;
  }
  photo.src = campaign.imageUrl;
  stopPhoto = revealPhoto(photo);
}

function paint(d){current=d;lastVersion=d.version;$('title').textContent=d.title;$('by').textContent=d.campaignBy?'By '+d.campaignBy:'';$('story').replaceChildren();for(const [key,label]of [['raisingFor','What this campaign is raising for'],['whyImportant','Why it matters'],['howUsed','How donations will be used'],['aboutYou','About the creator'],['impact','The difference your support makes']]){if(!d[key])continue;const h=document.createElement('h2'),p=document.createElement('p');h.textContent=label;p.textContent=d[key];$('story').append(h,p);}displayPhoto(d);$('campaign').hidden=false;$('checkout').hidden=false;document.title=d.title+' — GiftMe';}
async function refresh(){if(document.hidden||submitting)return;try{const [status,directory]=await Promise.all([json('status.json'),json('directory.json')]);paused=status.maintenance!==false||!Number.isFinite(status.updatedAt)||Date.now()-status.updatedAt>20*60*1000;$('donate').disabled=paused||submitting;if(paused){notice(unavailableReason(status.reason)+' You can still read and share this campaign.');}else notice(new URLSearchParams(location.search).get('success')==='1'?'Thank you for supporting this campaign 🧡':'');const q=new URLSearchParams(location.search),uid=q.get('c'),slug=q.get('slug')||alias();const entry=uid?directory.items?.[uid]:Object.values(directory.items||{}).find(d=>d.slug===slug);if(!entry){$('title').textContent='This campaign isn’t available';$('by').textContent='It may not be published yet, or its creator may have removed it.';$('story').replaceChildren();stopPhoto?.();$('photo').hidden=true;$('checkout').hidden=true;return;}if(entry.version!==lastVersion){const d=await json('campaigns/'+encodeURIComponent(entry.uid)+'.json');if(d.uid!==entry.uid||d.live!==true)throw Error('Invalid public snapshot');paint(d);}}catch{paused=true;$('donate').disabled=true;notice(unavailableReason(),true);}}
$('donate').addEventListener('click',async()=>{if(paused||submitting||!current)return;try{const p=amount($('amount').value.trim());submitting=true;$('donate').disabled=true;notice('Opening secure Stripe checkout…');const response=await fetch(API,{method:'POST',headers:{'Content-Type':'application/json','X-GiftMe-Request-ID':requestId()},body:JSON.stringify({campaignUid:current.uid,amount:p,browserToken:token()}),signal:AbortSignal.timeout(30000)});const data=await response.json();if(response.status===429&&data.code==='TOO_MANY_ATTEMPTS'){location.assign(BASE+'limit.html');return;}if(response.status===503&&['MAINTENANCE','MONTHLY_LIMIT','DAILY_LIMIT'].includes(data.code)){paused=true;notice(unavailableReason(data.reason||data.code)+' You can still read and share this campaign.');submitting=false;return;}if(!response.ok)throw Error(response.status===429?unavailableReason(data.code):response.status===503?'Donations are temporarily paused. Please try again later.':data.error||'Checkout could not be opened.');const url=new URL(data.url);if(url.protocol!=='https:'||url.hostname!=='checkout.stripe.com')throw Error('Unexpected payment link.');location.assign(url.href);}catch(e){notice(e.message||'Checkout is temporarily unavailable.',true);submitting=false;$('donate').disabled=paused;}});
$('photo').addEventListener('error',()=>{$('photo').hidden=true;});document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});refresh();setInterval(refresh,60000);
