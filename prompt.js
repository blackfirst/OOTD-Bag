// LOAD ORDER 3/4: prompt
// OOTD & Bag - what the model is told, and the <ootd wear="..."/> tag

import { setExtensionPrompt, extension_prompt_types, extension_prompt_roles } from '../../../../script.js';
import { ID, context, data, settings, wornOutfit, wear } from './store.js';

// The reaction hint lasts until the character has replied once after the change.
function noticeActive(d, type) {
    const c = context();
    if (!d.notice || !c || d.notice.chat !== String(c.getCurrentChatId?.() ?? '')) return false;
    let chat = c.chat || [];
    if ((type === 'swipe' || type === 'regenerate') && chat.length && !chat[chat.length - 1].is_user) chat = chat.slice(0, -1);
    return !chat.slice(d.notice.at).some(m => !m.is_user && !m.is_system);
}

export function buildPrompt(type) {
    const s = settings();
    if (!s.enabled) return '';
    const d = data();
    const lines = [];
    if (s.send) {
        const o = wornOutfit(d);
        if (o) lines.push(`[{{user}} is wearing: ${o.name}${o.desc ? ' (' + o.desc + ')' : ''}]`);
        const bag = d.items.filter(i => i.carried && i.qty > 0).map(i => {
            const extra = [i.desc, i.from && `gift from ${i.from}`].filter(Boolean).join('; ');
            return i.name + (i.qty > 1 ? ` x${i.qty}` : '') + (extra ? ` (${extra})` : '');
        });
        if (bag.length) lines.push(`[{{user}} is carrying: ${bag.join(', ')}]`);
        if (o && s.notice && noticeActive(d, type)) lines.push('[{{user}} has just changed outfit. Characters who can see it may react naturally.]');
    }
    if (s.autoTag && d.outfits.length >= 2) {
        const names = d.outfits.map(o => o.name).concat('none').join('|');
        lines.push(`[Only if {{user}}'s outfit changes in your reply, end it with <ootd wear="NAME"/>, NAME being one of: ${names}. Never mention the tag.]`);
    }
    return lines.join('\n');
}

export function inject(type) {
    try {
        setExtensionPrompt(ID, buildPrompt(type), extension_prompt_types.IN_CHAT, 0, false, extension_prompt_roles.SYSTEM);
    } catch (e) {
        console.error('[OOTD & Bag] prompt error:', e);
    }
}

const TAG = () => /<\s*ootd\b([^>]*)>|<\s*\/\s*ootd\s*>/gi;
export const hasTag = (t) => typeof t === 'string' && /<\s*ootd\b/i.test(t);
export const stripTag = (t) => t.replace(TAG(), '').replace(/[ \t]+\n/g, '\n').trim();

// Apply the last tag in a reply, remembering the previous outfit so a swipe can undo it.
export function applyTag(msg) {
    const attrs = [...String(msg.mes).matchAll(TAG())].map(m => m[1]).filter(Boolean).pop();
    const value = attrs?.match(/wear\s*=\s*["'“”]([^"'“”]*)["'“”]/i)?.[1]?.trim().toLowerCase();
    if (!value) return false;
    const d = data();
    const hit = d.outfits.find(o => o.name.toLowerCase() === value);
    if (!hit && value !== 'none') return false;
    const before = d.worn;
    if (!wear(hit ? hit.id : '', false)) return false;
    msg.ootd_bag_base ??= before;
    msg.extra = msg.extra || {};
    msg.extra.ootd_bag = data().worn;
    return true;
}

export function syncWithMessage(msg) {
    if (!msg || msg.is_user) return false;
    const target = msg.extra?.ootd_bag ?? msg.ootd_bag_base;
    if (typeof target !== 'string') return false;
    if (target && !data().outfits.some(o => o.id === target)) return false;
    return wear(target, false);
}
