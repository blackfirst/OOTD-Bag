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
    'Gift rules. Record a thing only when all of these are true: it is a physical object; it really changed hands in the present scene (given, bought for or by {{user}}, won, found or lent); {{user}} accepted and kept it.',
    'Never record things that are only mentioned, shown, promised, offered but not yet accepted, refused, returned, imagined, dreamed or remembered from the past. Never record food or drink consumed on the spot, or affection such as a hug.',
    'Consider every giver, not only the main character, and every item when several are given. Do not record the same thing twice.',
    'For each one write <ootd get="NAME" from="WHO" type="TYPE" note="NOTE" look="LOOK" date="DATE"/>. NAME is short and in English. TYPE is accessory (jewelry, watch, glasses, hair piece), outfit (clothes), underwear (undergarments) or item (everything else). NOTE is a few words on the occasion, adding "borrowed" if lent. LOOK is one or two sentences on what it looks like (colour, material, style, details), using only what the story says. DATE is the in-story date when it happened, written as the story writes it; leave it empty if the story gives none. No quotation marks inside values.',
].join(' ');

export function buildPrompt(type) {
    const s = settings();
    if (!s.enabled) return '';
    const d = data();
    const lines = [];
    if (s.send) {
        const o = wornOutfit(d);
        if (o && !d.bare)
            lines.push(
                `[{{user}} is wearing: ${o.name}${o.desc || o.from ? ' (' + [o.desc, o.from && `gift from ${o.from}`].filter(Boolean).join('; ') + ')' : ''}]`,
            );
        if (d.bare) lines.push('[{{user}} is nude]');
        const under = d.bare
            ? []
            : d.items
                  .filter((i) => i.underwear && i.carried && i.qty > 0)
                  .map(
                      (i) =>
                          i.name +
                          ([i.desc, i.from && `gift from ${i.from}`].filter(Boolean).length
                              ? ` (${[i.desc, i.from && `gift from ${i.from}`].filter(Boolean).join('; ')})`
                              : ''),
                  );
        if (under.length) lines.push(`[{{user}}'s underwear: ${under.join(', ')}]`);
        const on = d.items
            .filter((i) => i.accessory && i.carried && i.qty > 0)
            .map(
                (i) =>
                    i.name +
                    ([i.desc, i.from && `gift from ${i.from}`].filter(Boolean).length
                        ? ` (${[i.desc, i.from && `gift from ${i.from}`].filter(Boolean).join('; ')})`
                        : ''),
            );
        if (on.length) lines.push(`[{{user}}'s accessories: ${on.join(', ')}]`);
        const bag = d.items
            .filter((i) => !i.accessory && !i.underwear && i.carried && i.qty > 0)
            .map((i) => {
                const extra = [
                    i.desc,
                    i.maxDur && `condition: ${condition(i).toLowerCase()}`,
                    i.from && `gift from ${i.from}`,
                ]
                    .filter(Boolean)
                    .join('; ');
                return i.name + (i.qty > 1 ? ` x${i.qty}` : '') + (extra ? ` (${extra})` : '');
            });
        if (bag.length) lines.push(`[{{user}} is carrying: ${bag.join(', ')}]`);
        if ((o || d.bare) && s.notice && noticeActive(d, type))
            lines.push('[{{user}} has just changed outfit. Characters who can see it may react naturally.]');
    }
    if (s.autoTag && d.outfits.length >= 1) {
        // The model picks a category (Work, Sleepwear...) and the extension chooses the outfit in it.
        // Outfits without a category are offered by name instead.
        const cats = [...new Set(d.outfits.map((o) => o.category).filter(Boolean))];
        const loose = d.outfits.filter((o) => !o.category).map((o) => o.name);
        lines.push(
            `[Only if {{user}}'s outfit changes in your reply, end it with <ootd wear="NAME"/>. NAME is exactly one of: ${[...cats, ...loose, 'none', 'nude'].join(' | ')}. ` +
                `Pick what suits the scene: time of day, place, weather, activity, dress code, and any outfit the story says {{user}} puts on or is given. ` +
                `Use none when the outfit comes off but underwear stays on, and nude when everything comes off (bathing, changing, intimate scenes). ` +
                `When {{user}} dresses again, give a category. Use no tag when nothing changes. Never mention the tag.]`,
        );
    }
    if (s.gifts)
        lines.push(
            `[After writing your reply, check whether {{user}} received something in it. ${GIFT_RULES} Put the tags at the very end. If nothing qualifies, add none. Never mention the tags.]`,
        );
    if (lines.length)
        lines.unshift('[Hidden notes: use them silently. Never copy or quote any bracketed note in your reply.]');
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
