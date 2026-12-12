// LOAD ORDER 4/5: gifts found in the chat
import { context, data, settings, save, uid, charName, cleanName, text, addHistory } from './store.js';
import { GIFT_RULES, inject } from './prompt.js';

const toast = (m, type = 'success') => window.toastr?.[type](m, '', { escapeHtml: true });
const attr = (s, name) => s.match(new RegExp(`\\b${name}\\s*=\\s*["“]([^"“”]*)["”]`, 'i'))?.[1]?.trim() || '';

export function readGifts(source) {
    return [...String(source).matchAll(/<\s*ootd\b([^>]*)>/gi)]
        .map((m) => ({
            name: cleanName(attr(m[1], 'get')),
            from: text(attr(m[1], 'from'), 60),
            type: attr(m[1], 'type').toLowerCase(),
            note: text(attr(m[1], 'note'), 100),
            look: text(attr(m[1], 'look'), 500),
        }))
        .filter((g) => g.name && g.name !== 'NAME'); // skip the example from the rules;
}

// Asks before saving anything, and skips what is already owned. Returns how many were added.
export function offerGifts(gifts) {
    let added = 0;
    for (const g of gifts) {
        const d = data();
        const outfit = g.type === 'outfit';
        const list = outfit ? d.outfits : d.items;
        if (list.some((x) => x.name.toLowerCase() === g.name.toLowerCase())) continue;
        const from = g.from || charName();
        if (!window.confirm(`Keep "${g.name}" from ${from}?`)) continue;
        list.push(
            outfit
                ? { id: uid(), name: g.name, desc: g.look || g.note, from }
                : {
                      id: uid(),
                      name: g.name,
                      desc: g.look || g.note,
                      qty: 1,
                      from,
                      carried: !['accessory', 'underwear'].includes(g.type),
                      accessory: g.type === 'accessory',
                      underwear: g.type === 'underwear',
                  },
        );
        addHistory('receive', g.name, from, g.note, g.look);
        added++;
    }
    if (added) {
        data();
        save();
        inject();
        toast(`${added} new in your collection`);
    }
    return added;
}

let busy = false;

// Reads the recent chat with one extra model request.
export async function scanChat(done) {
    const c = context();
    if (busy) return;
    if (typeof c?.generateRaw !== 'function') return toast('Please update SillyTavern to scan the chat', 'error');
    const log = (c.chat || [])
        .filter((m) => !m.is_system)
        .slice(-60)
        .map((m) => `${m.name}: ${m.mes}`)
        .join('\n')
        .slice(-24000);
    if (!log) return toast('Nothing to scan yet', 'info');
    const d = data();
    const owned = [...d.outfits, ...d.items].map((x) => x.name).join(', ') || 'nothing';
    const chatId = c.getCurrentChatId?.();
    busy = true;
    toast('Scanning the chat...', 'info');
    try {
        const reply = await c.generateRaw({
            systemPrompt: `You list what ${c.name1 || 'the user'} received in a story. ${GIFT_RULES} Reply with tags only, or NONE.`,
            prompt: `Already owned, skip these: ${owned}\n\nStory:\n${log}`,
        });
        if (context()?.getCurrentChatId?.() !== chatId) return; // another chat was opened meanwhile
        const found = readGifts(reply);
        if (!offerGifts(found)) toast('No new gifts added', 'info');
        done?.();
    } catch (e) {
        console.error('[OOTD & Bag] scan:', e);
        toast('Scan failed, please try again', 'error');
    } finally {
        busy = false;
        if (settings().enabled) inject();
    }
}
