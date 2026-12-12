// OOTD & Bag - the window (outfits, bag, history) and the button beside the chat box

import { ID, data, save, wear, uid, charName, charKey, cleanName, text, addHistory, settings, replaceData, normalize } from './store.js';
import { inject } from './prompt.js';

const CATEGORIES = ['Home', 'Date', 'Work', 'Party', 'Sleepwear', 'Other'];
const view = { tab: 'outfits', category: '', query: '', edit: null };

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const toast = (m, type = 'success') => window.toastr?.[type](m, '', { escapeHtml: true });
const root = () => document.getElementById('odb-window');
const isOpen = () => !!root() && !root().hidden;

function commit() { save(); inject(); render(); }

const button = (act, label, icon, id = '', cls = '') =>
    `<button type="button" class="odb-btn ${cls}" data-act="${act}" data-id="${esc(id)}"><i class="fa-solid ${icon}"></i><span>${label}</span></button>`;

function outfitCard(o, worn) {
    return `<article class="odb-card${worn ? ' is-on' : ''}">
        <div class="odb-row">
            ${o.image ? `<img class="odb-thumb" src="${esc(o.image)}" alt="">` : ''}
            <div class="odb-info">
                <b>${o.pinned ? '<i class="fa-solid fa-thumbtack"></i> ' : ''}${esc(o.name)}</b>
                <small>${esc([o.category, worn ? 'Wearing' : ''].filter(Boolean).join(' · '))}</small>
                <p>${esc(o.desc)}</p>
            </div>
        </div>
        <div class="odb-actions">
            ${button('wear', worn ? 'Take off' : 'Wear', worn ? 'fa-xmark' : 'fa-check', o.id, 'is-main')}
            ${button('pin', o.pinned ? 'Unpin' : 'Pin', 'fa-thumbtack', o.id)}
            ${button('edit', 'Edit', 'fa-pen', o.id)}
            ${button('copy', 'Copy', 'fa-copy', o.id)}
            ${button('delete', 'Delete', 'fa-trash', o.id, 'is-danger')}
        </div>
    </article>`;
}

function itemCard(i) {
    const gift = i.from ? `From ${i.from}${i.occasion ? ' · ' + i.occasion : ''}` : '';
    return `<article class="odb-card${i.carried ? ' is-on' : ''}">
        <div class="odb-info">
            <b>${esc(i.name)} <span class="odb-qty">x${i.qty}</span></b>
            <small>${esc(gift)}</small>
            <p>${esc(i.desc)}</p>
        </div>
        <label class="odb-check"><input type="checkbox" data-act="carry" data-id="${i.id}" ${i.carried ? 'checked' : ''}> Carry</label>
        <div class="odb-actions">
            ${button('use', 'Use', 'fa-hand', i.id, 'is-main')}
            ${button('give', 'Give', 'fa-gift', i.id)}
            ${button('edit', 'Edit', 'fa-pen', i.id)}
            ${button('delete', 'Delete', 'fa-trash', i.id, 'is-danger')}
        </div>
    </article>`;
}

function matches(x) {
    const q = view.query.toLowerCase();
    return !q || `${x.name} ${x.desc} ${x.category || ''}`.toLowerCase().includes(q);
}

function visibleOutfits(d) {
    return d.outfits
        .filter(o => (!view.category || o.category === view.category) && matches(o))
        .sort((a, b) => b.pinned - a.pinned);
}

function listHtml(d) {
    if (view.tab === 'history') {
        return d.history.map(h => `<article class="odb-card"><b>${h.type === 'give' ? 'Gave' : 'Received'} ${esc(h.item)}</b>
            <small>${esc([(h.type === 'give' ? 'To ' : 'From ') + h.who, h.note, h.date].filter(Boolean).join(' · '))}</small></article>`).join('')
            || '<p class="odb-empty">No history yet</p>';
    }
    const list = view.tab === 'outfits' ? visibleOutfits(d).map(o => outfitCard(o, o.id === d.worn)) : d.items.filter(matches).map(itemCard);
    return list.join('') || `<p class="odb-empty">${view.query || view.category ? 'No matches' : 'Nothing here yet. Tap Add to start.'}</p>`;
}

function field(name, label, value, type = 'text') {
    if (type === 'area') return `<label>${label}<textarea class="text_pole" name="${name}" rows="3">${esc(value)}</textarea></label>`;
    return `<label>${label}<input class="text_pole" type="${type}" name="${name}" value="${esc(value)}"${type === 'number' ? ' min="0" max="9999"' : ''}></label>`;
}

