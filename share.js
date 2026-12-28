/* Share a link: the phone share sheet where there is one, otherwise copy the link. */
(function(){
 window.__share=function(url,title,text,note){
  function say(t){
   if(note){note.textContent=t;}
   try{var n=document.getElementById('shareToast');if(!n){n=document.createElement('div');n.id='shareToast';n.setAttribute('role','status');n.style.cssText='position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:99;max-width:90vw;padding:11px 16px;border-radius:10px;background:#0b170e;color:#9bff5c;border:1px solid #9bff5c;font-family:"Trainspot LED","Courier New",monospace;text-align:center;box-shadow:0 6px 24px rgba(0,0,0,.55)';document.body.appendChild(n);}n.textContent=t;n.style.display='block';clearTimeout(n._t);n._t=setTimeout(function(){n.style.display='none';},3500);}catch(e){}
  }
  if(navigator.share){
   navigator.share({title:title,text:text,url:url}).catch(function(e){if(e&&e.name!=='AbortError')copy();});
   return;
  }
  copy();
  function copy(){
   function done(){say('Link copied. Paste it to a friend.');}
   function fallback(){
    try{var t=document.createElement('textarea');t.value=url;t.setAttribute('readonly','');t.style.cssText='position:fixed;opacity:0;top:0';document.body.appendChild(t);t.select();var ok=document.execCommand&&document.execCommand('copy');document.body.removeChild(t);if(ok){done();return;}}catch(e){}
    say(url);
   }
   if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(url).then(done,fallback);}else fallback();
  }
 };
 // Copy immediately, without opening a phone share sheet. Fall back to a
 // selectable field if the browser denies clipboard access (including old iPads).
 window.__copyTrip=function(value,note,message){
  var row=note&&note.parentNode,old=row&&row.querySelector('.trip-copy-fallback');
  if(old)old.parentNode.removeChild(old);
  function done(){if(note)note.textContent=message||'Trip copied. Ready to paste into WhatsApp.';}
  function manual(){
   if(note)note.textContent='Clipboard unavailable. Select and copy the trip below.';
   if(!row)return;
   var t=document.createElement('textarea');t.className='trip-copy-fallback';t.value=value;t.readOnly=true;t.setAttribute('aria-label','Trip to copy');t.rows=5;row.appendChild(t);t.focus();t.select();try{t.setSelectionRange(0,value.length);}catch(e){}
  }
  function fallback(){
   var t=document.createElement('textarea'),ok=false,active=document.activeElement;
   try{t.value=value;t.readOnly=true;t.style.cssText='position:fixed;opacity:0;top:0;left:0';document.body.appendChild(t);t.focus();t.select();t.setSelectionRange(0,value.length);ok=!!(document.execCommand&&document.execCommand('copy'));}catch(e){}
   if(t.parentNode)t.parentNode.removeChild(t);
   if(ok){try{if(active)active.focus();}catch(e){}done();}else manual();
  }
  try{if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(value).then(done,fallback);return;}}catch(e){}
  fallback();
 };
 window.__shareIcon='<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3"/><path d="m7 8 5-5 5 5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>';
})();
