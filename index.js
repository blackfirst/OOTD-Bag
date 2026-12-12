// LOAD ORDER 1/5: entry point
// OOTD & Bag - entry point

import * as ST from '../../../../script.js';
import { eventSource, event_types } from '../../../../script.js';
import { context, settings, save } from './store.js';
import { inject, stripTag, applyTag, syncWithMessage } from './prompt.js';
import { readGifts, offerGifts } from './gifts.js';
import { setupPanel, placeButton, render, reset, close } from './ui.js';

function on(name, fn) {
    if (!name) return;
    eventSource.on(name, (...args) => {
        try {
            fn(...args);
        } catch (e) {
            console.error(`[OOTD & Bag] ${name}:`, e);
        }
    });
}

const refresh = () => {
    inject();
    render();
};

function handleReply(id) {
    if (!settings().enabled) return;
    const c = context();
    const idx = Number.isInteger(id) ? id : (c?.chat?.length || 0) - 1;
    const msg = c?.chat?.[idx];
    if (msg && !msg.is_user && typeof msg.mes === 'string' && stripTag(msg.mes) !== msg.mes.trim()) {
        if (settings().autoTag) applyTag(msg);
        const raw = msg.mes;
        const gifts = settings().gifts ? readGifts(raw) : [];
        const chatId = c.getCurrentChatId?.();
        // Ask after the message is on screen, and only if the same chat is still open.
        if (gifts.length)
            setTimeout(() => {
                if (context()?.getCurrentChatId?.() === chatId && offerGifts(gifts)) render();
            }, 300);
        msg.mes = stripTag(raw);
        if (msg.swipes?.[msg.swipe_id] === raw) msg.swipes[msg.swipe_id] = msg.mes;
        c.saveChat?.();
        ST.updateMessageBlock?.(idx, msg);
        save();
    }
    refresh();
}

jQuery(() => {
    settings();
    setupPanel();
    placeButton();
    inject();

    on(event_types.GENERATION_STARTED, (type) => {
        // Regenerate discards the last reply, so undo the outfit change it made.
        const chat = context()?.chat || [];
        const last = chat[chat.length - 1];
        if (type === 'regenerate' && last && !last.is_user && typeof last.ootd_bag_base === 'string') {
            syncWithMessage({ ootd_bag_base: last.ootd_bag_base });
        }
        inject(type);
    });
    on(event_types.MESSAGE_SENT, () => inject());
    on(event_types.CHAT_CHANGED, () => {
        reset();
        inject();
    });
    on(event_types.MESSAGE_SWIPED, (id) => {
        const chat = context()?.chat || [];
        if (id === chat.length - 1 && syncWithMessage(chat[id])) refresh();
    });
    on(event_types.CHARACTER_MESSAGE_RENDERED, handleReply);
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') close();
    });
});
