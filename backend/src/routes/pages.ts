// Minimal, dependency-free pages for people who don't have Recall: the Glass
// Status page (what the wearer's glasses are doing right now) and the Same Card
// link. The Telegram Mini App can show richer versions; these always work.

export function esc(s: unknown): string {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
}

const BASE_CSS = `
:root{color-scheme:light dark;--bg:#0b0f0c;--fg:#e7f5ea;--muted:#9bb3a2;--card:#141b16;--line:#25332a;--accent:#38d26b;--warn:#f2c14e;--off:#5d6b61}
@media (prefers-color-scheme: light){:root{--bg:#f6faf7;--fg:#0f1a13;--muted:#4c5e52;--card:#fff;--line:#dbe6de;--accent:#1f9d4c;--warn:#a66f00;--off:#8a978f}}
*{box-sizing:border-box}body{margin:0;font:16px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:var(--bg);color:var(--fg)}
main{max-width:440px;margin:0 auto;padding:28px 20px 40px}
.card{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:20px;margin-top:16px}
h1{font-size:20px;margin:0}p{margin:6px 0;color:var(--muted)}
.state{display:flex;align-items:center;gap:12px;font-size:22px;font-weight:650;margin:6px 0 2px}
.dot{width:14px;height:14px;border-radius:50%;background:var(--off);flex:none}
.listening .dot{background:var(--accent);box-shadow:0 0 0 6px color-mix(in srgb,var(--accent) 25%,transparent);animation:pulse 1.4s infinite}
.processing .dot{background:var(--warn)}
@keyframes pulse{50%{box-shadow:0 0 0 11px color-mix(in srgb,var(--accent) 5%,transparent)}}
button{width:100%;padding:14px;border-radius:12px;border:1px solid var(--line);background:transparent;color:var(--fg);font:inherit;font-weight:600;cursor:pointer}
button.primary,a.primary{background:var(--accent);border-color:var(--accent);color:#04120a;font-weight:600}
input{width:100%;padding:12px;border-radius:10px;border:1px solid var(--line);background:transparent;color:var(--fg);font:inherit;margin:10px 0}
ul{padding-left:18px;margin:8px 0}li{margin:4px 0}.small{font-size:13px}.ok{color:var(--accent);font-weight:600}
`

function page(title: string, body: string, script = ''): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>${BASE_CSS}</style></head><body><main>${body}</main>${script ? `<script>${script}</script>` : ''}</body></html>`
}

export function glassStatusPage(token: string, wearer: string, connectUrl?: string): string {
  const t = JSON.stringify(token)
  return page(
    `${wearer}'s glasses`,
    `<h1>${esc(wearer)}'s Even G2 glasses</h1>
<p class="small">No camera. The microphone only records ${esc(wearer)}'s own voice, and only while they hold the touchpad.</p>
<div class="card" id="card"><div class="state" id="state"><span class="dot"></span><span id="label">Loading…</span></div><p id="since"></p></div>
<div class="card"><h1>Prefer not to be noted?</h1><p>${esc(wearer)} will see your request on their glasses, and nothing captured in the next 2 minutes can be saved.</p>
<input id="name" maxlength="40" placeholder="Your first name (optional)" autocomplete="given-name">
<button class="primary" id="decline">Please don't note me</button><p id="msg" class="ok" hidden></p></div>
${connectUrl ? `<div class="card"><h1>Met ${esc(wearer)}?</h1><p>Connect on Telegram. Any note ${esc(wearer)} saves about you comes to you first: approve it, correct it, or delete it.</p><a class="primary" style="display:block;text-align:center;text-decoration:none;padding:12px;border-radius:10px" href="${esc(connectUrl)}">Connect on Telegram</a></div>` : ''}
<p class="small">Every capture and request is recorded in a tamper-evident consent log. Powered by Recall.</p>`,
    `const T=${t};const L={off:'Mic off',listening:'Listening to ${esc(wearer).replace(/'/g, "\\'")} only',processing:'Processing ${esc(wearer).replace(/'/g, "\\'")}\\u2019s note'};
function render(v){const c=document.getElementById('card');c.className='card '+v.state;document.getElementById('label').textContent=L[v.state]||v.state;
const s=Math.max(0,Math.round((Date.now()-Date.parse(v.since))/1000));document.getElementById('since').textContent=v.state==='off'?'':'for '+s+'s';
if(v.declined){const m=document.getElementById('msg');m.hidden=false;m.textContent='Request sent by '+v.declined.byName+' \\u2713'}}
fetch('/s/'+encodeURIComponent(T)+'/state').then(r=>r.json()).then(render);
const es=new EventSource('/s/'+encodeURIComponent(T)+'/stream');es.onmessage=e=>render(JSON.parse(e.data));
document.getElementById('decline').onclick=async()=>{const b=document.getElementById('decline');b.disabled=true;
const r=await fetch('/s/'+encodeURIComponent(T)+'/decline',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:document.getElementById('name').value})});
if(r.ok){render(await r.json())}else{b.disabled=false;alert('Could not send, please try again')}}`,
  )
}

