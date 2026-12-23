/* iconfit.js v1.0.0 - makes the header train icon as tall as the title and slogan beside it. */
(function(){
function fit(){
var i=document.querySelector('header .brand>img, .brand>img'),t=document.querySelector('header .brand>span, .brand>span');
if(!i||!t)return;
var cap=window.innerWidth<=650?52:72,h=0,k;
for(k=0;k<3;k++){h=Math.round(t.getBoundingClientRect().height);h=Math.max(24,Math.min(cap,h));i.style.width=h+'px';i.style.height=h+'px';}
}
var q;function soon(){clearTimeout(q);q=setTimeout(fit,30);}
window.addEventListener('load',soon);window.addEventListener('resize',soon);window.addEventListener('orientationchange',soon);
if(document.fonts&&document.fonts.ready)document.fonts.ready.then(soon);
if(window.MutationObserver){var t=document.querySelector('.brand');if(t)new MutationObserver(soon).observe(t,{childList:true,subtree:true,characterData:true});}
soon();setTimeout(fit,400);setTimeout(fit,1500);
})();
