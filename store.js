// LOAD ORDER 2/4: data
// OOTD & Bag - data, stored per character

import { saveSettingsDebounced } from '../../../../script.js';
import { extension_settings } from '../../../extensions.js';

export const ID = 'ootd_bag';

export const context = () => (typeof SillyTavern?.getContext === 'function' ? SillyTavern.getContext() : null);
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const save = () => saveSettingsDebounced();

export const text = (v, max = 500) => String(v ?? '').trim().slice(0, max);
// Names go inside the hidden tag, so they cannot hold quotes, angle brackets or "|".
export const cleanName = (v) => text(v, 60).replace(/["<>|“”]/g, '').replace(/\s+/g, ' ');

export function settings() {
    const s = (extension_settings[ID] ||= {});
    for (const k of ['enabled', 'send', 'autoTag', 'notice']) if (typeof s[k] !== 'boolean') s[k] = true;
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

// Repairs anything missing or malformed (also used for imported files).
export function normalize(raw) {
    const d = raw && typeof raw === 'object' ? raw : {};
    const list = (v) => (Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []);
    d.outfits = list(d.outfits).map(o => ({
        id: /^[a-z0-9]+$/.test(o.id) ? o.id : uid(),
        name: cleanName(o.name) || 'Unnamed outfit',
        desc: text(o.desc, 1500),
        category: text(o.category, 30),
        image: /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(o.image) ? o.image : '',
        pinned: !!o.pinned,
    }));
    d.items = list(d.items).map(i => ({
        id: /^[a-z0-9]+$/.test(i.id) ? i.id : uid(),
        name: cleanName(i.name) || 'Unnamed item',
        desc: text(i.desc, 500),
        qty: Math.max(0, Math.min(9999, parseInt(i.qty, 10) || 0)),
        useText: text(i.useText, 500),
        carried: !!i.carried,
        consumable: !!i.consumable,
        from: text(i.from, 60),
        occasion: text(i.occasion, 100),
    }));
    d.history = list(d.history).slice(0, 200).map(h => ({
        type: h.type === 'give' ? 'give' : 'receive',
        item: cleanName(h.item),
        who: text(h.who, 60),
        note: text(h.note, 100),
        date: text(h.date, 20),
    }));
    if (!d.outfits.some(o => o.id === d.worn)) d.worn = '';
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
    const find = (list, x) => list.find(y => y.name.toLowerCase() === x.name.toLowerCase() && y.desc === x.desc);
    const add = (list, x) => {
        const base = x.name;
        for (let n = 2; list.some(y => y.name.toLowerCase() === x.name.toLowerCase()); n++) x.name = `${base} ${n}`;
        list.push({ ...x, id: uid() });
        return list[list.length - 1];
    };
    d.items.forEach(i => { i.carried = false; });
    for (const x of saved.items) (find(d.items, x) || add(d.items, x)).carried = true;
    const o = saved.outfits[0];
    wear(o ? (find(d.outfits, o) || add(d.outfits, o)).id : '');
    save();
}

export const wornOutfit = (d = data()) => d.outfits.find(o => o.id === d.worn) || null;

// Wear (or with '' take off). byUser = true lets the character notice the change.
export function wear(id, byUser = true) {
    const d = data();
    if (d.worn === id) return false;
    d.worn = id;
    const c = context();
    d.notice = byUser && id ? { at: c?.chat?.length || 0, chat: String(c?.getCurrentChatId?.() ?? '') } : null;
    save();
    return true;
}

export function addHistory(type, item, who, note = '') {
    data().history.unshift({ type, item, who, note, date: new Date().toLocaleDateString('en-GB') });
}
