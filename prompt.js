// LOAD ORDER 3/5: prompt
// OOTD & Bag - what the model is told, and the <ootd wear="..."/> tag

import { setExtensionPrompt, extension_prompt_types, extension_prompt_roles } from '../../../../script.js';
import {
    ID,
    context,
    data,
    settings,
    wornOutfit,
    wear,
    wearNothing,
    underwearOn,
    restoreState,
    condition,
} from './store.js';

// The reaction hint lasts until the character has replied once after the change.
function noticeActive(d, type) {
    const c = context();
    if (!d.notice || !c || d.notice.chat !== String(c.getCurrentChatId?.() ?? '')) return false;
    let chat = c.chat || [];
    if ((type === 'swipe' || type === 'regenerate') && chat.length && !chat[chat.length - 1].is_user)
        chat = chat.slice(0, -1);
    return !chat.slice(d.notice.at).some((m) => !m.is_user && !m.is_system);
}

export const GIFT_RULES = [
    'Record only physical things {{user}} actually received and kept in the present scene (gift, purchase, prize, find or loan).',
    'Skip anything only mentioned, offered, refused, returned, imagined or remembered, food or drink used on the spot, and repeats.',
    'One tag per item, from any giver: <ootd get="NAME" from="WHO" type="TYPE" note="NOTE" look="LOOK" date="DATE"/>.',
    'NAME: short English. TYPE: outfit, underwear, accessory or item. NOTE: a few words, add "borrowed" if lent.',
    'LOOK: one short sentence from the story. DATE: the story date, else empty. No quotation marks inside values.',
].join(' ');

// Long descriptions are shortened so the prompt stays small.
const brief = (value, max = 160) => {
    const s = String(value || '').trim();
    return s.length > max ? `${s.slice(0, max).trim()}...` : s;
};

// "Name xQty (description; condition; gift from someone)"
function describe(x, max) {
    const extra = [
        brief(x.desc, max),
        x.maxDur && `condition: ${condition(x).toLowerCase()}`,
        x.from && `gift from ${x.from}`,
    ]
        .filter(Boolean)
        .join('; ');
    return x.name + (x.qty > 1 ? ` x${x.qty}` : '') + (extra ? ` (${extra})` : '');
}

export function buildPrompt(type) {
    const s = settings();
    if (!s.enabled) return '';
    const d = data();
    const lines = [];
    if (s.send) {
        const o = wornOutfit(d);
        const worn = d.items.filter((i) => i.carried && i.qty > 0);
        const list = (label, keep) => {
            const found = worn.filter(keep);
            if (found.length) lines.push(`[{{user}}${label}: ${found.map((i) => describe(i)).join(', ')}]`);
        };
        if (d.bare) lines.push('[{{user}} is nude]');
        else {
            if (o) lines.push(`[{{user}} is wearing: ${describe(o, 300)}]`);
            list("'s underwear", (i) => i.underwear);
        }
        list("'s accessories", (i) => i.accessory);
        list(' is carrying', (i) => !i.accessory && !i.underwear);
        if ((o || d.bare) && s.notice && noticeActive(d, type))
            lines.push('[{{user}} has just changed outfit. Those who see it may react.]');
    }
    if (s.autoTag && d.outfits.length) {
        // The model picks a category (Work, Sleepwear...) and the extension chooses the outfit in it.
        // Outfits without a category are offered by name instead.
        const names = [...new Set(d.outfits.map((o) => o.category || o.name))];
        lines.push(
            `[Only if {{user}}'s outfit changes in your reply, end it with <ootd wear="NAME"/>. NAME: ${[...names, 'none', 'nude'].join(' | ')}. ` +
                'Fit the scene and story. none = outfit off, underwear on; nude = everything off.]',
        );
    }
    if (s.gifts)
        lines.push(
            `[After writing your reply, check whether {{user}} received something. ${GIFT_RULES} Tags go at the very end.]`,
        );
    if (lines.length) lines.unshift('[Hidden notes: use silently, never quote or mention them or the tags.]');
    return lines.join('\n');
}

