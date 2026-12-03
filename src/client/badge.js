export async function clearBadge(browser = globalThis.navigator) {
    if (!browser?.clearAppBadge) return false;
    await browser.clearAppBadge();
    return true;
}

export async function setBadge(count, browser = globalThis.navigator) {
    if (!Number.isSafeInteger(count) || count < 0) throw new Error('Badge count must be a non-negative integer.');
    if (count === 0) return clearBadge(browser);
    if (!browser?.setAppBadge) return false;
    await browser.setAppBadge(count);
    return true;
}

export async function refreshBadge(send, browser = globalThis.navigator) {
    const response = await send({ execute: 'notification.count' });
    if (response?.success !== true) throw new Error(response?.error?.[0] || 'Could not read the unseen count.');
    await setBadge(response.count, browser);
    return response.count;
}
