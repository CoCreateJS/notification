import { permission, requestPermission } from './notification.js';

export function supportsPush(platform = globalThis) {
    return Boolean(platform.navigator?.serviceWorker && platform.PushManager && platform.Notification);
}

export async function pushPermission(registration, platform = globalThis) {
    if (registration?.pushManager?.permissionState)
        return registration.pushManager.permissionState({ userVisibleOnly: true });
    return permission(platform);
}

export async function getSubscription(registration) {
    const worker = registration ?? await globalThis.navigator?.serviceWorker?.ready;
    return worker ? worker.pushManager.getSubscription() : null;
}

export function serializeSubscription(subscription) {
    return subscription?.toJSON() ?? null;
}

function decodeKey(value) {
    const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
    return Uint8Array.from(atob(base64), character => character.charCodeAt(0));
}

function sameKey(actual, expected) {
    const bytes = new Uint8Array(actual ?? []);
    return bytes.length === expected.length && bytes.every((byte, index) => byte === expected[index]);
}

export async function renewSubscription(registration, applicationServerKey, subscription, now = Date.now()) {
    if (subscription && (subscription.expirationTime == null || subscription.expirationTime > now) &&
        sameKey(subscription.options?.applicationServerKey, applicationServerKey)) return subscription;
    if (subscription) await subscription.unsubscribe();
    return registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
}

async function request(send, envelope) {
    const response = await send(envelope);
    if (response?.success !== true) throw new Error(response?.error?.[0] || 'Push request failed.');
    return response;
}

export async function syncSubscription({ send, registration, subscribe = false, prompt = false, platform = globalThis }) {
    if (!supportsPush(platform)) return null;
    if (prompt && await requestPermission(platform) !== 'granted') return null;
    if (permission(platform) !== 'granted') return null;
    const worker = registration ?? await platform.navigator.serviceWorker.ready;
    const current = await getSubscription(worker);
    if (!current && !subscribe) return null;
    const { publicKey, vapidKeyId } = await request(send, { execute: 'notification.publicKey' });
    const subscription = await renewSubscription(worker, decodeKey(publicKey), current);
    await request(send, {
        execute: 'notification.subscription', vapidKeyId,
        subscription: serializeSubscription(subscription)
    });
    return subscription;
}

export async function unsubscribe({ send, registration }) {
    const subscription = await getSubscription(registration);
    if (!subscription) return false;
    const serialized = serializeSubscription(subscription);
    await subscription.unsubscribe();
    await request(send, { execute: 'notification.unsubscribe', subscription: serialized });
    return true;
}
