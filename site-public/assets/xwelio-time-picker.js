(()=>{
 "use strict";
 const START=6*60, END=23*60+30, STEP=30;
 const options=['<option value="">Choisir une heure</option>'];
 for(let m=START;m<=END;m+=STEP){const h=String(Math.floor(m/60)).padStart(2,'0'),mm=String(m%60).padStart(2,'0');options.push(`<option value="${h}:${mm}">${h}:${mm}</option>`);}
 function convert(input){
  if(!(input instanceof HTMLInputElement)||input.type!=="time"||input.dataset.xwelioTimeDone==="1")return;
  const select=document.createElement("select");
  for(const a of [...input.attributes]){if(["type","min","max","step","autocomplete"].includes(a.name))continue;select.setAttribute(a.name,a.value);}
  select.dataset.xwelioTimeDone="1";select.setAttribute("aria-label",input.getAttribute("aria-label")||input.closest("label")?.innerText?.trim()||"Choisir une heure");
  select.innerHTML=options.join("");const value=(input.value||"").slice(0,5);
  if(value&&![...select.options].some(o=>o.value===value)){const opt=document.createElement("option");opt.value=value;opt.textContent=value;select.append(opt);}
  select.value=value;input.replaceWith(select);
 }
 function scan(node){if(node.nodeType!==1&&node!==document)return;if(node.matches?.('input[type="time"]'))convert(node);node.querySelectorAll?.('input[type="time"]').forEach(convert);}
 function init(){scan(document);new MutationObserver(records=>records.forEach(r=>r.addedNodes.forEach(scan))).observe(document.documentElement,{childList:true,subtree:true});}
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();