function formHtml() {
    const { kind, value: v } = view.edit;
    const check = (name, label) => `<label class="odb-check"><input type="checkbox" name="${name}" ${v[name] ? 'checked' : ''}> ${label}</label>`;
    let body;
    if (kind === 'outfit') {
        body = field('name', 'Outfit name', v.name)
            + field('desc', 'Full outfit description', v.desc, 'area')
            + `<label>Category<input class="text_pole" name="category" list="odb-cats" value="${esc(v.category)}"></label>
               <datalist id="odb-cats">${CATEGORIES.map(c => `<option value="${c}">`).join('')}</datalist>
               <label>Picture (optional)<input type="file" name="file" accept="image/*"></label>`
            + (v.image ? `<img class="odb-thumb" src="${esc(v.image)}" alt="">${check('dropImage', 'Remove picture')}` : '');
    } else {
        body = field('name', 'Item name', v.name)
            + field('desc', 'Description', v.desc, 'area')
            + field('qty', 'Quantity', v.qty ?? 1, 'number')
            + field('useText', 'Notification when used, e.g. Umbrella opened', v.useText)
            + (kind === 'gift' ? field('from', 'Given by', v.from) + field('occasion', 'Occasion', v.occasion) : '')
            + check('carried', 'Carry') + check('consumable', 'Quantity goes down on use');
    }
    return `<form class="odb-form">${body}<div class="odb-actions">
        <button type="submit" class="odb-btn is-main"><i class="fa-solid fa-floppy-disk"></i><span>Save</span></button>
        ${button('cancel', 'Cancel', 'fa-xmark')}</div></form>`;
}

export function render() {
    if (!isOpen()) return;
    const el = root();
    const d = data();
    const body = el.querySelector('.odb-body');
    const tab = (key, label) => `<button type="button" class="odb-tab${view.tab === key ? ' is-on' : ''}" data-tab="${key}">${label}</button>`;
    el.querySelector('.odb-tabs').innerHTML = tab('outfits', 'Outfits') + tab('items', 'Bag') + tab('history', 'History');

    if (view.edit) { body.innerHTML = formHtml(); return; }

    let tools = '';
    if (view.tab === 'outfits') {
        const cats = [...new Set(d.outfits.map(o => o.category).filter(Boolean))];
        if (view.category && !cats.includes(view.category)) view.category = '';
        tools = `<div class="odb-actions">${button('add', 'Add outfit', 'fa-plus', '', 'is-main')}${button('random', 'Random', 'fa-shuffle')}</div>
            <div class="odb-chips">${['', ...cats].map(c => `<button type="button" class="odb-chip${view.category === c ? ' is-on' : ''}" data-cat="${esc(c)}">${esc(c || 'All')}</button>`).join('')}</div>`;
    } else if (view.tab === 'items') {
        tools = `<div class="odb-actions">${button('add', 'Add item', 'fa-plus', '', 'is-main')}${button('receive', 'Receive', 'fa-gift')}</div>`;
    }
    const search = view.tab === 'history' ? '' : `<input type="search" class="text_pole odb-search" placeholder="Search" value="${esc(view.query)}">`;
    body.innerHTML = `${tools}${search}<div class="odb-list">${listHtml(d)}</div>`;
}

// Put text into the chat box, exactly as written. The person edits and sends it.
function toChat(message) {
    const box = document.getElementById('send_textarea');
    if (!box) return;
    box.value = box.value.trim() ? `${box.value.trimEnd()} ${message}` : message;
    box.dispatchEvent(new Event('input', { bubbles: true }));
}

// Shrink the picture so the settings file stays small.
async function readImage(file) {
    const img = await createImageBitmap(file);
    const scale = Math.min(1, 320 / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const g = canvas.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.8);
}

async function submit(form) {
    const { kind, value, owner } = view.edit;
    const f = new FormData(form);
    const name = cleanName(f.get('name'));
    if (!name) return toast('Enter a name first', 'info');
    const d = data();
    let entry;
    if (kind === 'outfit') {
        if (d.outfits.some(o => o.id !== value.id && o.name.toLowerCase() === name.toLowerCase())) return toast('An outfit with this name already exists', 'info');
        let image = f.get('dropImage') ? '' : value.image || '';
        const file = f.get('file');
        if (file?.size) {
            try { image = await readImage(file); } catch { return toast('Could not open this picture', 'error'); }
        }
        entry = { ...value, id: value.id || uid(), name, desc: text(f.get('desc'), 1500), category: text(f.get('category'), 30), image };
    } else {
        entry = {
            ...value, id: value.id || uid(), name, desc: text(f.get('desc')), qty: f.get('qty'),
            useText: text(f.get('useText')), carried: !!f.get('carried'), consumable: !!f.get('consumable'),
        };
        if (kind === 'gift') Object.assign(entry, { from: text(f.get('from'), 60), occasion: text(f.get('occasion'), 100) });
    }
    if (charKey() !== owner) return; // the chat changed while the picture was loading
    const list = kind === 'outfit' ? data().outfits : data().items;
    const at = list.findIndex(x => x.id === entry.id);
    if (at < 0) list.push(entry); else list[at] = entry;
    if (kind === 'gift') addHistory('receive', name, entry.from || charName(), entry.occasion);
    normalize(data());
    view.edit = null;
    commit();
}

