import { displayMarkup } from './display.mjs';
import { settingsMarkup } from './settings.mjs';
import { fields, profiles } from '../layout.mjs';

const profileButtons = profiles.map(p =>
  `<button data-preview="${p}" aria-label="Preview profile ${p}">${p}</button>`).join('');
const list = fields.map(f => `
  <div class="row" data-id="${f.id}">
    <button class="name" data-select="${f.id}">${f.label}</button>
    ${profiles.map(p => `<label><input type="checkbox" aria-label="${f.label} profile ${p}" data-for="${f.id}" data-profile="${p}"></label>`).join('')}
  </div>`).join('');

export const markup = `
<dialog aria-label="OSD Editor">
  <header>
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M8 3H3v5m13-5h5v5M3 16v5h5m8 0h5v-5M7 12h10m-5-4v8"/></svg>
    <h1>OSD Editor</h1>
    <span class="tag" id="tag"></span>
    <div class="grow"></div>
    <button id="undo" title="Undo (Ctrl or Cmd + Z)">↶ Undo</button>
    <button id="redo" title="Redo (Ctrl or Cmd + Shift + Z)">↷ Redo</button>
  </header>
  <main>
    <aside>
      ${settingsMarkup}
      ${displayMarkup}
      <div id="layout">
      <div class="heading">Elements (${fields.length}) <span>Profiles</span></div>
      <input id="search" type="search" placeholder="Search elements" aria-label="Search elements">
      <div class="row labels"><span>Visibility</span><span>1</span><span>2</span><span>3</span></div>
      <div id="elements">${list}</div>
      <p id="empty" hidden>No matching elements</p>
      <div class="heading position">Position <span id="selected"></span></div>
      <div class="coords">
        <label>X <input type="number" aria-label="Column" min="0" id="x"></label>
        <label>Y <input type="number" aria-label="Row" min="0" max="15" id="y"></label>
      </div>
      <p>Position is shared across profiles.</p>
      <label class="active">Active profile <select id="active" aria-label="Active profile">
        <option>1</option><option>2</option><option>3</option>
      </select></label>
      </div>
    </aside>
    <section>
      <div id="catalogue" hidden>
        <div class="tools"><strong>Glyph catalogue</strong><span class="grow"></span><button id="closeAtlas">Back to preview</button></div>
        <div id="atlas" role="group" aria-label="Font glyphs"></div>
      </div>
      <div class="tools" id="tools">
        <strong>Preview</strong>
        <div class="profiles">${profileButtons}</div>
        <div class="grow"></div>
        <label><input id="grid" type="checkbox" checked>Grid</label>
        <label><input id="safe" type="checkbox">Safe area</label>
      </div>
      <div id="stage" tabindex="0" role="group" aria-label="OSD layout. Drag an element or use arrow keys to position it.">
        <div id="guides"></div>
        <div id="margin" hidden></div>
        <div id="selection" hidden></div>
      </div>
      <div class="caption" id="caption">
        <span id="hint"></span>
        <span id="position"></span>
      </div>
    </section>
  </main>
  <footer>
    <button id="import">Import</button>
    <input hidden type="file" id="file" accept=".json,application/json">
    <button id="export">Export</button>
    <button id="reset">Reset</button>
    <span class="grow" role="status" id="message"></span>
    <button id="cancel">Cancel</button>
    <button id="save">Save layout</button>
  </footer>
</dialog>`;

