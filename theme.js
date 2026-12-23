/* Theme choice, shared by every page. Sets data-theme on <html>: "1" is the default look; style the others with html[data-theme="2"] and html[data-theme="3"]. */
(function(){
'use strict';
var key='tt-theme',root=document.documentElement;
function valid(v){return v==='2'||v==='3'?v:'1';}
function get(){return valid(root.getAttribute('data-theme'));}
function apply(v){root.setAttribute('data-theme',valid(v));}
function set(v){apply(v);try{localStorage.setItem(key,get());}catch(e){}}
var saved=null;try{saved=localStorage.getItem(key);}catch(e){}
apply(saved);
window.TTTheme={get:get,set:set};
window.addEventListener('storage',function(e){if(e.key===key||e.key===null)apply(e.newValue);});
})();
