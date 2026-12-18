import { SocketClient as socket } from '@cocreate/socket';
import { actions } from "@cocreate/elements";
import * as native from './notification.js';
import * as push from './push.js';
import * as badge from './badge.js';

export { native, push, badge };

const send = data => socket.send(data);
const preference = 'cocreate.notification.push';
let pushOperation = Promise.resolve();
let renewalTimer;

function optedIn(value) {
    try {
        if (value !== undefined) localStorage.setItem(preference, value ? 'enabled' : 'disabled');
        return localStorage.getItem(preference) === 'enabled';
    } catch { return false; }
}

function queuePush(operation) {
    const result = pushOperation.then(operation);
    pushOperation = result.catch(() => {});
    return result;
}

function scheduleRenewal(subscription) {
    clearTimeout(renewalTimer);
    if (Number.isFinite(subscription?.expirationTime)) {
        const delay = Math.max(1000, subscription.expirationTime - Date.now());
        renewalTimer = setTimeout(reconcile, Math.min(2_147_483_647, delay));
    }
}

export async function handlePushPermission() {
    // Request permission while the caller's user activation is still available.
    if (!push.supportsPush() || await native.requestPermission() !== 'granted') return null;
    return queuePush(async () => {
        const subscription = await push.syncSubscription({ send, subscribe: true });
        if (subscription) optedIn(true);
        scheduleRenewal(subscription);
        return subscription;
    });
}

export function unsubscribePush() {
    optedIn(false);
    clearTimeout(renewalTimer);
    return queuePush(() => push.unsubscribe({ send }));
}

let initialized = false;
let refreshTimer;
let syncPending;
let refreshPending;
const report = error => console.error('[@cocreate/notification]', error.message);

function refresh() {
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(async () => {
        if (refreshPending) {
            refresh();
            return;
        }
        refreshPending = badge.refreshBadge(send);
        try { await refreshPending; } catch (error) { report(error); }
        finally { refreshPending = null; }
    }, 100);
}

function reconcile() {
    if (!syncPending) {
        syncPending = queuePush(async () => {
            const registration = await navigator.serviceWorker?.getRegistration();
            if (!registration) return;
            const subscription = await push.syncSubscription({ send, registration, subscribe: optedIn() });
            scheduleRenewal(subscription);
        }).catch(report).finally(() => { syncPending = null; });
    }
    return syncPending;
}

export function init() {
    if (initialized || typeof window === 'undefined') return;
    initialized = true;

    for (const [name, callback, status] of [
        ['notification.subscribe', handlePushPermission, 'subscribed'],
        ['notification.unsubscribe', unsubscribePush, 'unsubscribed']
    ]) {
        actions.init({
            name,
            callback: async action => {
                try {
                    if (await callback()) action.element?.dispatchEvent(new CustomEvent('notification', { detail: { status } }));
                } catch (error) { report(error); }
            }
        });
    }

    const onConnect = () => { refresh(); void reconcile(); };
    socket.listen('connect', onConnect);
    socket.listen('db', message => {
        if (message.array === 'notifications' && /^db\.object\.(create|update|delete)$/.test(message.execute)) refresh();
    });
    window.addEventListener('focus', onConnect);
    window.addEventListener('online', onConnect);
    navigator.serviceWorker?.addEventListener('controllerchange', reconcile);
    navigator.serviceWorker?.addEventListener('message', ({ data }) => {
        if (data?.type === 'notification.subscriptionchange') {
            if (!data.subscription && data.previous)
                void send({ execute: 'notification.unsubscribe', subscription: data.previous }).catch(report);
            else void reconcile();
        } else if (data?.type === 'notification.refresh') refresh();
        else if (['notification.click', 'notification.close'].includes(data?.type))
            window.dispatchEvent(new CustomEvent(data.type, { detail: data }));
    });
    if (navigator.setAppBadge) {
        refresh();
        // Refresh visible clients even when a background database write has no socket broadcast.
        setInterval(() => { if (!document.hidden) refresh(); }, 60_000);
    }
    void reconcile();
}

init();

export default { init, native, push, badge, handlePushPermission, unsubscribePush };
