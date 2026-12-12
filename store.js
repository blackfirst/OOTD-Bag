// LOAD ORDER 2/5: data
// OOTD & Bag - data, stored per character

import { saveSettingsDebounced } from '../../../../script.js';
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
    for (const k of ['enabled', 'autoTag']) if (typeof s[k] !== 'boolean') s[k] = true;
    s.send = s.notice = s.gifts = true; // always on, no switch
    if (!s.chars || typeof s.chars !== 'object') s.chars = {};
    return s;
}

export function charKey() {
    const c = context();
    if (!c) return 'none';
    if (c.groupId) return 'group:' + c.groupId;
    const ch = c.characters?.[c.characterId];
    return ch ? 'char:' + (ch.avatar || ch.name) : 'none';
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
        }));
    if (!d.outfits.some((o) => o.id === d.worn)) d.worn = '';
    // "Nude" only holds while no outfit and no underwear is on.
    d.bare = !!d.bare && !d.worn && !d.items.some((i) => i.underwear && i.carried);
    if (!d.notice || typeof d.notice !== 'object') d.notice = null;
    return d;
}

export function data() {
    const s = settings();
    const key = charKey();
    return (s.chars[key] = normalize(s.chars[key]));
}

export function replaceData(raw) {
    settings().chars[charKey()] = normalize(raw);
    save();
}

// Saved looks are shared by every character; wardrobes stay separate.
export function presets() {
    const s = settings();
    if (!Array.isArray(s.presets)) s.presets = [];
    return s.presets;
}

// Copies anything this character does not own yet, then wears and packs the look.
export function applyPreset(p, d = data()) {
    const saved = normalize(structuredClone({ outfits: p.outfit ? [p.outfit] : [], items: p.items || [] }));
    const find = (list, x) => list.find((y) => y.name.toLowerCase() === x.name.toLowerCase() && y.desc === x.desc);
    const add = (list, x) => {
        const base = x.name;
        for (let n = 2; list.some((y) => y.name.toLowerCase() === x.name.toLowerCase()); n++) x.name = `${base} ${n}`;
        list.push({ ...x, id: uid() });
        return list[list.length - 1];
    };
    d.items.forEach((i) => {
        i.carried = false;
    });
    for (const x of saved.items) (find(d.items, x) || add(d.items, x)).carried = true;
    const o = saved.outfits[0];
    wear(o ? (find(d.outfits, o) || add(d.outfits, o)).id : '');
    save();
}

export const wornOutfit = (d = data()) => d.outfits.find((o) => o.id === d.worn) || null;

// Wear (or with '' take off). byUser = true lets the character notice the change.
export function wear(id, byUser = true) {
    const d = data();
    if (d.worn === id) return false;
    d.worn = id;
    if (id) d.bare = false;
    const c = context();
    d.notice = byUser && id ? { at: c?.chat?.length || 0, chat: String(c?.getCurrentChatId?.() ?? '') } : null;
    save();
    return true;
}

// Takes off the outfit and all underwear. Accessories stay as they are.
export function wearNothing() {
    const d = data();
    const c = context();
    d.worn = '';
    d.items.forEach((i) => {
        if (i.underwear) i.carried = false;
    });
    d.bare = true;
    d.notice = { at: c?.chat?.length || 0, chat: String(c?.getCurrentChatId?.() ?? '') };
    save();
}

export function addHistory(type, item, who, note = '', look = '', date = '') {
    data().history.unshift({ id: uid(), type, item, who, note, look, date: date || diaryDate() });
}
