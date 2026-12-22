(function(){'use strict';
const $=s=>document.querySelector(s),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const key='travel-pocket-traveler-v1:'+encodeURIComponent(window.TRAVEL_DATA?.trip?.id||'my-trip');
let cfg=null,profile=null,busy=false,seq=0,preferred=0;try{preferred=Number(localStorage.getItem(key))||0}catch{}
const status=s=>$('#tc-status').textContent=s;
async function api(path='',data){if(!/^https?:$/.test(location.protocol))throw Error('本機 HTML 不支援跨裝置同步。請使用已部署的 D1 網站。');const r=await fetch('/api/travelers'+path,data===undefined?{cache:'no-store'}:{method:'POST',cache:'no-store',headers:{'content-type':'application/json'},body:JSON.stringify(data)});const v=await r.json().catch(()=>null);if(!r.ok||!v)throw Error(v?.error||'未找到可用的同步後端。');return v}
const row=(t,custom=false)=>'<div class="tc-row"><label><input type="checkbox" data-task="'+esc(t.id)+'" '+(profile.checks[t.id]?'checked ':'')+(!profile.editable||busy?'disabled ':'')+'><span>'+esc(t.label)+'</span></label>'+(custom?'<button type="button" class="danger" data-delete="'+esc(t.id)+'" '+(!profile.editable||busy?'disabled':'')+'>移除</button>':'')+'</div>';
function render(){if(!cfg)return;$('#tc-choose').innerHTML=cfg.members.map(m=>'<button class="tc-member" type="button" data-member="'+m.id+'" aria-pressed="'+(profile?.id===m.id)+'" '+(busy?'disabled':'')+'><strong>'+esc(m.name)+'</strong><small>旅伴 '+m.id+'</small></button>').join('');$('#tc-person').hidden=!profile;$('#tc-retry').disabled=busy;if(!profile)return;
 $('#tc-name').textContent='#'+profile.id+' '+profile.name;$('#tc-rename').disabled=!profile.editable||busy;$('#tc-new').disabled=!profile.editable||busy;$('#tc-add button').disabled=!profile.editable||busy;
 const tasks=cfg.groups.flatMap(g=>g.items).concat(profile.custom);const done=tasks.filter(t=>profile.checks[t.id]).length;
 $('#tc-progress').textContent='已完成 '+done+' / '+tasks.length+' 項';$('#tc-bar').value=tasks.length?done/tasks.length*100:0;
 $('#tc-groups').innerHTML=cfg.groups.map(g=>'<section class="tc-card"><h2>'+esc(g.name)+'</h2>'+g.items.map(t=>row(t)).join('')+'</section>').join('');
 $('#tc-custom').innerHTML=profile.custom.length?profile.custom.map(t=>row(t,true)).join(''):'<p>還沒有個人新增項目。</p>';
}
function openNameDialog(first=false){if(!profile?.editable)return;$('#tc-name-heading').textContent=first?'要先取個暱稱嗎？':'修改暱稱';$('#tc-name-hint').hidden=!first;$('#tc-cancel').textContent=first?'先略過':'取消';$('#tc-name-input').value=first?'':profile.name;$('#tc-name-input').placeholder=first?'輸入暱稱':'';if(!$('#tc-dialog').open)$('#tc-dialog').showModal();}
async function choose(id,askName=false){if(busy||!cfg?.members.some(m=>m.id===id))return;const mySeq=++seq;status('讀取中…');try{let p=await api('/'+id);if(mySeq!==seq)return;profile=p;preferred=id;try{localStorage.setItem(key,String(id))}catch{}render();status(p.editable?'已同步・旅伴 '+id:'已讀取・本站尚未開放寫入');if(askName&&p.hasName===false&&p.editable)openNameDialog(true)}catch(e){if(mySeq===seq)status(e.message)}}
async function start(){if(busy)return;const mySeq=++seq;status('連線中…');try{const next=await api();if(mySeq!==seq)return;cfg=next;render();if(cfg.members.some(m=>m.id===preferred))await choose(preferred);else status(cfg.editable?'先選擇你的編號。':'本站尚未開放寫入，只能查看。')}catch(e){if(mySeq===seq){cfg=null;profile=null;$('#tc-choose').textContent='未連線';$('#tc-person').hidden=true;status(e.message)}}}
async function save(kind,body){if(!profile||busy||!profile.editable)return false;const id=profile.id;busy=true;++seq;render();status('儲存中…');try{const next=await api('/'+id+'/'+kind,body);profile=next;cfg.members=cfg.members.map(m=>m.id===id?{id,name:next.name}:m);status('已同步');return true}catch(e){status('未儲存：'+e.message);return false}finally{busy=false;render()}}
$('#tc-choose').addEventListener('click',e=>{const b=e.target.closest('[data-member]');if(b)choose(Number(b.dataset.member),true)});
$('#tc-retry').addEventListener('click',start);
$('#tc-rename').addEventListener('click',()=>openNameDialog(false));
$('#tc-cancel').addEventListener('click',()=>$('#tc-dialog').close());
$('#tc-name-form').addEventListener('submit',async e=>{e.preventDefault();const name=$('#tc-name-input').value.trim();if(name&&await save('name',{name}))$('#tc-dialog').close()});
$('#tc-person').addEventListener('change',e=>{if(e.target.matches('[data-task]'))save('check',{task:e.target.dataset.task,done:e.target.checked})});
$('#tc-custom').addEventListener('click',e=>{const b=e.target.closest('[data-delete]');if(b&&confirm('移除這筆個人待辦？'))save('custom',{op:'delete',id:b.dataset.delete})});
$('#tc-add').addEventListener('submit',async e=>{e.preventDefault();const label=$('#tc-new').value.trim();if(label&&await save('custom',{op:'add',label}))$('#tc-new').value=''});
window.addEventListener('focus',()=>{if(!busy&&cfg)start()});start();
})();
