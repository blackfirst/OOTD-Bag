// LOAD ORDER 2/5: data
// OOTD & Bag - data, stored per persona

import * as ST from '../../../../script.js';
import { saveSettingsDebounced } from '../../../../script.js';
import * as Personas from '../../../personas.js';
import { extension_settings } from '../../../extensions.js';

export const ID = 'ootd_bag';

export const context = () => (typeof SillyTavern?.getContext === 'function' ? SillyTavern.getContext() : null);
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const save = () => saveSettingsDebounced();

export const today = () => new Date().toLocaleDateString('en-GB');

// Dates written in the story: 2026-12-12, 12/12/2026, 12 December, December 12, Day 3, and Thai month names.
const MONTH = '(?:January|February|March|April|May|June|July|August|September|October|November|December)';
const THAI_MONTH =
    '(?:\u0e21\u0e01\u0e23\u0e32\u0e04\u0e21|\u0e01\u0e38\u0e21\u0e20\u0e32\u0e1e\u0e31\u0e19\u0e18\u0e4c|\u0e21\u0e35\u0e19\u0e32\u0e04\u0e21|\u0e40\u0e21\u0e29\u0e32\u0e22\u0e19|\u0e1e\u0e24\u0e29\u0e20\u0e32\u0e04\u0e21|\u0e21\u0e34\u0e16\u0e38\u0e19\u0e32\u0e22\u0e19|\u0e01\u0e23\u0e01\u0e0e\u0e32\u0e04\u0e21|\u0e2a\u0e34\u0e07\u0e2b\u0e32\u0e04\u0e21|\u0e01\u0e31\u0e19\u0e22\u0e32\u0e22\u0e19|\u0e15\u0e38\u0e25\u0e32\u0e04\u0e21|\u0e1e\u0e24\u0e28\u0e08\u0e34\u0e01\u0e32\u0e22\u0e19|\u0e18\u0e31\u0e19\u0e27\u0e32\u0e04\u0e21)';
const STORY_DATE = new RegExp(
    [
        '\\b\\d{4}-\\d{2}-\\d{2}\\b',
        '\\b\\d{1,2}/\\d{1,2}/\\d{2,4}\\b',
        `\\b\\d{1,2}(?:st|nd|rd|th)?\\s+${MONTH}(?:,?\\s+\\d{4})?`,
        `\\b${MONTH}\\s+\\d{1,2}(?:st|nd|rd|th)?\\b(?:,?\\s+\\d{4})?`,
        `\\d{1,2}\\s*${THAI_MONTH}(?:\\s*\\d{4})?`,
        '\\bDay\\s+\\d+\\b',
    ].join('|'),
    'gi',
);

// The most recent date in the chat, or the real date when the story never gives one.
export function diaryDate() {
    const chat = context()?.chat || [];
    for (let i = chat.length - 1; i >= Math.max(0, chat.length - 40); i--) {
        const found = String(chat[i]?.mes || '').match(STORY_DATE);
        if (found) return found[found.length - 1];
    }
    return today();
}

export const text = (v, max = 500) =>
    String(v ?? '')
        .trim()
        .slice(0, max);
