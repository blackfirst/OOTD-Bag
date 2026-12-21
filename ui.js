// LOAD ORDER 5/5: interface
// OOTD & Bag - the window (outfits, bag, history) and the button beside the chat box

import {
    ID,
    data,
    save,
    wear,
    uid,
    charName,
    charKey,
    cleanName,
    text,
    diaryDate,
    addHistory,
    settings,
    replaceData,
    normalize,
    presets,
    applyPreset,
    condition,
    wearNothing,
} from './store.js';
import { inject } from './prompt.js';
import { scanChat } from './gifts.js';

/* ===== 1. CONSTANTS AND STATE ===== */
const CATEGORIES = [
    'Everyday',
    'Casual',
    'Home',
    'Sleepwear',
    'Lounge',
    'Work',
    'School',
    'Uniform',
    'Formal',
    'Party',
    'Date',
    'Wedding',
    'Street',
    'Sporty',
    'Gym',
    'Swimwear',
    'Beach',
    'Travel',
    'Outdoor',
    'Summer',
    'Winter',
    'Rainy',
    'Festival',
    'Traditional',
    'Vintage',
    'Stage',
    'Cosplay',
    'Fantasy',
    'Other',
];
const SORTS = [
    ['az', 'A-Z'],
    ['za', 'Z-A'],
    ['tag', 'Tag'],
    ['old', 'Oldest'],
    ['new', 'Newest'],
];
const view = { tab: 'quick', category: '', query: '', edit: null, flipped: new Set(['looks']), peek: '' };

/* ===== ICONS: one outline set so everything matches (24px grid, drawn with currentColor) ===== */
const ICONS = {
    outfit: '<path d="M8.5 3.5 3.6 6a1 1 0 0 0-.5 1.2l1.4 3.6a1 1 0 0 0 1.2.6L7 11v8a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2v-8l1.3.4a1 1 0 0 0 1.2-.6l1.4-3.6a1 1 0 0 0-.5-1.2l-4.9-2.5a3.5 3.5 0 0 1-7 0Z"/>',
    accessory: '<circle cx="12" cy="14.5" r="6.5"/><path d="M9.2 5.2 10.5 3h3l1.3 2.2L12 8Z"/>',
    underwear: '<path d="M3.5 6h17v4.5c-4.2.5-6.5 3.2-6.5 7.5h-4c0-4.3-2.3-7-6.5-7.5Z"/><path d="M3.5 9h17"/>',
    item: '<path d="m12 3 8 4.3v9.4L12 21l-8-4.3V7.3Z"/><path d="m4 7.3 8 4.4 8-4.4M12 11.7V21"/>',
    gift: '<rect x="3.5" y="8" width="17" height="4.5" rx="1.5"/><path d="M5 12.5V19a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6.5M12 8v13"/><path d="M12 8c-.8-3-2.4-5-4.2-5a2.5 2.5 0 0 0 0 5M12 8c.8-3 2.4-5 4.2-5a2.5 2.5 0 0 1 0 5"/>',
    bolt: '<path d="M13 3 5 13.5h6L11 21l8-10.5h-6Z"/>',
    bag: '<path d="M6 8h12a1 1 0 0 1 1 .9l1 10a2 2 0 0 1-2 2.1H6a2 2 0 0 1-2-2.1l1-10A1 1 0 0 1 6 8Z"/><path d="M8.5 11V7a3.5 3.5 0 0 1 7 0v4"/>',
    history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
};
const ico = (name) => `<svg class="odb-ico" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ''}</svg>`;

