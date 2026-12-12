import { fontNames, decodeFont, packFont, fontText } from '../fonts.mjs';
import { grid, switchFormat } from '../layout.mjs';

export const displayMarkup = `
<div id="display" hidden>
  <div class="heading">Video format</div>
  <select id="format" aria-label="Video format">
    <option value="AUTO">Auto · PAL fallback</option>
    <option value="PAL">PAL · 30 × 16</option>
    <option value="NTSC">NTSC · 30 × 13</option>
    <option value="HD">HD · 53 × 20</option>
  </select>
  <p>Each grid remembers its positions. Profiles and settings carry across grids.</p>
  <div class="heading position">Font <span id="fontType"></span></div>
  <select id="font" aria-label="OSD font">
    ${Object.entries(fontNames).map(([id,name])=>`<option value="${id}">${name}</option>`).join('')}
    <option value="custom" id="custom" hidden>Custom font</option>
  </select>
  <div class="fontActions">
    <button id="openFont">Load .mcm</button>
    <input hidden id="fontFile" type="file" accept=".mcm">
    <button id="saveFont">Export .mcm</button>
  </div>
  <p>Local fonts are included in exported layouts.</p>
  <button id="browse" aria-pressed="false">Browse 256 glyphs</button>
  <div id="detail" hidden><div id="zoom"></div>
    <div><strong id="glyphCode"></strong><p id="glyphInfo"></p></div>
  </div>
</div>`;

const hex = n=> '0x'+n.toString(16).padStart(2,'0').toUpperCase();

// The editor inspector uses SVG so it never allocates another flight canvas.
function icon({w,h,colors}) {
  const paths=['','',''];
  for (let y=0;y<h;y++) for (let x=0;x<w;) {
    const start=x, color=colors[y*w+x++];
    while(x<w && colors[y*w+x]===color) x++;
    if (color) paths[color]+='M'+start+' '+y+'h'+(x-start)+'v1H'+start+'Z';
  }
  return `<svg viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges" aria-hidden="true"><path d="${paths[1]}"/><path fill="white" d="${paths[2]}"/></svg>`;
}

export function bindDisplay($,getDraft,change) {
  let lastKey, tiles, custom, selected=65;
  const atlas=$('atlas');
  function pick(n,focus=false) {
    if (!tiles) return;
    const previous=atlas.children[selected];
    previous.tabIndex=-1;
    previous.setAttribute('aria-pressed','false');
    selected=n;
    const cell=atlas.children[n], tile=tiles[n];
    cell.tabIndex=0;
    cell.setAttribute('aria-pressed','true');
    $('zoom').innerHTML=icon(tile);
    $('glyphCode').textContent=hex(n)+' · '+n+(n>32 && n<127?' · '+String.fromCharCode(n):'');
    $('glyphInfo').textContent=tile.w+' × '+tile.h+' px'+(tile.colors.some(Boolean)?'':' · Transparent');
    if (focus) cell.focus({preventScroll:true});
  }
  function fill() {
    const id=getDraft().font;
    if (lastKey===id) return;
    const focused=atlas.contains(atlas.getRootNode().activeElement);
    tiles=decodeFont(id).tiles;
    atlas.innerHTML=tiles.map((tile,n)=>`<button tabindex="-1" data-glyph="${n}" title="${hex(n)} · ${n}" aria-label="Glyph ${hex(n)}">${icon(tile)}</button>`).join('');
    lastKey=id;
    pick(selected,focused);
  }
  function browse(active) {
    $('stage').hidden=$('tools').hidden=$('caption').hidden=active;
    $('catalogue').hidden=$('detail').hidden=!active;
    $('browse').textContent=active?'Show flight preview':'Browse 256 glyphs';
    $('browse').setAttribute('aria-pressed',String(active));
    if (active) fill();
    else if (!$('display').hidden) $('browse').focus({preventScroll:true});
  }
  atlas.onclick=e=>{
    const cell=e.target.closest('[data-glyph]');
    if (cell) pick(Number(cell.dataset.glyph));
  };
  atlas.onkeydown=e=>{
    const delta={ArrowLeft:-1,ArrowRight:1,ArrowUp:-16,ArrowDown:16}[e.key];
    if (delta) {
      e.preventDefault();
      e.stopPropagation();
      pick(Math.min(255,Math.max(0,selected+delta)),true);
    }
  };
  $('browse').onclick=()=>browse($('catalogue').hidden);
  $('closeAtlas').onclick=()=>browse(false);
  $('format').onchange=()=>change(switchFormat(getDraft(),$('format').value));
  $('font').onchange=()=>change({...getDraft(),font:$('font').value==='custom'?custom:$('font').value});
  $('openFont').onclick=()=>$('fontFile').click();
  $('fontFile').onchange=async()=>{
    const file=$('fontFile').files[0];
    if (!file) return;
    $('fontFile').value='';
    try {
      if (file.size>180000) throw new Error('Font exceeds the MCM size limit.');
      const id=packFont(await file.text());
      if (!$('display').isConnected) return;
      change({...getDraft(),font:id});
      $('message').textContent='Font loaded. Save layout to keep it.';
    } catch(e) { $('message').textContent=e.message; }
  };
  $('saveFont').onclick=()=>{
    const id=getDraft().font;
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([fontText(id)],{type:'text/plain'}));
    a.download=(Object.hasOwn(fontNames,id)?id:'custom')+'.mcm';
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  };
  return ()=>{
    const {format,font}=getDraft();
    const {columns,rows}=grid(format);
    $('tag').textContent=format+' · '+columns+' × '+rows;
    $('format').value=format;
    const preset=Object.hasOwn(fontNames,font);
    if (!preset) custom=font;
    $('custom').hidden=!custom;
    $('font').value=preset?font:'custom';
    $('fontType').textContent=font==='FBsmallone'||font.startsWith('FBOSD_SMALL,')?'FB Small · 8 × 12':'MAX7456 · 12 × 18';
    if (!$('catalogue').hidden) {
      if ($('display').hidden) browse(false);
      else fill();
    }
  };
}