export const style = `
:host {all:initial;color-scheme:dark}
* {box-sizing:border-box}
[hidden]{display:none!important}
dialog {--gold:#ffbd38;--muted:#a8b4c3;--line:#343e4b;--bg:#151b24;
  width:min(1280px,96vw);max-width:none;max-height:96dvh;background:var(--bg);
  color:#f3f5f7;border:1px solid #46505e;border-radius:15px;padding:0;
  font:14px/1.4 system-ui,sans-serif;box-shadow:0 22px 80px #0009}
dialog::backdrop{background:#05090ec7}
header,footer,.tools,.caption,.coords,.active,.heading,.profiles,label {display:flex;align-items:center;gap:9px}
header,footer {padding:16px 22px;flex-wrap:wrap;background:#1c232d}
header {border-bottom:1px solid var(--line)}
header svg {width:26px;color:var(--gold)}
footer {border-top:1px solid var(--line)}
.grow {flex:1}
h1 {font-size:20px;font-weight:650;margin:0 8px 0 0;letter-spacing:-.5px}
.tag,#position {font:12px ui-monospace,monospace;color:var(--muted)}
.tag {border:1px solid #455160;padding:4px 7px;border-radius:5px}
button,input,select {font:inherit;color:inherit;accent-color:var(--gold)}
button,select,input:not([type=checkbox]) {border:1px solid #425062;border-radius:7px;padding:7px 12px;background:#242d3a}
button,select,label,input[type=checkbox]{cursor:pointer}
button {font-weight:550}
button:disabled {opacity:.45;cursor:default}
button:not(:disabled):hover,select:hover {background:#394658}
:focus-visible {outline:2px solid var(--gold);outline-offset:2px}
#save,.profiles [aria-pressed=true] {background:var(--gold);color:#211b0d;border-color:var(--gold)}
#save:hover,.profiles [aria-pressed=true]:hover {background:#ffd275}
main {display:grid;grid-template-columns:318px minmax(0,1fr)}
aside,section {padding:20px 22px}
aside {border-right:1px solid var(--line)}
.switch {display:flex;gap:4px;margin-bottom:14px;background:#10161e;padding:4px;border-radius:9px}
.switch button {flex:1;padding:7px 4px;border:none;background:transparent;font-size:13px}
.switch button[aria-pressed=true] {color:var(--gold);background:#303947}
#settings {max-height:clamp(315px,60dvh,550px);overflow:auto;padding:3px 9px 10px 2px;scrollbar-width:thin}
#settings label {justify-content:space-between;font-size:13px;margin:7px 0}
#settings label:has(input[type=checkbox]) {justify-content:flex-start;gap:7px}
#settings label:has(:disabled) {color:var(--muted);cursor:default}
#settings input[type=number] {width:86px}
#settings select,#settings input[type=number] {padding:5px 8px}
#settings fieldset {margin:13px 0 0;border:0;border-top:1px solid var(--line);padding:3px 0;min-width:0}
#settings legend {color:var(--gold);padding:0 8px 0 0;font-weight:600}
.heading,.active,.caption {justify-content:space-between}
.heading {font-size:15px;font-weight:650}
.heading span {font-size:12px;font-weight:500;color:var(--muted)}
#search {width:100%;margin:14px 0 8px;background:#0f151d}
#elements {max-height:clamp(158px, 29vh, 272px);overflow-y:auto;scrollbar-width:thin;scrollbar-color:#657489 transparent}
.row {display:grid;grid-template-columns:1fr repeat(3,31px);align-items:center;border-radius:6px}
.labels {color:var(--muted);font-size:12px;padding:0 0 4px 9px}
.labels span:not(:first-child) {text-align:center}
.row label {justify-content:center;align-self:stretch}
.name {background:none;border:none;padding:10px;text-align:left;font-size:13px}
.row.current {background:#ffbd3817;box-shadow:inset 3px 0 var(--gold);color:var(--gold)}
input[type=checkbox] {width:16px;height:16px;margin:0}
.position,.active {border-top:1px solid var(--line);margin-top:18px;padding-top:16px}
.coords {margin-top:10px;gap:16px}
.coords label {flex:1;color:var(--muted);font-family:monospace}
.coords input {min-width:0;width:100%;color:white}
.active select {width:94px}
p,.caption,#message {font-size:12px;color:var(--muted)}
p {margin:8px 0 0}
#message {margin:0 8px;color:#ffd67a}
section {min-width:0;background:#10161e;display:flex;flex-direction:column;justify-content:center}
.tools {flex-wrap:wrap;margin-bottom:16px}
.tools label {font-size:13px;margin-left:6px}
.profiles {gap:3px}
.profiles button {padding:5px 12px}
#stage {position:relative;isolation:isolate;aspect-ratio:16/9;background:#202b36 center/100% 100% no-repeat;
  touch-action:none;user-select:none;cursor:crosshair;box-shadow:0 0 0 1px #ffffff42}
#stage canvas {position:absolute!important;inset:0;z-index:1!important}
#stage>div {position:absolute;pointer-events:none;z-index:2}
#guides {inset:0;background:linear-gradient(to right,#fff3 1px,transparent 1px),linear-gradient(to bottom,#fff3 1px,transparent 1px);background-size:var(--cellX) var(--cellY)}
#margin {inset:var(--cellY) var(--cellX);border:1px dashed #ffda78}
#selection {outline:2px solid var(--gold);box-shadow:0 0 0 3px #0006;background:#ffbd381a}
.caption {margin-top:13px;min-height:20px}
#position {white-space:nowrap;color:var(--gold)}
#display select,#browse {width:100%;margin-top:12px}
#browse {color:var(--gold);border-color:#876633}
.fontActions,#detail {display:flex;gap:8px;margin-top:12px;align-items:center}
.fontActions button {flex:1;font-size:13px;padding:7px}
#detail {font:14px ui-monospace,monospace}
#zoom {display:grid;place-items:center;width:72px;height:108px;border-radius:5px;background:#667586}
#zoom svg {width:100%;height:100%}
#atlas {display:grid;grid-template-columns:repeat(16,minmax(0,1fr));gap:2px}
#atlas button {padding:2px;border:none;border-radius:3px;background:#46515f;height:clamp(19px,3.5vh,36px)}
#atlas button[aria-pressed=true] {background:#ba8937;box-shadow:inset 0 0 0 2px var(--gold)}
#atlas button:hover {background:#75869a}
#atlas svg {display:block;width:100%;height:100%}
@media(max-width:850px){
  main {grid-template-columns:1fr}
  section{grid-row:1}
  aside,section,header,footer {padding:12px}
  footer {position:sticky;bottom:0;z-index:3}
  .tag {display:none}
  button {font-size:12px;padding:7px 9px}
  #message:not(:empty){order:-1;flex-basis:100%}
  .caption {font-size:11px}
}
`;