// Names go inside the hidden tag, so they cannot hold quotes, angle brackets or "|".
export const cleanName = (v) =>
    text(v, 60)
        .replace(/["<>|“”]/g, '')
        .replace(/\s+/g, ' ');

export function settings() {
    const s = (extension_settings[ID] ||= {});
    for (const k of ['enabled', 'autoTag', 'gifts']) if (typeof s[k] !== 'boolean') s[k] = true;
    s.send = s.notice = true; // always on, no switch
    if (s.sort === 'name') s.sort = 'az'; // saved by an earlier version
    if (!['az', 'za', 'tag', 'old', 'new'].includes(s.sort)) s.sort = 'old'; // how lists are ordered
    if (!s.chars || typeof s.chars !== 'object') s.chars = {};
    return s;
}

// Gifts and diary entries stay with the character or group they came from.
export function giftKey() {
    const c = context();
    if (!c) return 'none';
    if (c.groupId) return 'group:' + c.groupId;
    const ch = c.characters?.[c.characterId];
    return ch ? 'char:' + (ch.avatar || ch.name) : 'none';
}

// The wardrobe belongs to the persona, so every character and group sees the same one.
export function charKey() {
    const avatar = Personas.user_avatar || ST.user_avatar;
    return avatar ? 'persona:' + avatar : 'none';
}

export const charName = () => context()?.name2 || '{{char}}';

const clamp = (v, min, max, fallback) =>
    Math.max(min, Math.min(max, Number.isNaN(parseInt(v, 10)) ? fallback : parseInt(v, 10)));

// Durability: maxDur = 0 means the item never wears out.
export function condition(i) {
    if (!i.maxDur) return '';
    const left = i.dur / i.maxDur;
    return !i.dur ? 'Broken' : left === 1 ? 'Like new' : left > 0.5 ? 'Good' : left > 0.2 ? 'Worn' : 'Damaged';
}

// Repairs anything missing or malformed (also used for imported files).
export function normalize(raw) {
    const d = raw && typeof raw === 'object' ? raw : {};
    const list = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []);
    d.outfits = list(d.outfits).map((o) => ({
        id: /^[a-z0-9]+$/.test(o.id) ? o.id : uid(),
        name: cleanName(o.name) || 'Unnamed outfit',
        desc: text(o.desc, 1500),
        category: text(o.category, 30),
        pinned: !!o.pinned,
        from: text(o.from, 60),
        occasion: text(o.occasion, 100),
        ch: text(o.ch, 200),
        // accessories that go on automatically with this outfit (item ids)
        acc: Array.isArray(o.acc)
            ? [...new Set(o.acc.filter((x) => typeof x === 'string' && /^[a-z0-9]+$/.test(x)))].slice(0, 40)
            : [],
    }));
    d.items = list(d.items).map((i) => ({
        id: /^[a-z0-9]+$/.test(i.id) ? i.id : uid(),
        name: cleanName(i.name) || 'Unnamed item',
        desc: text(i.desc, 500),
        qty: Math.max(0, Math.min(9999, parseInt(i.qty, 10) || 0)),
        useText: text(i.useText, 500),
        carried: !!i.carried,
        accessory: !!i.accessory && !i.underwear, // worn from the Closet; "carried" means "on"
        underwear: !!i.underwear, // also worn from the Closet
        consumable: !!i.consumable,
        maxDur: i.consumable || i.accessory || i.underwear ? 0 : clamp(i.maxDur, 0, 999, 0),
        dur:
            i.consumable || i.accessory || i.underwear
                ? 0
                : clamp(i.dur, 0, clamp(i.maxDur, 0, 999, 0), clamp(i.maxDur, 0, 999, 0)),
        from: text(i.from, 60),
        occasion: text(i.occasion, 100),
        ch: text(i.ch, 200),
    }));
    d.history = list(d.history)
        .slice(0, 200)
        .map((h) => ({
            id: typeof h.id === 'string' && /^[a-z0-9]+$/.test(h.id) ? h.id : uid(),
            type: h.type === 'give' ? 'give' : 'receive',
            item: cleanName(h.item),
            who: text(h.who, 60),
            note: text(h.note, 100),
            look: text(h.look, 500),
            date: text(h.date, 40),
            ch: text(h.ch, 200),
        }));
    if (!d.outfits.some((o) => o.id === d.worn)) d.worn = '';
    // Only one piece of underwear can be on.
    const under = d.items.find((i) => i.underwear && i.carried);
    if (under) keepOneUnderwear(d, under.id);
    // "Nude" only holds while no outfit and no underwear is on.
    d.bare = !!d.bare && !d.worn && !d.items.some((i) => i.underwear && i.carried);
    if (!d.notice || typeof d.notice !== 'object') d.notice = null;
    return d;
}

// One time only: gathers the old per-character wardrobes into the current persona.
// The old entries are left in place as a backup.
function mergeOld(s, key) {
    const current = context()?.characters?.[context()?.characterId];
    const first = current ? 'char:' + (current.avatar || current.name) : '';
    const old = Object.keys(s.chars)
        .filter((k) => /^(char|group):/.test(k))
        .sort((a, b) => (b === first) - (a === first)); // the open character keeps its worn look
    const all = normalize(structuredClone(s.chars[key] || {}));
    for (const k of old) {
        const d = normalize(structuredClone(s.chars[k]));
        for (const list of ['outfits', 'items']) {
            for (const x of d[list]) {
                const same = (y) => y.name.toLowerCase() === x.name.toLowerCase();
                let hit = all[list].find((y) => same(y) && y.desc === x.desc);
                if (!hit) {
                    const base = x.name;
                    for (let n = 2; all[list].some(same); n++) x.name = `${base} ${n}`;
                    if (all[list].some((y) => y.id === x.id)) x.id = uid();
                    all[list].push(x);
                    hit = x;
                }
                if (list === 'outfits' && !all.worn && !all.bare && d.worn === x.id) all.worn = hit.id;
            }
        }
        all.history.push(...d.history.filter((h) => !all.history.some((y) => y.id === h.id)));
    }
    return all;
}

const LISTS = ['outfits', 'items', 'history'];

// One time only: finds out from the old backups which character each gift came from.
function tagOldGifts(s) {
    const keys = Object.keys(s.chars);
    for (const p of keys.filter((k) => k.startsWith('persona:'))) {
        const d = normalize(s.chars[p]);
        for (const k of keys.filter((k) => /^(char|group):/.test(k))) {
            const old = normalize(structuredClone(s.chars[k]));
            for (const list of LISTS) {
                for (const x of old[list]) {
                    if (list !== 'history' && !x.from) continue;
                    const match = (y) => {
                        if (list === 'history') return y.id === x.id;
                        const a = y.name.toLowerCase();
                        const b = x.name.toLowerCase();
                        return !!y.from && y.desc === x.desc && (a === b || a.startsWith(b + ' '));
                    };
                    const free = d[list].find((y) => match(y) && !y.ch);
                    if (free) free.ch = k;
                    else if (!d[list].some((y) => match(y) && y.ch === k)) {
                        // two characters gave the same thing: each keeps a copy
                        const other = d[list].find(match);
                        if (other && list !== 'history') d[list].push({ ...other, ch: k, id: uid() });
                    }
                }
            }
        }
    }
}

// Moves other characters' gifts out of sight (into d.stash) and brings this one's back.
function splitGifts(d) {
    const here = giftKey();
    const stash = d.stash || {};
    d.stash = {};
    for (const list of LISTS) {
        const all = [...(d[list] || []), ...(stash[list] || [])];
        for (const x of all) {
            if (list !== 'history' && !x.from) x.ch = '';
            else if (!x.ch && here !== 'none') x.ch = here;
        }
        d[list] = all.filter((x) => !x.ch || x.ch === here);
        d.stash[list] = all.filter((x) => x.ch && x.ch !== here);
    }
    // A worn gift outfit comes off in other chats and goes back on in its own.
    d.giftWorn ||= {};
    const hidden = d.stash.outfits.find((o) => o.id === d.worn);
    if (hidden) {
        d.giftWorn[hidden.ch] = hidden.id;
        d.worn = '';
    }
    if (!d.worn && !d.bare && d.outfits.some((o) => o.id === d.giftWorn[here])) {
        d.worn = d.giftWorn[here];
        delete d.giftWorn[here];
    }
    return d;
}

export function data() {
    const s = settings();
    const key = charKey();
    if (!s.personaMerged && key !== 'none') {
        s.chars[key] = mergeOld(s, key);
        s.personaMerged = true;
        save();
    }
    if (!s.giftsSplit && s.personaMerged) {
        tagOldGifts(s);
        s.giftsSplit = true;
        save();
    }
    return (s.chars[key] = normalize(splitGifts(s.chars[key] || {})));
}

export function replaceData(raw) {
    const { stash, giftWorn } = data();
    settings().chars[charKey()] = normalize({ ...raw, stash, giftWorn });
    save();
}

// Saved looks are shared by every persona; wardrobes stay separate.
export function presets() {
    const s = settings();
    if (!Array.isArray(s.presets)) s.presets = [];
    return s.presets;
}

// Copies anything this persona does not own yet, then wears and packs the look.
export function applyPreset(p, d = data()) {
    const saved = normalize(structuredClone({ outfits: p.outfit ? [p.outfit] : [], items: p.items || [] }));
    const find = (list, x) => list.find((y) => y.name.toLowerCase() === x.name.toLowerCase() && y.desc === x.desc);
    const add = (list, x) => {
        const base = x.name;
        for (let n = 2; list.some((y) => y.name.toLowerCase() === x.name.toLowerCase()); n++) x.name = `${base} ${n}`;
        list.push({ ...x, id: uid() });
        return list[list.length - 1];
    };
    const here = giftKey();
    for (const k of ['outfits', 'items']) saved[k] = saved[k].filter((x) => !x.ch || x.ch === here);
    d.items.forEach((i) => {
        i.carried = false;
    });
    const idMap = new Map();
    for (const x of saved.items) {
        const it = find(d.items, x) || add(d.items, x);
        it.carried = true;
        idMap.set(x.id, it.id);
    }
    const o = saved.outfits[0];
    if (o) o.acc = (o.acc || []).map((a) => idMap.get(a)).filter(Boolean);
    // The saved look already says exactly which accessories are on, so skip the automatic pairing.
    wear(o ? (find(d.outfits, o) || add(d.outfits, o)).id : '', true, false);
    save();
}

export const wornOutfit = (d = data()) => d.outfits.find((o) => o.id === d.worn) || null;

// Wear (or with '' take off). byUser = true lets the character notice the change.
export function wear(id, byUser = true, linked = true) {
    const d = data();
    if (d.worn === id) return false;
    const before = d.outfits.find((o) => o.id === d.worn);
    const next = d.outfits.find((o) => o.id === id);
    d.worn = id;
    // Changing outfit swaps the paired accessories: the old ones come off, the new ones go on.
    // Taking an outfit off leaves accessories as they are, like before.
    if (linked && next) {
        const accessory = (aid) => d.items.find((i) => i.id === aid && i.accessory);
        for (const aid of before?.acc || [])
            if (!next.acc.includes(aid) && accessory(aid)) accessory(aid).carried = false;
        for (const aid of next.acc) if (accessory(aid)) accessory(aid).carried = true;
    }
    if (id) {
        // Dressed again by the model after being undressed by it: the underwear goes back on too.
        if (!byUser && d.bare && Array.isArray(d.stripped))
            d.items.forEach((i) => {
                if (i.underwear && d.stripped.includes(i.id)) i.carried = true;
            });
        d.bare = false;
        d.stripped = [];
    }
    const c = context();
    d.notice = byUser && id ? { at: c?.chat?.length || 0, chat: String(c?.getCurrentChatId?.() ?? '') } : null;
    save();
    return true;
}

// Takes off the outfit and all underwear. Accessories stay as they are.
// byUser = false is the model undressing the character on its own: no reaction hint, and the
// underwear that came off is remembered so it goes back on when the character dresses again.
export function wearNothing(byUser = true) {
    const d = data();
    const c = context();
    const hadUnder = underwearOn(d);
    d.worn = '';
    d.items.forEach((i) => {
        if (i.underwear) i.carried = false;
    });
    d.bare = true;
    d.stripped = byUser ? [] : hadUnder.length ? hadUnder : d.stripped || [];
    d.notice = byUser ? { at: c?.chat?.length || 0, chat: String(c?.getCurrentChatId?.() ?? '') } : null;
    save();
    return true;
}

export function keepOneUnderwear(d, id) {
    d.items.forEach((i) => {
        if (i.underwear && i.id !== id) i.carried = false;
    });
}

export const underwearOn = (d = data()) => d.items.filter((i) => i.underwear && i.carried).map((i) => i.id);

// Puts back exactly what was on at the time of the snapshot (used when a reply is discarded).
export function restoreState(s) {
    const d = data();
    if (!s || typeof s !== 'object') return false;
    d.worn = d.outfits.some((o) => o.id === s.worn) ? s.worn : '';
    d.items.forEach((i) => {
        if (i.underwear) i.carried = Array.isArray(s.under) && s.under.includes(i.id);
    });
    if (Array.isArray(s.acc))
        d.items.forEach((i) => {
            if (i.accessory) i.carried = s.acc.includes(i.id);
        });
    d.bare = !!s.bare && !d.worn && !underwearOn(d).length;
    d.stripped = [];
    d.notice = null;
    save();
    return true;
}

export function addHistory(type, item, who, note = '', look = '', date = '') {
    // Write straight to the stored list, so items the caller is still editing stay valid.
    const d = settings().chars[charKey()] || data();
    const ch = giftKey() === 'none' ? '' : giftKey();
    d.history.unshift({ id: uid(), type, item, who, note, look, date: date || diaryDate(), ch });
}
