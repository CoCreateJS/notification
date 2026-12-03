import { notificationOptions, resourceUrl } from '../presentation.js';

export function permission(platform = globalThis) {
    return platform.Notification?.permission ?? 'unsupported';
}

export async function requestPermission(platform = globalThis) {
    const state = permission(platform);
    return state === 'default' && platform.Notification.requestPermission
        ? platform.Notification.requestPermission()
        : state;
}

export async function show(content, { registration, persistent = false, onClick, onClose, platform = globalThis } = {}) {
    const { title, options } = notificationOptions(content, platform.location?.origin);
    if (registration || persistent) {
        const worker = registration ?? await platform.navigator?.serviceWorker?.ready;
        if (!worker) throw new Error('A service worker registration is required.');
        await worker.showNotification(title, {
            ...options, data: { ...options.data, coCreateNotification: true }
        });
        return;
    }
    if (permission(platform) !== 'granted') throw new Error('Notification permission is required.');
    // Actions are supported on persistent notifications.
    delete options.actions;
    const notification = new platform.Notification(title, options);
    notification.addEventListener('click', event => {
        if (onClick) return onClick(event);
        const url = options.data?.url && resourceUrl(options.data.url, platform.location.origin, true);
        if (url) platform.location.assign(url);
    });
    if (onClose) notification.addEventListener('close', onClose);
    return notification;
}

export async function dismiss(tag, registration) {
    const notifications = await registration.getNotifications(tag == null ? {} : { tag });
    notifications.forEach(notification => notification.close());
}
