import { setBadge } from './badge.js';
import { show } from './notification.js';
import { renewSubscription, serializeSubscription } from './push.js';
import { resourceUrl } from '../presentation.js';

const installed = new WeakSet();

export function installNotificationWorker(worker = globalThis, {
    syncSubscription, onInteraction
} = {}) {
    if (installed.has(worker)) return;
    installed.add(worker);

    async function broadcast(message) {
        const clients = await worker.clients.matchAll({ type: 'window', includeUncontrolled: true });
        clients.forEach(client => client.postMessage(message));
        return clients;
    }

    worker.addEventListener('push', event => {
        let payload;
        try { payload = event.data?.json(); } catch { return; }
        if (payload?.type !== 'notification') return;
        const { notificationId, reference, unseen, badgeCount = unseen, foreground, ...content } = payload;
        event.waitUntil(Promise.all([
            (async () => {
                if (foreground === false) {
                    const windows = await worker.clients.matchAll({ type: 'window', includeUncontrolled: true });
                    const prefix = worker.registration.scope;
                    if (windows.some(window => window.visibilityState === 'visible' && window.focused &&
                        (!prefix || window.url?.startsWith(prefix)))) return;
                }
                await show({
                    ...content, dir: content.dir ?? 'auto', tag: content.tag ?? notificationId,
                    data: { ...content.data, notificationId, reference, coCreateNotification: true }
                }, { registration: worker.registration, platform: worker });
            })(),
            (async () => {
                try {
                    if (Number.isSafeInteger(badgeCount) && badgeCount >= 0) await setBadge(badgeCount, worker.navigator);
                } finally {
                    await broadcast({ type: 'notification.refresh' });
                }
            })()
        ]));
    });

    worker.addEventListener('pushsubscriptionchange', event => {
        event.waitUntil((async () => {
            let subscription = event.newSubscription ?? await worker.registration.pushManager.getSubscription();
            const key = event.oldSubscription?.options?.applicationServerKey;
            if (!subscription && key &&
                await worker.registration.pushManager.permissionState({ userVisibleOnly: true, applicationServerKey: key }) === 'granted') {
                try { subscription = await renewSubscription(worker.registration, key, null); }
                catch (error) {
                    await broadcast({ type: 'notification.subscriptionchange', renew: true });
                    throw error;
                }
            }
            const details = {
                subscription: serializeSubscription(subscription),
                previous: serializeSubscription(event.oldSubscription)
            };
            try {
                if (syncSubscription) await syncSubscription(details);
            } finally {
                await broadcast({ type: 'notification.subscriptionchange', ...details });
            }
        })());
    });

    function interaction(event, type) {
        const data = event.notification.data;
        if (data?.coCreateNotification !== true) return;
        const details = { type, action: event.action || '', data };
        event.waitUntil((async () => {
            const clients = await broadcast(details);
            if (await onInteraction?.(details) === true || type !== 'notification.click') return;
            const path = data.actionUrls?.[details.action] ?? data.url ?? '/';
            const url = resourceUrl(path, worker.location.origin, true);
            if (!url) return;
            const existing = clients.find(client => client.url === url);
            if (existing) await existing.focus();
            else await worker.clients.openWindow(url);
        })());
    }

    worker.addEventListener('notificationclick', event => {
        if (event.notification.data?.coCreateNotification === true) event.notification.close();
        interaction(event, 'notification.click');
    });
    worker.addEventListener('notificationclose', event => interaction(event, 'notification.close'));
}

export default installNotificationWorker;
