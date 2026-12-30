/* Theme choice, shared by every page. Sets data-theme on <html>: "dots" (Dot Matrix, the default) or "flip" (Train Flip).
   Dot Matrix is the base look, so style Train Flip with html[data-theme="flip"]. Its split-flap train board is in flaps.js and flaps.css.
   Load it in <head>, before the styles are drawn, so the page never flashes the wrong theme. */
(function(){
'use strict';
var key='tt-theme',root=document.documentElement,FONTS=['Trainspot LED','Board Mixed','Flap Condensed','Flap Condensed Light'];
function valid(v){return v==='flip'?'flip':'dots';}
function get(){return valid(root.getAttribute('data-theme'));}
function apply(v){root.setAttribute('data-theme',valid(v));}
// Text widths change with the font, so let the page refit once it has loaded.
function refit(){
 if(!document.fonts||!document.fonts.load)return;
 Promise.all(FONTS.slice(0,get()==='flip'?4:2).map(function(n){return document.fonts.load('16px "'+n+'"');})).then(function(){var e=document.createEvent('Event');e.initEvent('resize',false,false);window.dispatchEvent(e);}).catch(function(){});
}
// Each window keeps its own theme (sessionStorage), so themes can be compared side by side. New windows start with the last one chosen (localStorage).
function store(s,v){try{window[s].setItem(key,v);}catch(e){}}
function read(s){try{return window[s].getItem(key);}catch(e){return null;}}
function set(v){apply(v);store('sessionStorage',get());store('localStorage',get());refit();}
apply(read('sessionStorage')||read('localStorage'));
store('sessionStorage',get());
window.TTTheme={get:get,set:set};
})();
