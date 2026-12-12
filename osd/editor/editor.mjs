import { bindDisplay } from './display.mjs';
import { bindSettings } from './settings.mjs';
import { sized } from '../settings.mjs';
import { grid, fields, defaults, saveLayout, validateLayout, place, visibleFields, intersects } from '../layout.mjs';
import { markup, style } from './view.mjs';

export function openEditor({osd, layout, warning, finish, capture}) {
  const host = document.createElement('osd-editor');
  host.setAttribute('role', 'dialog');
  const root = host.attachShadow({mode:'open'});
  root.innerHTML = '<style>' + style + '</style>' + markup;
  const $ = id => root.getElementById(id);
  const dialog = root.querySelector('dialog');
  const stage = $('stage');
  const undo = [], redo = [];
  let draft = structuredClone(layout);
  let profile = draft.activeProfile;
  let field = fields[0];
  let drag;
  let closed = false;

  let columns,rows;
  const syncDisplay=bindDisplay($,()=>draft,change);
  const syncSettings = bindSettings($,()=>draft,()=>profile,change,f=>{field=f;});

  function render(message = '') {
    ({columns,rows}=grid(draft.format));
    stage.style.setProperty('--cellX',(100/columns)+'%');
    stage.style.setProperty('--cellY',(100/rows)+'%');
    $('y').max=rows-1;
    syncDisplay();
    syncSettings();
    field=sized(fields.find(f=>f.id===field.id),draft.settings);
    const item = draft.elements[field.id];
    const visible = item.visible[profile-1];
    osd.setLayout({...draft, activeProfile: profile});
    $('active').value = draft.activeProfile;
    $('selected').textContent = field.label;
    $('undo').disabled = !undo.length;
    $('redo').disabled = !redo.length;
    $('x').max = columns - field.width;
    $('x').value = item.x;
    $('y').value = item.y;
    $('position').textContent = 'X ' + item.x + '  Y ' + item.y;
    $('message').textContent = message;
    for (const el of root.querySelectorAll('[data-preview]')) {
      el.setAttribute('aria-pressed', String(Number(el.dataset.preview) === profile));
    }
    for (const row of root.querySelectorAll('[data-id]')) {
      row.classList.toggle('current', row.dataset.id === field.id);
    }
    for (const box of root.querySelectorAll('[data-for]')) {
      box.checked = draft.elements[box.dataset.for].visible[Number(box.dataset.profile)-1];
    }
    $('selection').hidden = !visible;
    Object.assign($('selection').style, {
      left: item.x * 100 / columns + '%', top: item.y * 100 / rows + '%',
      width: field.width * 100 / columns + '%', height: 100 / rows + '%'
    });
    const collision = visibleFields(draft, profile).find(other =>
      other.id !== field.id && intersects({...field, ...item}, other));
    $('hint').textContent = !visible ? 'Hidden in preview profile ' + profile :
      collision ? 'Overlaps ' + collision.label :
      field.id==='WARNINGS' ? 'This space stays clear until a warning is active.' :
      'Drag an element or use the arrow keys to move it.';
  }

  function change(next, before = draft) {
    if (JSON.stringify(before) !== JSON.stringify(next)) {
      undo.push(before);
      if (undo.length > 100) undo.shift();
      redo.length = 0;
    }
    draft = next;
    render();
  }
  function history(from, to) {
    if (!from.length || drag) return;
    to.push(draft);
    const next = from.pop();
    if (next.activeProfile !== draft.activeProfile) profile = next.activeProfile;
    draft = next;
    render();
  }
  function moved(x, y) {
    const next = structuredClone(draft);
    Object.assign(next.elements[field.id], place(field, x, y, draft.format));
    return next;
  }
  function close(saved) {
    if (closed) return;
    closed = true;
    dialog.close();
    osd.canvas.remove();
    host.remove();
    finish(saved);
  }
  $('save').onclick = () => {
    let saved;
    try { saved = saveLayout(draft); }
    catch (error) { $('message').textContent = error.message; return; }
    close(saved);
  };
  $('cancel').onclick = () => close();
  function dismiss(e) {
    e.preventDefault();
    if (!$('catalogue').hidden) $('closeAtlas').click();
    else close();
  }
  dialog.oncancel = dismiss;
  $('undo').onclick = () => history(undo,redo);
  $('redo').onclick = () => history(redo,undo);
  $('reset').onclick = () => { profile = 1; change(defaults()); };
  $('active').onchange = () => {
    profile = Number($('active').value);
    change({...draft, activeProfile:profile});
  };
  $('search').oninput = () => {
    const text = $('search').value.trim().toLowerCase();
    for (const row of root.querySelectorAll('[data-id]')) {
      row.hidden = !row.textContent.toLowerCase().includes(text);
    }
    $('empty').hidden = !!root.querySelector('[data-id]:not([hidden])');
  };
  for (const button of root.querySelectorAll('[data-preview]')) {
    button.onclick = () => { profile = Number(button.dataset.preview); render(); };
  }
  for (const button of root.querySelectorAll('[data-select]')) {
    button.onclick = () => {
      field = fields.find(f => f.id === button.dataset.select);
      render();
      stage.focus({preventScroll:true});
    };
  }
  for (const box of root.querySelectorAll('[data-for]')) {
    box.onchange = () => {
      field = fields.find(f => f.id === box.dataset.for);
      const next = structuredClone(draft);
      next.elements[field.id].visible[Number(box.dataset.profile)-1] = box.checked;
      change(next);
    };
  }
  $('x').onchange = $('y').onchange = () => {
    if (!$('x').value || !$('y').value) return render();
    change(moved(Number($('x').value),Number($('y').value)));
  };
  $('grid').onchange = () => { $('guides').hidden = !$('grid').checked; };
  $('safe').onchange = () => { $('margin').hidden = !$('safe').checked; };

  function point(event) {
    const rect = stage.getBoundingClientRect();
    return {
      x: Math.floor(columns * (event.clientX - rect.left) / rect.width),
      y: Math.floor(rows * (event.clientY - rect.top) / rect.height)
    };
  }
  stage.onpointerdown = event => {
    if (drag || event.button !== 0) return;
    stage.focus({preventScroll:true});
    const {x,y} = point(event);
    const hit = visibleFields(draft, profile).reverse().find(f =>
      y === f.y && x >= f.x && x < f.x + f.width);
    if (!hit) return;
    field = fields.find(f => f.id === hit.id);
    drag = {id:event.pointerId, offset:x-hit.x, before:draft};
    stage.setPointerCapture(event.pointerId);
    render();
  };
  stage.onpointermove = event => {
    if (drag?.id !== event.pointerId) return;
    const {x,y} = point(event);
    const next = moved(x - drag.offset,y);
    const a = draft.elements[field.id], b = next.elements[field.id];
    if (a.x === b.x && a.y === b.y) return;
    draft = next;
    render();
  };
  stage.onpointerup = event => {
    if (drag?.id !== event.pointerId) return;
    const before = drag.before;
    drag = undefined;
    const {x,y} = point(event);
    const valid = x >= 0 && x < columns && y >= 0 && y < rows;
    change(valid ? draft : before, before);
  };
  stage.onlostpointercapture = event => {
    if (drag?.id !== event.pointerId) return;
    draft = drag.before;
    drag = undefined;
    render();
  };

  dialog.onkeydown = event => {
    event.stopPropagation();
    if (event.key === 'Escape') return dismiss(event);
    if (drag || $('display').contains(event.target) || $('settings').contains(event.target) ||
        event.target.matches('input[type=search],input[type=number],select')) return;
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      return event.shiftKey ? history(redo,undo) : history(undo,redo);
    }
    const delta = {ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[event.key];
    if (!delta) return;
    event.preventDefault();
    const {x,y} = draft.elements[field.id];
    change(moved(x + delta[0],y + delta[1]));
  };
  dialog.onkeyup = event => event.stopPropagation();

  $('export').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(draft,null,2)], {type:'application/json'}));
    a.download = 'drones-bas-osd.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  $('import').onclick = () => $('file').click();
  $('file').onchange = async () => {
    const file = $('file').files[0];
    if (!file) return;
    $('file').value = '';
    try {
      if (file.size > 65536) throw new Error('Layout exceeds 64 KB.');
      const next = validateLayout(JSON.parse(await file.text()));
      if (closed) return;
      profile = next.activeProfile;
      change(next);
      $('message').textContent = 'Imported. Save to keep this layout.';
    } catch (error) {
      $('message').textContent = error instanceof SyntaxError ? 'Invalid JSON file.' : error.message;
    }
  };

  (document.fullscreenElement ?? document.body).append(host);
  stage.prepend(osd.canvas);
  render(warning);
  dialog.showModal();
  stage.focus({preventScroll:true});
  capture(url => {
    if (closed) return;
    stage.style.backgroundImage = 'linear-gradient(#06112235,#06112235),url("' + url + '")';
  });
  return () => close();
}