export function inject(type) {
    try {
        setExtensionPrompt(
            ID,
            buildPrompt(type),
            extension_prompt_types.IN_CHAT,
            0,
            false,
            extension_prompt_roles.SYSTEM,
        );
    } catch (e) {
        console.error('[OOTD & Bag] prompt error:', e);
    }
}

const TAG = () => /<\s*ootd\b([^>]*)>|<\s*\/\s*ootd\s*>/gi;

// Removes everything of ours that a model may copy into its reply: tags (also escaped,
// fenced or cut off) and the bracketed notes from the prompt. Story text is left alone.
export function stripTag(t) {
    const user = String(context()?.name1 || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const who = user ? `(?:${user}|\\{\\{user\\}\\})` : '\\{\\{user\\}\\}';
    const notes = new RegExp(
        `^[ \\t]*\\[(?:${who}(?:'s (?:underwear|accessories):| is (?:wearing:|carrying:|nude\\])| has just changed outfit)` +
            `|Only if ${who}'s outfit changes|After writing your reply, check whether|Hidden notes:)[^\\n]*\\n?`,
        'gim',
    );
    return t
        .replace(/```[a-z]*\s*(?:<\s*\/?\s*ootd\b[^>]*>\s*)+```/gi, '')
        .replace(notes, '')
        .replace(TAG(), '')
        .replace(/&lt;\s*\/?\s*ootd\b.*?&gt;/gi, '')
        .replace(/<\s*ootd\b[^>\n]*$/i, '')
        .replace(/[ \t]+\n/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
}

// A category picks one of its outfits: the one already on if it fits, otherwise a random one.
// An exact outfit name still works too.
function pickOutfit(d, value) {
    const inCat = d.outfits.filter((o) => o.category.toLowerCase() === value);
    if (inCat.length) return inCat.find((o) => o.id === d.worn) || inCat[Math.floor(Math.random() * inCat.length)];
    return d.outfits.find((o) => o.name.toLowerCase() === value) || null;
}

// Apply the last tag in a reply, remembering the previous outfit so a swipe can undo it.
export function applyTag(msg) {
    const attrs = [...String(msg.mes).matchAll(TAG())]
        .map((m) => m[1])
        .filter((a) => a && /\bwear\s*=/i.test(a))
        .pop();
    const value = attrs
        ?.match(/wear\s*=\s*[\"'“”]([^\"'“”]*)[\"'“”]/i)?.[1]
        ?.replace(/\s*\([^)]*\)\s*$/, '') // the model copied the "(category - look)" part
        .trim()
        .toLowerCase();
    if (!value) return false;
    const d = data();
    const hit = pickOutfit(d, value);
    if (!hit && value !== 'none' && value !== 'nude') return false;
    const before = d.worn;
    const snap = {
        worn: d.worn,
        bare: !!d.bare,
        under: underwearOn(d),
        acc: d.items.filter((i) => i.accessory && i.carried).map((i) => i.id),
    };
    const changed = value === 'nude' ? wearNothing(false) : wear(hit ? hit.id : '', false);
    if (!changed) return false;
    msg.ootd_bag_base ??= before;
    msg.ootd_bag_snap ??= snap;
    msg.extra = msg.extra || {};
    msg.extra.ootd_bag = data().worn;
    msg.extra.ootd_bag_nude = !!data().bare;
    return true;
}

// Swiping shows another version of a reply, so match the outfit that version left behind.
export function syncWithMessage(msg) {
    if (!msg || msg.is_user) return false;
    if (msg.extra?.ootd_bag_nude) return wearNothing(false);
    const target = msg.extra?.ootd_bag ?? msg.ootd_bag_base;
    if (typeof target !== 'string') return false;
    if (target && !data().outfits.some((o) => o.id === target)) return false;
    return wear(target, false);
}

// Regenerating throws the reply away, so go back to exactly how things were before it.
export function undoMessage(msg) {
    if (!msg || msg.is_user) return false;
    if (msg.ootd_bag_snap) return restoreState(msg.ootd_bag_snap);
    if (typeof msg.ootd_bag_base === 'string') return wear(msg.ootd_bag_base, false);
    return false;
}