/* ===== 2. HELPERS ===== */
const esc = (v) =>
    String(v ?? '').replace(
        /[&<>"']/g,
        (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
const toast = (m, type = 'success') => window.toastr?.[type](m, '', { escapeHtml: true });
const root = () => document.getElementById('odb-window');
const isOpen = () => !!root() && !root().hidden;

function commit() {
    save();
    inject();
    render();
}

const button = (act, label, icon, id = '', cls = '') =>
    `<button type="button" class="odb-btn ${cls}" data-act="${act}" data-id="${esc(id)}"><i class="fa-solid ${icon}"></i><span>${label}</span></button>`;
// Icon-only button; the label stays available to screen readers and on hover.
const iconButton = (act, label, icon, id = '', cls = '') =>
    `<button type="button" class="odb-btn odb-icon ${cls}" data-act="${act}" data-id="${esc(id)}" title="${label}" aria-label="${label}"><i class="fa-solid ${icon}"></i></button>`;
const tile = (icon) => `<span class="odb-thumb">${ico(icon)}</span>`;
const pill = (label, cls = '') => (label ? `<span class="odb-pill ${cls}">${esc(label)}</span>` : '');
const empty = (icon, label) => `<div class="odb-empty">${ico(icon)}<p>${label}</p></div>`;

// Only outfits have a tag (their category); every other list falls back to name order.
const sortKey = (kind) => (settings().sort === 'tag' && kind !== 'outfit' ? 'az' : settings().sort);
const byText = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });

// Lists are stored oldest first (the diary is stored newest first), so the position is the age.
function sortList(list, kind) {
    const age = new Map(list.map((x, n) => [x, kind === 'history' ? -n : n]));
    const label = (x) => x.name ?? x.item;
    const tag = (x) => x.category || '';
    const order = {
        az: (a, b) => byText(label(a), label(b)),
        za: (a, b) => byText(label(b), label(a)),
        tag: (a, b) => !tag(a) - !tag(b) || byText(tag(a), tag(b)) || byText(label(a), label(b)),
        old: (a, b) => age.get(a) - age.get(b),
        new: (a, b) => age.get(b) - age.get(a),
    }[sortKey(kind)];
    return [...list].sort(order);
}

// Plain text chips (categories) follow A-Z and Z-A, and keep their own order otherwise.
function sortNames(names) {
    const way = { az: 1, za: -1 }[settings().sort];
    return way ? [...names].sort((a, b) => way * byText(a, b)) : names;
}

// Pinned outfits always stay first, in the chosen order.
const sortOutfits = (list) => sortList(list, 'outfit').sort((a, b) => b.pinned - a.pinned);

function sortBar(kind) {
    const now = sortKey(kind);
    const chips = SORTS.filter(([v]) => v !== 'tag' || kind === 'outfit')
        .map(
            ([v, l]) =>
                `<button type="button" class="odb-chip${v === now ? ' is-on' : ''}" data-sort="${v}" aria-pressed="${v === now}">${l}</button>`,
        )
        .join('');
    return `<div class="odb-sortbar"><span>Sort</span>${scrollRow('sort', chips, 'odb-chips')}</div>`;
}

// Put text into the chat box, exactly as written. The person edits and sends it.
function toChat(message) {
    const box = document.getElementById('send_textarea');
    if (!box) return;
    box.value = box.value.trim() ? `${box.value.trimEnd()} ${message}` : message;
    box.dispatchEvent(new Event('input', { bubbles: true }));
}

/* ===== 3. TEMPLATES ===== */
const wornName = (d) => d.outfits.find((o) => o.id === d.worn)?.name || '';

// Cards start folded, sections start open; tapping the arrow flips either one.
const foldButton = (key, open) =>
    iconButton('fold', open ? 'Collapse' : 'Expand', open ? 'fa-chevron-up' : 'fa-chevron-down', key);
const section = (key, label, inner) => {
    const open = !view.flipped.has(key);
    return `<section class="odb-sec"><button type="button" class="odb-fold" data-act="fold" data-id="${key}" aria-expanded="${open}">
        <span>${label}</span><i class="fa-solid ${open ? 'fa-chevron-up' : 'fa-chevron-down'}"></i></button>${open ? inner : ''}</section>`;
};

function outfitCard(o, worn) {
    const open = view.flipped.has(o.id);
    return `<article class="odb-card${worn ? ' is-on' : ''}">
        <div class="odb-row">
            ${tile('outfit')}
            <div class="odb-info">
                <b>${esc(o.name)}</b>
                <div class="odb-pills">${worn ? pill('Wearing', 'is-accent') : ''}${pill(o.category)}${o.from ? pill('From ' + o.from) : ''}</div>
            </div>
            ${foldButton(o.id, open)}
        </div>
        ${
            open
                ? `${o.desc ? `<p class="odb-desc">${esc(o.desc)}</p>` : ''}
        <div class="odb-foot">
            ${button('wear', worn ? 'Take off' : 'Wear', worn ? 'fa-xmark' : 'fa-check', o.id, worn ? 'is-grow' : 'is-main is-grow')}
            ${iconButton('pin', o.pinned ? 'Unpin' : 'Pin', 'fa-thumbtack', o.id, o.pinned ? 'is-pinned' : '')}
            ${iconButton('edit', 'Edit', 'fa-pen', o.id)}
            ${iconButton('copy', 'Copy', 'fa-copy', o.id)}
            ${iconButton('delete', 'Delete', 'fa-trash', o.id, 'is-danger')}
        </div>`
                : ''
        }
    </article>`;
}

function itemCard(i) {
    const open = view.flipped.has(i.id);
    const gift = i.from ? `From ${i.from}${i.occasion ? ' · ' + i.occasion : ''}` : '';
    return `<article class="odb-card${i.carried ? ' is-on' : ''}">
        <div class="odb-row">
            ${tile(i.from ? 'gift' : 'item')}
            <div class="odb-info">
                <b>${esc(i.name)}</b>
                <div class="odb-pills">${pill('x' + i.qty, i.qty ? '' : 'is-out')}${i.maxDur ? pill(`${condition(i)} ${i.dur}/${i.maxDur}`, i.dur ? '' : 'is-out') : ''}${pill(gift)}</div>
            </div>
            <label class="odb-switch"><input type="checkbox" data-act="carry" data-id="${i.id}" ${i.carried ? 'checked' : ''}><span>Carry</span></label>
            ${foldButton(i.id, open)}
        </div>
        ${
            open
                ? `${i.desc ? `<p class="odb-desc">${esc(i.desc)}</p>` : ''}
        <div class="odb-foot">
            ${button('use', 'Use', 'fa-hand', i.id, 'is-main is-grow')}
            ${i.maxDur && i.dur < i.maxDur ? iconButton('repair', 'Repair', 'fa-screwdriver-wrench', i.id) : ''}
            ${button('give', 'Give', 'fa-gift', i.id)}
            ${iconButton('edit', 'Edit', 'fa-pen', i.id)}
            ${iconButton('delete', 'Delete', 'fa-trash', i.id, 'is-danger')}
        </div>`
                : ''
        }
    </article>`;
}

function matches(x) {
    const q = view.query.toLowerCase();
    return !q || `${x.name} ${x.desc} ${x.category || ''}`.toLowerCase().includes(q);
}

function visibleOutfits(d) {
    return sortOutfits(d.outfits.filter((o) => (!view.category || o.category === view.category) && matches(o)));
}

function accessoryCard(i) {
    const open = view.flipped.has(i.id);
    return `<article class="odb-card${i.carried ? ' is-on' : ''}">
        <div class="odb-row">
            ${tile(i.from ? 'gift' : i.underwear ? 'underwear' : 'accessory')}
            <div class="odb-info"><b>${esc(i.name)}</b>
                <div class="odb-pills">${i.carried ? pill('Wearing', 'is-accent') : ''}${pill(i.from ? 'From ' + i.from : '')}</div></div>
            ${foldButton(i.id, open)}
        </div>
        ${open && i.desc ? `<p class="odb-desc">${esc(i.desc)}</p>` : ''}
        <div class="odb-foot">
            ${button('carry', i.carried ? 'Take off' : 'Wear', i.carried ? 'fa-xmark' : 'fa-check', i.id, i.carried ? 'is-grow' : 'is-main is-grow')}
            ${open ? iconButton('give', 'Give', 'fa-gift', i.id) + iconButton('edit', 'Edit', 'fa-pen', i.id) + iconButton('delete', 'Delete', 'fa-trash', i.id, 'is-danger') : ''}
        </div>
    </article>`;
}

function closetHtml(d) {
    const outfits = visibleOutfits(d)
        .map((o) => outfitCard(o, o.id === d.worn))
        .join('');
    const acc = sortList(
        d.items.filter((i) => i.accessory && matches(i)),
        'accessory',
    )
        .map(accessoryCard)
        .join('');
    const und = sortList(
        d.items.filter((i) => i.underwear && matches(i)),
        'underwear',
    )
        .map(accessoryCard)
        .join('');
    const none =
        view.query || view.category
            ? empty('search', 'No matches')
            : empty('outfit', 'Your closet is empty. Tap Add look.');
    return (
        section('outfitList', 'Outfits', outfits || none) +
        section('undList', 'Underwear', button('addUnd', 'Add underwear', 'fa-plus') + und) +
        section('accList', 'Accessories', button('addAcc', 'Add accessory', 'fa-plus') + acc)
    );
}

function listHtml(d) {
    if (view.tab === 'history') {
        const entry = (h) => `<article class="odb-card odb-log">
            <span class="odb-thumb">${ico('gift')}</span>
            <div class="odb-info"><b>${h.type === 'give' ? 'Gave' : 'Received'} ${esc(h.item)}</b>
            <small>${esc([h.who && (h.type === 'give' ? 'To ' : 'From ') + h.who, h.note, h.date].filter(Boolean).join(' · '))}</small>
            ${h.look ? `<small class="odb-look">${esc(h.look)}</small>` : ''}</div>
            ${iconButton('editLog', 'Edit entry', 'fa-pen', h.id)}
            ${iconButton('deleteLog', 'Delete entry', 'fa-trash', h.id, 'is-danger')}</article>`;
        const group = (type, label) => {
            const rows = sortList(
                d.history.filter((h) => h.type === type),
                'history',
            );
            return rows.length ? section(type, `${label} (${rows.length})`, rows.map(entry).join('')) : '';
        };
        return (
            group('receive', 'Received') + group('give', 'Gave') ||
            empty('history', 'Your style diary is empty. Tap Add entry.')
        );
    }
    if (view.tab === 'outfits') return closetHtml(d);
    const list = sortList(
        d.items.filter((i) => !i.accessory && !i.underwear && matches(i)),
        'item',
    ).map(itemCard);
    if (list.length) return list.join('');
    if (view.query || view.category) return empty('search', 'No matches');
    return empty('bag', 'Your bag is empty.');
}

function field(name, label, value, type = 'text') {
    if (type === 'area')
        return `<label>${label}<textarea class="text_pole" name="${name}" rows="3">${esc(value)}</textarea></label>`;
    return `<label>${label}<input class="text_pole" autocomplete="off" type="${type}" name="${name}" value="${esc(value)}"${type === 'number' ? ' min="0" max="9999"' : ''}></label>`;
}

function selectField(name, label, value, options) {
    return `<label>${label}<select class="text_pole" name="${name}">${options.map(([v, l]) => `<option value="${v}"${v === value ? ' selected' : ''}>${l}</option>`).join('')}</select></label>`;
}

function diaryFormHtml(v) {
    return (
        field('odbTitle', 'Item name', v.item) +
        selectField('type', 'Type', v.type, [
            ['receive', 'Received'],
            ['give', 'Gave'],
        ]) +
        field('who', 'Person (given by, or given to)', v.who) +
        field('note', 'Note', v.note) +
        field(
            'look',
            'Look (also saved as the item description when added to Bag, Closet or Accessories)',
            v.look,
            'area',
        ) +
        field('date', 'Date', v.date) +
        (v.id
            ? ''
            : selectField('target', 'Also add to (received entries only)', v.target || 'item', [
                  ['item', 'Bag'],
                  ['outfit', 'Closet (outfit)'],
                  ['underwear', 'Closet (underwear)'],
                  ['accessory', 'Accessories'],
                  ['none', 'Diary only'],
              ]))
    );
}

// Accessories that go on together with an outfit.
function pairedAccessoriesHtml(v) {
    const accs = sortList(
        data().items.filter((i) => i.accessory),
        'accessory',
    );
    if (!accs.length) return `<p class="odb-desc">Add an accessory first, then you can pair it with this outfit.</p>`;
    const on = new Set(v.acc || []);
    return `<fieldset class="odb-linkbox"><legend>Goes with (worn automatically with this outfit)</legend>${accs
        .map(
            (a) =>
                `<label class="odb-check"><input type="checkbox" name="acc" value="${esc(a.id)}" ${on.has(a.id) ? 'checked' : ''}> ${esc(a.name)}</label>`,
        )
        .join('')}</fieldset>`;
}

function formHtml() {
    const { kind, value: v } = view.edit;
    const check = (name, label) =>
        `<label class="odb-check"><input type="checkbox" name="${name}" ${v[name] ? 'checked' : ''}> ${label}</label>`;
    let body;
    if (kind === 'diary') {
        body = diaryFormHtml(v);
    } else if (kind === 'outfit') {
        body =
            field('odbTitle', 'Outfit name', v.name) +
            field('desc', 'Full outfit description', v.desc, 'area') +
            field('category', 'Category (tap one below or type your own)', v.category) +
            scrollRow(
                'categories',
                sortNames(CATEGORIES)
                    .map(
                        (c) =>
                            `<button type="button" class="odb-chip${v.category === c ? ' is-on' : ''}" data-pick="${c}">${c}</button>`,
                    )
                    .join(''),
                'odb-chips',
            ) +
            field('from', 'Given by (leave empty if not a gift)', v.from) +
            field('occasion', 'Occasion', v.occasion) +
            pairedAccessoriesHtml(v);
    } else {
        body =
            field('odbTitle', 'Item name', v.name) +
            field('desc', 'Description', v.desc, 'area') +
            field('qty', 'Quantity', v.qty ?? 1, 'number') +
            field('useText', 'Notification when used, e.g. Umbrella opened', v.useText) +
            field('from', 'Given by (leave empty if not a gift)', v.from) +
            field('occasion', 'Occasion', v.occasion) +
            check('accessory', 'Accessory (kept in Closet)') +
            check('underwear', 'Underwear (kept in Closet)') +
            check('carried', 'Wear or carry now') +
            check('consumable', 'Quantity goes down on use') +
            field('maxDur', 'Durability in uses (0 = never wears out)', v.maxDur ?? 0, 'number');
    }
    const labels = { outfit: 'outfit', gift: 'gift', diary: 'diary entry', item: 'item' };
    const title = `${v.id ? 'Edit' : 'New'} ${labels[kind] || 'item'}`;
    return `<form class="odb-form"><h3>${title}</h3>${body}<div class="odb-foot odb-savebar">
        <button type="submit" class="odb-btn is-main is-grow"><i class="fa-solid fa-floppy-disk"></i><span>Save</span></button>
        ${button('cancel', 'Cancel', 'fa-xmark')}</div></form>`;
}

/* ===== 4. SCREENS ===== */
// A tile on the Quick Fit screen. `attr` decides what a tap does.
function quickTile(attr, label, icon, on) {
    return `<button type="button" class="odb-quick${on ? ' is-on' : ''}" ${attr} aria-pressed="${!!on}">
        ${tile(icon)}<span>${esc(label)}</span></button>`;
}

// One line that scrolls left and right. `key` keeps its position between redraws.
const scrollRow = (key, inner, cls = 'odb-strip') => `<div class="${cls}" data-row="${key}">${inner}</div>`;

// "Outfit off" and "Nude" are not looks, so they live in a bar at the bottom edge, apart from the real outfits.
function renderDock(d, show) {
    const dock = root().querySelector('.odb-dock');
    dock.hidden = !show;
    if (!show) return (dock.innerHTML = '');
    const btn = (attr, label, icon, on) =>
        `<button type="button" class="odb-dockbtn${on ? ' is-on' : ''}" ${attr} aria-pressed="${!!on}"><i class="fa-solid ${icon}"></i><span>${label}</span></button>`;
    dock.innerHTML =
        btn('data-quick=""', 'Outfit off', 'fa-ban', !d.worn && !d.bare) +
        btn('data-nothing="1"', 'Nude', 'fa-circle-minus', d.bare);
}

// Tapping an outfit wears it and closes the window; underwear and accessories toggle in place.
function renderQuick(d, body) {
    const looks = sortList(presets(), 'look')
        .map(
            (p) => `<span class="odb-preset">
        <button type="button" class="odb-chip" data-act="usePreset" data-id="${p.id}">${esc(p.name)}</button>
        <button type="button" class="odb-chip" data-act="dropPreset" data-id="${p.id}" aria-label="Remove look"><i class="fa-solid fa-xmark"></i></button></span>`,
        )
        .join('');

    const outfits = sortOutfits(d.outfits)
        .map(
            (
                o,
            ) => `<div class="odb-qwrap">${quickTile(`data-quick="${o.id}" title="${esc(o.desc || o.name)}"`, o.name, 'outfit', d.worn === o.id)}
            <button type="button" class="odb-peekbtn${view.peek === o.id ? ' is-on' : ''}" data-act="peek" data-id="${o.id}" title="What does it look like?" aria-label="What does ${esc(o.name)} look like?" aria-pressed="${view.peek === o.id}"><i class="fa-solid fa-circle-info"></i></button></div>`,
        )
        .join('');
    const pairedOf = (o) =>
        sortList(
            (o.acc || []).map((id) => d.items.find((i) => i.id === id && i.accessory)).filter(Boolean),
            'accessory',
        );
    const peeked = d.outfits.find((o) => o.id === view.peek);
    const peek = peeked
        ? `<article class="odb-card odb-peek">
            <div class="odb-row">
                <div class="odb-info"><b>${esc(peeked.name)}</b>
                    <div class="odb-pills">${d.worn === peeked.id ? pill('Wearing', 'is-accent') : ''}${pill(peeked.category)}${peeked.from ? pill('From ' + peeked.from) : ''}</div></div>
                ${iconButton('peek', 'Close preview', 'fa-xmark', peeked.id)}</div>
            <p class="odb-desc">${peeked.desc ? esc(peeked.desc) : 'No description yet. Tap Edit and write what it looks like.'}</p>
            ${
                pairedOf(peeked).length
                    ? `<div class="odb-pills"><span class="odb-pill">Goes with</span>${pairedOf(peeked)
                          .map((a) => pill(a.name, 'is-accent'))
                          .join('')}</div>`
                    : ''
            }
            <div class="odb-foot">
                <button type="button" class="odb-btn is-main is-grow" data-quick="${peeked.id}"><i class="fa-solid fa-check"></i><span>${d.worn === peeked.id ? 'Keep wearing' : 'Wear'}</span></button>
                ${iconButton('edit', 'Edit', 'fa-pen', peeked.id)}</div>
        </article>`
        : '';

    // Only offer what can be used right now.
    const canSave = d.outfits.some((o) => o.id === d.worn) || d.items.some((i) => i.carried);
    const canSaveAll = [...d.outfits, ...d.items].some((x) => !x.from);

    // What is on right now: the outfit, its description, underwear and accessories.
    const wornOutfitNow = d.outfits.find((o) => o.id === d.worn);
    const allAcc = sortList(
        d.items.filter((i) => i.accessory),
        'accessory',
    );
    const allUnd = sortList(
        d.items.filter((i) => i.underwear),
        'underwear',
    );
    const onAcc = allAcc.filter((i) => i.carried);
    const onUnd = allUnd.filter((i) => i.carried);
    const nowOpen = view.flipped.has('nowDesc');
    const nowLine = (icon, list) =>
        list.length
            ? `<div class="odb-nowline">${ico(icon)}<span>${list.map((a) => esc(a.name)).join(' · ')}</span></div>`
            : '';
    const nowCard = `<article class="odb-now-card">
            <div class="odb-nowhead">
                <div class="odb-info"><small>Wearing now</small>
                    <b>${wornOutfitNow ? esc(wornOutfitNow.name) : d.bare ? 'Nothing' : 'No outfit'}</b></div>
                ${canSave ? iconButton('savePreset', 'Save current look', 'fa-bookmark') : ''}
                ${canSaveAll ? iconButton('saveAll', 'Save everything', 'fa-box-archive') : ''}
            </div>
            ${wornOutfitNow?.desc ? `<p class="odb-desc odb-nowdesc${nowOpen ? '' : ' odb-clamp'}" data-act="fold" data-id="nowDesc" title="Tap to ${nowOpen ? 'shrink' : 'read all'}">${esc(wornOutfitNow.desc)}</p>` : ''}
            ${nowLine('accessory', onAcc)}${nowLine('underwear', onUnd)}
        </article>`;
    const under = allUnd.map((i) => quickTile(`data-underwear="${i.id}"`, i.name, 'underwear', i.carried)).join('');
    const accessories = allAcc
        .map((i) => quickTile(`data-act="carry" data-id="${i.id}"`, i.name, 'accessory', i.carried))
        .join('');
    const addUnderwear = quickTile('data-act="addUnd"', 'Add', 'plus', false).replace('odb-quick', 'odb-quick is-add');
    const addAccessory = quickTile('data-act="addAcc"', 'Add', 'plus', false).replace('odb-quick', 'odb-quick is-add');

    body.innerHTML =
        sortBar('outfit') +
        nowCard +
        (d.outfits.length
            ? ''
            : empty('outfit', 'No looks yet.') +
              `<div class="odb-foot">${button('addLook', 'Add look', 'fa-plus', '', 'is-main is-grow')}</div>`) +
        section('fits', 'Outfits', scrollRow('fits', outfits) + peek) +
        section('accQuick', 'Accessories', scrollRow('accessories', accessories + addAccessory)) +
        section('underQuick', 'Underwear', scrollRow('under', under + addUnderwear)) +
        (looks ? section('looks', 'My Looks', scrollRow('looks', looks, 'odb-presets')) : '');
}

export function render() {
    if (!isOpen()) return;
    const el = root();
    const d = data();
    const body = el.querySelector('.odb-body');
    const scrolled = new Map([...body.querySelectorAll('[data-row]')].map((row) => [row.dataset.row, row.scrollLeft]));
    const restore = () =>
        body.querySelectorAll('[data-row]').forEach((row) => {
            row.scrollLeft = scrolled.get(row.dataset.row) || 0;
        });
    const tab = (key, label, icon) =>
        `<button type="button" class="odb-tab${view.tab === key ? ' is-on' : ''}" data-tab="${key}" aria-pressed="${view.tab === key}">${ico(icon)}<span>${label}</span></button>`;
    el.querySelector('.odb-tabs').innerHTML =
        tab('quick', 'Quick Fit', 'bolt') +
        tab('outfits', 'Closet', 'outfit') +
        tab('items', 'Bag', 'bag') +
        tab('history', 'Diary', 'history');
    const worn = d.outfits.find((o) => o.id === d.worn);
    const carried = d.items.filter((i) => !i.accessory && !i.underwear && i.carried && i.qty > 0).length;
    el.querySelector('.odb-now').textContent =
        `${worn ? 'Wearing ' + worn.name : d.bare ? 'Nude' : 'No look on'} · ${carried} in bag`;

    body.classList.toggle('is-quick', !view.edit && view.tab === 'quick');
    renderDock(d, !view.edit && view.tab === 'quick');
    if (view.edit) {
        body.innerHTML = formHtml();
        return restore();
    }
    if (view.tab === 'quick') {
        renderQuick(d, body);
        return restore();
    }

    let tools = '';
    if (view.tab === 'outfits') {
        const cats = [...new Set(d.outfits.map((o) => o.category).filter(Boolean))];
        if (view.category && !cats.includes(view.category)) view.category = '';
        tools = `<div class="odb-foot">${button('add', 'Add look', 'fa-plus', '', 'is-main is-grow')}${button('random', 'Shuffle', 'fa-shuffle')}</div>
            ${sortBar('outfit')}
            ${scrollRow('filters', ['', ...sortNames(cats)].map((c) => `<button type="button" class="odb-chip${view.category === c ? ' is-on' : ''}" data-cat="${esc(c)}">${esc(c || 'All')}</button>`).join(''), 'odb-chips')}`;
    } else if (view.tab === 'history') {
        tools = `<div class="odb-foot">${button('addLog', 'Add entry', 'fa-plus', '', 'is-main is-grow')}</div>${sortBar('history')}`;
    } else if (view.tab === 'items') {
        tools = `<div class="odb-foot">${button('add', 'Pack item', 'fa-plus', '', 'is-main is-grow')}${button('receive', 'Got a gift', 'fa-gift')}${iconButton('scan', 'Scan chat for gifts', 'fa-magnifying-glass')}</div>${sortBar('item')}`;
    }
    const search =
        view.tab === 'history'
            ? ''
            : `<input type="search" autocomplete="off" name="odb-search" class="text_pole odb-search" placeholder="Search" value="${esc(view.query)}">`;
    body.innerHTML = `${tools}${search}<div class="odb-list">${listHtml(d)}</div>`;
    restore();
}

/* ===== 5. ACTIONS ===== */
function submit(form) {
    const { kind, value, owner } = view.edit;
    const f = new FormData(form);
    const name = cleanName(f.get('odbTitle'));
    if (!name) return toast('Enter a name first', 'info');
    if (kind === 'diary') return saveLog(value, f, name, owner);
    const d = data();
    let entry;
    if (kind === 'outfit') {
        if (d.outfits.some((o) => o.id !== value.id && o.name.toLowerCase() === name.toLowerCase()))
            return toast('An outfit with this name already exists', 'info');
        entry = {
            ...value,
            id: value.id || uid(),
            name,
            desc: text(f.get('desc'), 1500),
            category: text(f.get('category'), 30),
            from: text(f.get('from'), 60),
            occasion: text(f.get('occasion'), 100),
            acc: f
                .getAll('acc')
                .map(String)
                .filter((id) => data().items.some((i) => i.id === id && i.accessory)),
        };
    } else {
        entry = {
            ...value,
            id: value.id || uid(),
            name,
            desc: text(f.get('desc')),
            qty: f.get('qty'),
            useText: text(f.get('useText')),
            carried: !!f.get('carried'),
            accessory: !f.get('underwear') && !!f.get('accessory'),
            underwear: !!f.get('underwear'),
            consumable: !!f.get('consumable'),
            maxDur: f.get('maxDur'),
            dur: Number(f.get('maxDur')) === value.maxDur ? value.dur : f.get('maxDur'), // new limit = fresh item
        };
        Object.assign(entry, { from: text(f.get('from'), 60), occasion: text(f.get('occasion'), 100) });
    }
    if (charKey() !== owner) return; // the chat changed while the form was open
    const list = kind === 'outfit' ? data().outfits : data().items;
    const at = list.findIndex((x) => x.id === entry.id);
    if (at < 0) list.push(entry);
    else list[at] = entry;
    if (kind === 'gift' || (entry.from && !value.from))
        addHistory('receive', name, entry.from || charName(), entry.occasion, entry.desc);
    normalize(data());
    view.edit = null;
    commit();
}

// Diary entries only change the diary. The bag and closet are not touched.
function saveLog(value, f, item, owner) {
    if (charKey() !== owner) return; // the chat changed while the form was open
    const entry = {
        id: value.id || uid(),
        type: f.get('type') === 'give' ? 'give' : 'receive',
        item,
        who: text(f.get('who'), 60),
        note: text(f.get('note'), 100),
        look: text(f.get('look'), 500),
        date: text(f.get('date'), 40) || diaryDate(),
    };
    const list = data().history;
    const at = list.findIndex((h) => h.id === entry.id);
    if (at < 0) list.unshift(entry);
    else list[at] = entry;
    if (at < 0 && entry.type === 'receive') collect(entry, f.get('target'));
    normalize(data());
    view.edit = null;
    commit();
}

// Adds the received thing to the Bag, Closet or Accessories. Skips what is already owned.
function collect(entry, target) {
    if (!['item', 'outfit', 'underwear', 'accessory'].includes(target)) return;
    const d = data();
    const outfit = target === 'outfit';
    const list = outfit ? d.outfits : d.items;
    if (list.some((x) => x.name.toLowerCase() === entry.item.toLowerCase()))
        return toast(`"${entry.item}" is already in your collection`, 'info');
    const base = {
        id: uid(),
        name: entry.item,
        desc: entry.look || entry.note,
        from: entry.who || charName(),
        occasion: '',
    };
    list.push(
        outfit
            ? base
            : {
                  ...base,
                  qty: 1,
                  carried: target !== 'underwear',
                  accessory: target === 'accessory',
                  underwear: target === 'underwear',
              },
    );
    toast(
        `Added "${entry.item}" to ${{ item: 'your Bag', outfit: 'your Closet', underwear: 'your Closet (underwear)', accessory: 'Accessories' }[target]}`,
    );
}

// Puts a piece of underwear on or takes it off without leaving the Quick Fit screen.
function toggleUnderwear(id) {
    const d = data();
    const x = d.items.find((i) => i.id === id && i.underwear);
    if (!x) return;
    x.carried = !x.carried;
    if (x.carried) d.bare = false;
    commit();
}

// Adds whatever is missing from a saved set. What is worn or carried stays as it is.
function addSet(p, d) {
    const saved = normalize(structuredClone({ outfits: p.outfits, items: p.items }));
    let added = 0;
    for (const key of ['outfits', 'items']) {
        for (const x of saved[key]) {
            const same = (y) => y.name.toLowerCase() === x.name.toLowerCase();
            if (d[key].some((y) => same(y) && y.desc === x.desc)) continue;
            const base = x.name;
            for (let n = 2; d[key].some(same); n++) x.name = `${base} ${n}`;
            d[key].push({ ...x, id: uid(), ...(key === 'items' && { carried: false }) });
            added++;
        }
    }
    return added;
}

function act(name, id) {
    const d = data();
    const isOutfit = view.tab === 'outfits';
    const x = d.outfits.find((v) => v.id === id) || d.items.find((v) => v.id === id);
    const list = d.outfits.includes(x) ? d.outfits : d.items;
    const edit = (kind, value) => {
        view.edit = { kind, value, owner: charKey() };
        render();
    };

    if (name === 'peek') {
        view.peek = view.peek === id ? '' : id;
        return render();
    }
    if (name === 'fold') {
        if (!view.flipped.delete(id)) view.flipped.add(id);
        return render();
    }
    if (name === 'savePreset') {
        const worn = d.outfits.find((o) => o.id === d.worn) || null;
        const carried = d.items.filter((i) => i.carried);
        if (!worn && !carried.length) return toast('Wear a look or pack something first', 'info');
        const title = cleanName(window.prompt('Name this look', worn?.name || 'My look'));
        if (!title) return;
        const entry = structuredClone({ id: uid(), name: title, outfit: worn, items: carried });
        const all = presets();
        const at = all.findIndex((p) => p.name.toLowerCase() === title.toLowerCase());
        if (at < 0) all.push(entry);
        else all[at] = entry; // same name = overwrite
        toast(`Saved "${title}" to My Looks`);
        return commit();
    }
    if (name === 'saveAll') {
        // Every outfit and belonging in one entry. Gifts stay with their character.
        const outfits = d.outfits.filter((o) => !o.from);
        const items = d.items.filter((i) => !i.from);
        if (!outfits.length && !items.length) return toast('Nothing to save yet', 'info');
        const title = cleanName(window.prompt('Name this set', 'All outfits'));
        if (!title) return;
        const entry = structuredClone({ id: uid(), name: title, outfits, items });
        const all = presets();
        const at = all.findIndex((p) => p.name.toLowerCase() === title.toLowerCase());
        if (at >= 0 && !window.confirm(`Replace "${all[at].name}" in My Looks?`)) return;
        if (at < 0) all.push(entry);
        else all[at] = entry;
        toast(`Saved ${outfits.length} outfits and ${items.length} items to "${title}"`);
        return commit();
    }
    if (name === 'usePreset' || name === 'dropPreset') {
        const p = presets().find((v) => v.id === id);
        if (!p) return;
        if (name === 'dropPreset') {
            if (!window.confirm(`Remove "${p.name}" from My Looks?`)) return;
            presets().splice(presets().indexOf(p), 1);
            return commit();
        }
        if (p.outfits) {
            const added = addSet(p, d);
            toast(added ? `Added ${added} from "${p.name}"` : 'You already have all of these', 'info');
            return commit();
        }
        applyPreset(p, d);
        inject();
        close();
        return toast(`Now styled: ${p.name}`);
    }
    if (name === 'addLook') {
        view.tab = 'outfits';
        return edit('outfit', {});
    }
    if (name === 'add') return edit(isOutfit ? 'outfit' : 'item', isOutfit ? {} : { carried: true });
    if (name === 'scan') {
        close();
        return scanChat(render);
    }
    if (name === 'addAcc') return edit('item', { carried: true, accessory: true });
    if (name === 'addUnd') return edit('item', { carried: true, underwear: true });
    if (name === 'receive') return edit('gift', { carried: true, from: charName() });
    if (name === 'cancel') {
        view.edit = null;
        return render();
    }
    if (name === 'addLog') return edit('diary', { type: 'receive', date: diaryDate() });
    if (name === 'editLog' || name === 'deleteLog') {
        const h = d.history.find((v) => v.id === id);
        if (!h) return;
        if (name === 'editLog') return edit('diary', { ...h });
        if (!window.confirm(`Delete "${h.item}" from the diary?`)) return;
        d.history.splice(d.history.indexOf(h), 1);
        return commit();
    }
    if (name === 'random') {
        const pool = visibleOutfits(d).filter((o) => o.id !== d.worn);
        if (!pool.length) return toast('No other outfit to pick', 'info');
        const pick = pool[Math.floor(Math.random() * pool.length)];
        wear(pick.id);
        toast(`Wearing "${pick.name}"`);
        return commit();
    }
    if (!x) return;
    if (name === 'edit') return edit(list === d.outfits ? 'outfit' : 'item', x);
    if (name === 'wear') wear(d.worn === x.id ? '' : x.id);
    else if (name === 'pin') x.pinned = !x.pinned;
    else if (name === 'carry') {
        x.carried = !x.carried;
        if (x.underwear && x.carried) d.bare = false;
    } else if (name === 'copy') {
        let n = 2;
        while (d.outfits.some((o) => o.name === `${x.name} ${n}`)) n++;
        d.outfits.push({ ...x, id: uid(), name: `${x.name} ${n}`, pinned: false });
    } else if (name === 'delete') {
        if (!window.confirm(`Delete "${x.name}"?`)) return;
        list.splice(list.indexOf(x), 1);
        if (d.worn === x.id) d.worn = '';
    } else if (name === 'use') {
        if (x.qty < 1) return toast('None left', 'info');
        if (x.maxDur && !x.dur) return toast(`${x.name} is broken. Repair it first`, 'info');
        if (x.consumable) x.qty -= 1;
        if (x.maxDur) x.dur -= 1;
        save();
        inject();
        close(); // the window sits on the top layer and would cover the notification
        return toast((x.useText || `Used ${x.name}`) + (x.maxDur && !x.dur ? ` (${x.name} broke)` : ''), 'info');
    } else if (name === 'repair') {
        x.dur = x.maxDur;
        toast(`${x.name} repaired`);
    } else if (name === 'give') {
        if (x.qty < 1) return toast('None left', 'info');
        if (!window.confirm(`Give "${x.name}" to ${charName()}?`)) return;
        toChat(`hands ${x.name} to ${charName()}`);
        addHistory('give', x.name, charName());
        x.qty -= 1;
        if (!x.qty) list.splice(list.indexOf(x), 1);
        save();
        inject();
        return close();
    }
    commit();
}

/* ===== 6. WINDOW ===== */
function build() {
    if (root()) return root();
    const el = document.createElement('div');
    el.id = 'odb-window';
    el.hidden = true;
    el.setAttribute('popover', 'manual');
    el.innerHTML = `<div class="odb-sheet" role="dialog" aria-modal="true" aria-label="OOTD & Bag">
        <header>
            <span class="odb-logo">${ico('bag')}</span>
            <div class="odb-title"><b>OOTD &amp; Bag</b><small class="odb-now"></small></div>
            <button type="button" class="odb-btn odb-icon" data-close aria-label="Close"><i class="fa-solid fa-xmark"></i></button>
        </header>
        <nav class="odb-tabs"></nav>
        <div class="odb-body"></div>
        <div class="odb-dock" hidden></div>
    </div>`;
    document.body.appendChild(el);
    el.addEventListener('click', (e) => {
        e.stopPropagation(); // keep SillyTavern from treating taps here as taps outside its panels
        if (e.target === el || e.target.closest('[data-close]')) return close();
        if (e.target.closest('[data-nothing]')) {
            wearNothing();
            inject();
            toast('Now nude');
            return close();
        }
        const under = e.target.closest('[data-underwear]');
        if (under) return toggleUnderwear(under.dataset.underwear);
        const quick = e.target.closest('[data-quick]');
        if (quick) {
            const id = quick.dataset.quick;
            if (!id) data().bare = false;
            if (wear(id)) {
                inject();
                toast(id ? `Wearing "${data().outfits.find((o) => o.id === id)?.name}"` : 'Outfit taken off');
            }
            return close();
        }
        const pick = e.target.closest('[data-pick]');
        if (pick) {
            el.querySelector('[name="category"]').value = pick.dataset.pick;
            el.querySelectorAll('[data-pick]').forEach((c) => c.classList.toggle('is-on', c === pick));
            return;
        }
        const tab = e.target.closest('[data-tab]');
        if (tab) {
            Object.assign(view, { tab: tab.dataset.tab, query: '', category: '', edit: null, peek: '' });
            return render();
        }
        // The sort choice is saved, so every list keeps it the next time the window opens.
        const sort = e.target.closest('[data-sort]');
        if (sort) {
            settings().sort = sort.dataset.sort;
            save();
            return render();
        }
        const cat = e.target.closest('[data-cat]');
        if (cat) {
            view.category = cat.dataset.cat;
            return render();
        }
        const b = e.target.closest('[data-act]');
        if (b) act(b.dataset.act, b.dataset.id);
    });
    // Only the list is redrawn while typing, so the phone keyboard stays open.
    el.addEventListener('input', (e) => {
        if (!e.target.classList.contains('odb-search')) return;
        view.query = e.target.value;
        el.querySelector('.odb-list').innerHTML = listHtml(data());
    });
    // A sideways swipe here must not reach SillyTavern, which would swipe the chat message.
    el.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
    // Mouse wheel scrolls a row sideways on desktop.
    el.addEventListener(
        'wheel',
        (e) => {
            const row = e.target.closest('[data-row]');
            if (!row || row.scrollWidth <= row.clientWidth) return;
            row.scrollLeft += e.deltaY;
            e.preventDefault();
        },
        { passive: false },
    );
    el.addEventListener('submit', (e) => {
        e.preventDefault();
        submit(e.target);
    });
    return el;
}

export function open() {
    if (!settings().enabled) return toast('OOTD & Bag is turned off', 'info');
    if (charKey() === 'none') return toast('Open a character chat first', 'info');
    const el = build();
    el.hidden = false;
    const rgb = (getComputedStyle(document.body).color.match(/[\d.]+/g) || []).map(Number);
    el.dataset.tone = rgb.length > 2 && 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2] < 128 ? 'light' : 'dark';
    try {
        el.showPopover?.();
    } catch {
        /* a plain fixed overlay still works */
    }
    view.edit = null;
    Object.assign(view, { tab: 'quick', query: '', category: '', peek: '' });
    render();
}

