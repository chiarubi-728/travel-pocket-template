(function(){'use strict';
 const root=document.documentElement,menu=document.getElementById?.('pocket-palette');
 if(!root||!menu)return;
 const names=['default','ocean','forest','tea','rose'];
 const initial=root.dataset.initialPalette;
 if(initial==='custom'){
  const opt=document.createElement('option');opt.value='custom';opt.textContent='配色：自訂';menu.append(opt);names.push('custom');
 }
 const data=window.TRAVEL_DATA;
 const key='travel-pocket-palette-v1:'+encodeURIComponent(data?.demo?'demo':data?.trip?.id||'my-trip');
 let selected=names.includes(initial)?initial:'default';
 try{const saved=localStorage.getItem(key);if(names.includes(saved))selected=saved;}catch{}
 function apply(){
  if(selected==='default')delete root.dataset.pocketPalette;
  else root.dataset.pocketPalette=selected;
  menu.value=selected;
 }
 apply();
 menu.hidden=false;
 menu.addEventListener('change',()=>{
  if(!names.includes(menu.value)){apply();return;}
  selected=menu.value;apply();
  try{localStorage.setItem(key,selected);}catch{}
 });
})();
