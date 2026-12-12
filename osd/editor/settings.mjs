import { sources, precisions, units, warningLabels, sized } from '../settings.mjs';
import { grid, fields } from '../layout.mjs';

function selector(id,label,choices) {
  return `<label>${label}<select id="${id}">${choices.map((name,i)=>
    `<option value="${i}">${name}</option>`).join('')}</select></label>`;
}
function number(id,label,max) {
  return `<label><span>${label}</span><input id="${id}" type="number" min="0" max="${max}" step="1" required></label>`;
}

export const settingsMarkup = `
  <div class="switch">
    <button id="elementsButton" aria-pressed="true">Layout</button>
    <button id="displayButton" aria-pressed="false">Display</button>
    <button id="settingsButton" aria-pressed="false">Settings</button>
  </div>
  <div id="settings" hidden>
    ${selector('units','Units',units)}
    <p id="unitHint"></p>
    ${[0,1].map(i=>`<fieldset>
      <legend>Timer ${i+1}</legend>
      ${selector('source'+i,'Source',sources)}
      ${selector('precision'+i,'Precision',precisions)}
      ${number('alarm'+i,'Alarm (min)',255)}
    </fieldset>`).join('')}
    <p>Timer range 0–255 min. Set 0 to disable.</p>
    <fieldset><legend>Alarms</legend>
      ${number('altitude','Altitude (<span id="altUnit"></span>)',10000)}
      ${number('capacity','Capacity (mAh)',20000)}
      <p>Altitude flashes while armed. Set capacity to 0 to disable its alarm.</p>
    </fieldset>
    <fieldset><legend>Warnings</legend>
      <label><input id="showWarnings" type="checkbox">Show in profile <span id="warnProfile"></span></label>
      ${Object.entries(warningLabels).map(([k,v])=>`<label><input id="warn-${k}" type="checkbox">${v}</label>`).join('')}
      <p>Low battery and Land now are unavailable. The simulator supplies no battery warning state.</p>
    </fieldset>
  </div>`;

export function bindSettings($,getDraft,getProfile,change,select) {
  const bindings = [];
  function bind(id,read,write) {
    const el = $(id);
    const checkbox = el.type==='checkbox';
    bindings.push(draft=>{
      if (checkbox) el.checked=read(draft);
      else el.value=read(draft);
    });
    el.onchange=()=>{
      if (!el.reportValidity()) {
        el.value=read(getDraft());
        return;
      }
      const next = structuredClone(getDraft());
      write(next,checkbox ? el.checked : Number(el.value));
      change(next);
    };
  }
  for (const id of ['units','altitude','capacity']) {
    bind(id,d=>d.settings[id],(d,n)=>{d.settings[id]=n;});
  }
  for (const field of fields.filter(f=>f.timer!==undefined)) {
    const i = field.timer;
    for (const key of ['src','precision','alarm']) {
      bind((key==='src'?'source':key)+i,d=>d.settings.timers[i][key],(d,n)=>{
        d.settings.timers[i][key]=n;
        const item = d.elements[field.id];
        item.x=Math.min(item.x,grid(d.format).columns-sized(field,d.settings).width);
        select(field);
      });
    }
  }
  bind('showWarnings',d=>d.elements.WARNINGS.visible[getProfile()-1],(d,checked)=>{
    d.elements.WARNINGS.visible[getProfile()-1]=checked;
    select(fields.find(f=>f.id==='WARNINGS'));
  });
  for (const key of Object.keys(warningLabels)) {
    if (key!=='capacity') {
      $('warn-'+key).disabled=true;
      continue;
    }
    bind('warn-'+key,d=>d.settings.warnings[key],(d,checked)=>{d.settings.warnings[key]=checked;});
  }
  const panels={elementsButton:'layout',displayButton:'display',settingsButton:'settings'};
  for (const id of Object.keys(panels)) {
    $(id).onclick=()=>{
      if (!$('catalogue').hidden && id!=='displayButton') $('closeAtlas').click();
      for (const [button,panel] of Object.entries(panels)) {
        $(panel).hidden=button!==id;
        $(button).setAttribute('aria-pressed',String(button===id));
      }
    };
  }
  return ()=>{
    const draft = getDraft();
    for (const update of bindings) update(draft);
    $('warnProfile').textContent=getProfile();
    $('unitHint').textContent=['Feet and mph','Metres and km/h','Metres and mph'][draft.settings.units];
    $('altUnit').textContent=draft.settings.units===0?'ft':'m';
  };
}