function act(name, id) {
    const d = data();
    const isOutfit = view.tab === 'outfits';
    const list = isOutfit ? d.outfits : d.items;
    const x = list.find(v => v.id === id);
    const edit = (kind, value) => { view.edit = { kind, value, owner: charKey() }; render(); };

    if (name === 'add') return edit(isOutfit ? 'outfit' : 'item', isOutfit ? {} : { carried: true });
    if (name === 'receive') return edit('gift', { carried: true, from: charName() });
    if (name === 'cancel') { view.edit = null; return render(); }
    if (name === 'random') {
        const pool = visibleOutfits(d).filter(o => o.id !== d.worn);
        if (!pool.length) return toast('No other outfit to pick', 'info');
        const pick = pool[Math.floor(Math.random() * pool.length)];
        wear(pick.id);
        toast(`Wearing "${pick.name}"`);
        return commit();
    }
    if (!x) return;
    if (name === 'edit') return edit(isOutfit ? 'outfit' : 'item', x);
    if (name === 'wear') wear(d.worn === x.id ? '' : x.id);
    else if (name === 'pin') x.pinned = !x.pinned;
    else if (name === 'carry') x.carried = !x.carried;
    else if (name === 'copy') {
        let n = 2;
        while (d.outfits.some(o => o.name === `${x.name} ${n}`)) n++;
        d.outfits.push({ ...x, id: uid(), name: `${x.name} ${n}`, pinned: false });
    } else if (name === 'delete') {
        if (!window.confirm(`Delete "${x.name}"?`)) return;
        list.splice(list.indexOf(x), 1);
        if (d.worn === x.id) d.worn = '';
    } else if (name === 'use') {
        if (x.qty < 1) return toast('None left', 'info');
        if (x.consumable) x.qty -= 1;
        save(); inject();
        close(); // the window sits on the top layer and would cover the notification
        return toast(x.useText || `Used ${x.name}`, 'info');
    } else if (name === 'give') {
        if (x.qty < 1) return toast('None left', 'info');
        if (!window.confirm(`Give "${x.name}" to ${charName()}?`)) return;
        toChat(`hands ${x.name} to ${charName()}`);
        addHistory('give', x.name, charName());
        x.qty -= 1;
        if (!x.qty) list.splice(list.indexOf(x), 1);
        save(); inject();
        return close();
    }
    commit();
}

function build() {
    if (root()) return root();
    const el = document.createElement('div');
    el.id = 'odb-window';
    el.hidden = true;
    el.setAttribute('popover', 'manual');
    el.innerHTML = `<div class="odb-sheet" role="dialog" aria-modal="true" aria-label="OOTD & Bag">
        <header><b>OOTD &amp; Bag</b><button type="button" class="odb-btn" data-close aria-label="Close"><i class="fa-solid fa-xmark"></i></button></header>
        <nav class="odb-tabs"></nav>
        <div class="odb-body"></div>
    </div>`;
    document.body.appendChild(el);
    el.addEventListener('click', (e) => {
        e.stopPropagation(); // keep SillyTavern from treating taps here as taps outside its panels
        if (e.target === el || e.target.closest('[data-close]')) return close();
        const tab = e.target.closest('[data-tab]');
        if (tab) { Object.assign(view, { tab: tab.dataset.tab, query: '', category: '', edit: null }); return render(); }
        const cat = e.target.closest('[data-cat]');
        if (cat) { view.category = cat.dataset.cat; return render(); }
        const b = e.target.closest('[data-act]');
        if (b) act(b.dataset.act, b.dataset.id);
    });
    // Only the list is redrawn while typing, so the phone keyboard stays open.
    el.addEventListener('input', (e) => {
        if (!e.target.classList.contains('odb-search')) return;
        view.query = e.target.value;
        el.querySelector('.odb-list').innerHTML = listHtml(data());
    });
    el.addEventListener('submit', (e) => { e.preventDefault(); submit(e.target); });
    return el;
}