export function sameCardPage(token: string, view: { fromName: string; toName: string; theirItems: string[]; yourItems: string[]; locked: boolean; lockedByYou: boolean; followUp?: string }): string {
  const list = (items: string[]) => (items.length ? `<ul>${items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>` : '<p>Nothing</p>')
  const t = JSON.stringify(token)
  return page(
    'Agreed next steps',
    `<h1>Next steps with ${esc(view.fromName)}</h1><p>From your meeting. Lock it if it matches what you agreed.</p>
<div class="card"><p><b>${esc(view.fromName)} will</b></p>${list(view.theirItems)}<p><b>You will</b></p>${list(view.yourItems)}</div>
<div class="card" id="act">${
      view.locked
        ? `<p class="ok">Locked by both of you ✓</p>${view.followUp ? `<p class="small">Your follow-up draft:</p><pre style="white-space:pre-wrap;font:inherit">${esc(view.followUp)}</pre>` : ''}`
        : view.lockedByYou
          ? `<p class="ok">You locked it ✓ Waiting for ${esc(view.fromName)}.</p>`
          : `<button class="primary" id="lock">Lock these next steps</button>`
    }</div><p class="small">Powered by Recall. Nothing here was recorded from your voice.</p>`,
    view.locked || view.lockedByYou ? '' : `document.getElementById('lock').onclick=async()=>{const r=await fetch('/l/'+encodeURIComponent(${t})+'/lock',{method:'POST'});if(r.ok)location.reload();else alert('Could not lock, please try again')}`,
  )
}

export function simplePage(title: string, message: string): string {
  return page(title, `<h1>${esc(title)}</h1><div class="card"><p>${esc(message)}</p></div>`)
}

/** Privacy policy (OAuth consent screen's privacy policy URL). */
export function privacyPage(): string {
  return page(
    'Recall privacy policy',
    `<h1>Privacy policy</h1>
<div class="card"><p class="small">Last updated 29 November 2026</p>
<p><b>What Recall collects.</b> Your Telegram name and ID; the notes you save about people you meet (as text); the people you connect with; promises and reminders; and a log of consent events. Voice clips from the glasses are sent to Groq for transcription and are not stored by Recall: only the resulting text note is kept.</p>
<p><b>Google data.</b> If you connect Google, Recall requests your email address, <code>calendar.events</code> and <code>gmail.compose</code>. It reads your upcoming events to show who you are meeting, changes an event's time only when you confirm it, and creates email drafts for follow-ups, which are sent only when you choose to. Recall does not read your inbox. Google access tokens are encrypted at rest (AES-256-GCM).</p>
<p><b>Limited use.</b> Recall's use and transfer of information received from Google APIs adheres to the <a href="https://developers.google.com/terms/api-services-user-data-policy">Google API Services User Data Policy</a>, including the Limited Use requirements. Google data is used only to provide the features above. It is not sold, not used for advertising, not used to train AI models, and not shared with anyone except as needed to run those features.</p>
<p><b>Service providers.</b> Telegram (messaging), Supabase (database), Groq (speech-to-text) and, when enabled, Anthropic (turning a note into structured promises). Each receives only what its part of the service needs.</p>
<p><b>Your controls.</b> People you meet get a receipt for every note about them and can approve, edit or delete it, or ask Recall to forget them entirely. You can remove Recall's Google access at any time at <a href="https://myaccount.google.com/permissions">myaccount.google.com/permissions</a>. To delete your account and data, contact the developer at the support email shown on Google's sign-in screen.</p>
<p><b>Changes.</b> Updates to this policy are posted on this page.</p></div>
<p class="small"><a href="/">Recall</a></p>`,
  )
}