export function close() {
    const el = root();
    if (!el) return;
    try {
        el.hidePopover?.();
    } catch {
        /* not shown as popover */
    }
    el.hidden = true;
}

// Another chat was opened: drop any half-written form so it cannot land on the wrong character.
export function reset() {
    Object.assign(view, { query: '', category: '', edit: null });
    if (charKey() === 'none') close();
    else render();
}

/* ===== 7. BACKUP ===== */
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

/* ===== 8. SILLYTAVERN MOUNT ===== */
export function setupPanel(tries = 0) {
    const host = document.getElementById('extensions_settings2') || document.getElementById('extensions_settings');
    if (!host) {
        if (tries < 20) setTimeout(() => setupPanel(tries + 1), 300);
        return;
    }
    if (document.getElementById('odb-panel')) return;
    const toggle = (k, label) =>
        `<label class="odb-opt"><span>${label}</span><input type="checkbox" data-setting="${k}" ${settings()[k] ? 'checked' : ''}></label>`;
    const action = (k, label, icon) =>
        `<button type="button" class="odb-act" data-panel="${k}"><i class="fa-solid ${icon}"></i><span>${label}</span></button>`;
    host.insertAdjacentHTML(
        'beforeend',
        `<div id="odb-panel"><div class="inline-drawer">
        <div class="inline-drawer-toggle inline-drawer-header"><b>OOTD &amp; Bag</b><div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div></div>
        <div class="inline-drawer-content">
            <div class="odb-opts">
                ${toggle('enabled', 'Enable')}
                ${toggle('autoTag', 'Model can change outfits')}
            </div>
            ${action('open', 'Open wardrobe', 'fa-bag-shopping')}
            <div class="odb-backup">${action('export', 'Back up', 'fa-download')}${action('import', 'Restore', 'fa-upload')}</div>
            <input type="file" accept=".json,application/json" hidden>
        </div></div></div>`,
    );
    const panel = document.getElementById('odb-panel');
    const file = panel.querySelector('input[type="file"]');
    panel.addEventListener('change', (e) => {
        const k = e.target.dataset.setting;
        if (k) {
            settings()[k] = e.target.checked;
            save();
            inject();
            placeButton();
        } else if (e.target === file && file.files[0]) {
            importData(file.files[0]).finally(() => {
                file.value = '';
            });
        }
    });
    panel.addEventListener('click', (e) => {
        const what = e.target.closest('[data-panel]')?.dataset.panel;
        if (!what) return;
        e.stopPropagation();
        if (what === 'open') return open();
        if (charKey() === 'none') return toast('Open a character chat first', 'info');
        if (what === 'export') exportData();
        else file.click();
    });
}

export function placeButton(tries = 0) {
    let b = document.getElementById('odb-button');
    if (!b) {
        const wand = document.getElementById('extensionsMenuButton');
        const host = wand?.parentElement || document.getElementById('leftSendForm');
        if (!host) {
            if (tries < 40) setTimeout(() => placeButton(tries + 1), 500);
            return;
        }
        b = document.createElement('div');
        b.id = 'odb-button';
        b.className = 'fa-solid fa-bag-shopping interactable';
        b.tabIndex = 0;
        b.title = 'OOTD & Bag';
        b.setAttribute('role', 'button');
        b.setAttribute('aria-label', 'OOTD & Bag');
        b.addEventListener('click', (e) => {
            e.stopPropagation();
            open();
        });
        b.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                open();
            }
        });
        const orders = [...host.children].map((c) => parseInt(getComputedStyle(c).order, 10) || 0);
        host.appendChild(b);
        b.style.order = String(Math.max(0, ...orders) + 1);
    }
    b.style.display = settings().enabled ? '' : 'none';
}