export function open() {
    if (!settings().enabled) return toast('OOTD & Bag is turned off', 'info');
    if (charKey() === 'none') return toast('Open a character chat first', 'info');
    const el = build();
    el.hidden = false;
    try { el.showPopover?.(); } catch { /* a plain fixed overlay still works */ }
    view.edit = null;
    render();
}

export function close() {
    const el = root();
    if (!el) return;
    try { el.hidePopover?.(); } catch { /* not shown as popover */ }
    el.hidden = true;
}

// Another chat was opened: drop any half-written form so it cannot land on the wrong character.
export function reset() {
    Object.assign(view, { query: '', category: '', edit: null });
    if (charKey() === 'none') close(); else render();
}

function exportData() {
    const blob = new Blob([JSON.stringify({ type: ID, data: data() }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `ootd-bag-${charName().replace(/[\\/:*?"<>|{}]/g, '') || 'character'}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

async function importData(file) {
    try {
        const json = JSON.parse(await file.text());
        if (json?.type !== ID) throw new Error('wrong file');
        if (!window.confirm(`Replace the data of ${charName()} with this file?`)) return;
        replaceData(json.data);
        inject();
        render();
        toast('Imported');
    } catch {
        toast('This is not an OOTD & Bag file', 'error');
    }
}

export function setupPanel(tries = 0) {
    const host = document.getElementById('extensions_settings2') || document.getElementById('extensions_settings');
    if (!host) { if (tries < 20) setTimeout(() => setupPanel(tries + 1), 300); return; }
    if (document.getElementById('odb-panel')) return;
    const toggle = (k, label) => `<label class="checkbox_label"><input type="checkbox" data-setting="${k}" ${settings()[k] ? 'checked' : ''}><span>${label}</span></label>`;
    host.insertAdjacentHTML('beforeend', `<div id="odb-panel"><div class="inline-drawer">
        <div class="inline-drawer-toggle inline-drawer-header"><b>OOTD &amp; Bag</b><div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div></div>
        <div class="inline-drawer-content">
            ${toggle('enabled', 'Enable')}
            ${toggle('send', 'Tell the model my outfit and carried items')}
            ${toggle('notice', 'Characters may react to a new outfit')}
            ${toggle('autoTag', 'Model can change outfits (ootd tag)')}
            <div class="odb-actions">
                <button type="button" class="menu_button" data-panel="open">Open</button>
                <button type="button" class="menu_button" data-panel="export">Export</button>
                <button type="button" class="menu_button" data-panel="import">Import</button>
            </div>
            <input type="file" accept=".json,application/json" hidden>
        </div></div></div>`);
    const panel = document.getElementById('odb-panel');
    const file = panel.querySelector('input[type="file"]');
    panel.addEventListener('change', (e) => {
        const k = e.target.dataset.setting;
        if (k) {
            settings()[k] = e.target.checked;
            save(); inject(); placeButton();
        } else if (e.target === file && file.files[0]) {
            importData(file.files[0]).finally(() => { file.value = ''; });
        }
    });
    panel.addEventListener('click', (e) => {
        const what = e.target.closest('[data-panel]')?.dataset.panel;
        if (!what) return;
        e.stopPropagation();
        if (what === 'open') return open();
        if (charKey() === 'none') return toast('Open a character chat first', 'info');
        if (what === 'export') exportData(); else file.click();
    });
}

export function placeButton(tries = 0) {
    let b = document.getElementById('odb-button');
    if (!b) {
        const wand = document.getElementById('extensionsMenuButton');
        const host = wand?.parentElement || document.getElementById('leftSendForm');
        if (!host) { if (tries < 40) setTimeout(() => placeButton(tries + 1), 500); return; }
        b = document.createElement('div');
        b.id = 'odb-button';
        b.className = 'fa-solid fa-bag-shopping interactable';
        b.tabIndex = 0;
        b.title = 'OOTD & Bag';
        b.setAttribute('role', 'button');
        b.setAttribute('aria-label', 'OOTD & Bag');
        b.addEventListener('click', (e) => { e.stopPropagation(); open(); });
        b.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
        host.appendChild(b);
        const orders = [...host.children].map(c => parseInt(getComputedStyle(c).order, 10) || 0);
        b.style.order = String(Math.max(0, ...orders) + 1);
    }
    b.style.display = settings().enabled ? '' : 'none';
}
