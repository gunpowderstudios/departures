/* Theme choice, shared by every page. Sets data-theme on <html>: "1" is the default look; style the others with html[data-theme="2"] and html[data-theme="3"].
   A theme can also swap the dot-matrix font: FONTS maps a theme to a font file, which takes over the names every page already uses for that font.
   EXTRA adds fonts under names of their own, for the parts a theme styles differently (see ui.css). */
(function(){
'use strict';
var key='tt-theme',root=document.documentElement,FONTS={'2':'doto-400.ttf'},EXTRA={'2':{'Doto Mixed':'doto-400-mixed.ttf'}},NAMES=['Trainspot LED','Trainspot LED Tight','LED','Matrix'],faces=null;
// Resolve files next to this script, because make-your-own/ is a folder down.
var base=document.currentScript?document.currentScript.src.replace(/[^\/]*$/,''):'./';
function valid(v){return v==='2'||v==='3'?v:'1';}
function get(){return valid(root.getAttribute('data-theme'));}
function face(name,file){return '@font-face{font-family:"'+name+'";src:url("'+base+file+'") format("truetype");font-style:normal;font-weight:400;font-display:swap}';}
function font(file,extra){
 if(faces){root.removeChild(faces);faces=null;}
 if(!file)return;
 faces=document.createElement('style');
 faces.textContent=NAMES.map(function(n){return face(n,file);}).concat(Object.keys(extra||{}).map(function(n){return face(n,extra[n]);})).join('');
 // The last @font-face for a name wins, so this goes after <head> and everything in it.
 root.appendChild(faces);
}
function apply(v){v=valid(v);if(root.getAttribute('data-theme')===v)return;root.setAttribute('data-theme',v);font(FONTS[v],EXTRA[v]);}
// Text widths change with the font, so let the page refit once it has loaded.
function refit(){
 if(!document.fonts||!document.fonts.load)return;
 Promise.all(['Trainspot LED'].concat(Object.keys(EXTRA[get()]||{})).map(function(n){return document.fonts.load('16px "'+n+'"');})).then(function(){var e=document.createEvent('Event');e.initEvent('resize',false,false);window.dispatchEvent(e);}).catch(function(){});
}
function set(v){apply(v);try{localStorage.setItem(key,get());}catch(e){}refit();}
var saved=null;try{saved=localStorage.getItem(key);}catch(e){}
apply(saved);
window.TTTheme={get:get,set:set};
window.addEventListener('storage',function(e){if(e.key===key||e.key===null){apply(e.newValue);refit();}});
})();
