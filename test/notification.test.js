import assert from 'node:assert/strict';
import test from 'node:test';
import { permission, requestPermission, show, dismiss } from '../src/client/notification.js';
import { refreshBadge } from '../src/client/badge.js';
import { renewSubscription, syncSubscription, unsubscribe } from '../src/client/push.js';
import { installNotificationWorker } from '../src/client/service-worker.js';
import { resolvePayload } from '../src/server/payload.js';

test('native permission, local and persistent presentation, and dismissal', async () => {
    let clicks = 0;
    let closed = 0;
    class Notification extends EventTarget {
        static permission = 'default';
        static async requestPermission() { return this.permission = 'granted'; }
        constructor(title, options) {
            super();
            this.title = title;
            this.options = options;
        }
    }
    const platform = { Notification, location: { origin: 'https://app.test' } };
    assert.equal(permission(platform), 'default');
    assert.equal(await requestPermission(platform), 'granted');
    const native = await show({ title: 'Local', icon: '/icon.png' }, { platform, onClick: () => clicks++ });
    native.dispatchEvent(new Event('click'));
    assert.equal(clicks, 1);
    assert.equal(native.options.icon, 'https://app.test/icon.png');
    const registration = {
        async showNotification(title, options) {
            assert.equal(title, 'Persistent');
            assert.equal(options.data.coCreateNotification, true);
            assert.equal(options.actions[0].action, 'open');
        },
        async getNotifications(query) {
            assert.deepEqual(query, { tag: 'note' });
            return [{ close: () => closed++ }];
        }
    };
    await show({ title: 'Persistent', actions: [{ action: 'open', title: 'Open' }] }, { registration, platform });
    await dismiss('note', registration);
    assert.equal(closed, 1);
});

test('push synchronizes, renews an expired or rotated key and unsubscribes', async () => {
    const oldKey = Uint8Array.of(1);
    const newKey = Uint8Array.of(2);
    let unsubscribed = 0;
    const make = (key, expirationTime = null) => ({
        expirationTime, options: { applicationServerKey: key.buffer },
        toJSON: () => ({ endpoint: 'https://push.test/client' }),
        async unsubscribe() { unsubscribed++; }
    });
    let current = make(oldKey);
    const registration = { pushManager: {
        async getSubscription() { return current; },
        async subscribe({ applicationServerKey }) { return current = make(applicationServerKey); }
    } };
    const platform = { Notification: { permission: 'granted' }, PushManager: {}, navigator: { serviceWorker: {} } };
    const requests = [];
    const send = async data => {
        requests.push(data);
        return { success: true, publicKey: 'Ag', vapidKeyId: 'version-2' };
    };
    assert.equal(await syncSubscription({ send, registration, platform }), current);
    assert.equal(unsubscribed, 1);
    assert.equal(requests.at(-1).vapidKeyId, 'version-2');
    current.expirationTime = 1;
    await renewSubscription(registration, newKey, current, 2);
    assert.equal(unsubscribed, 2);
    assert.equal(await unsubscribe({ send, registration }), true);
    assert.equal(requests.at(-1).execute, 'notification.unsubscribe');
});

test('worker handles push, badge updates, click, close, and subscription changes', async () => {
    const events = new Map();
    const messages = [];
    let opened;
    let badge;
    let shown;
    const worker = {
        location: { origin: 'https://app.test' },
        navigator: { setAppBadge: async count => { badge = count; } },
        registration: { showNotification: async (title, options) => { shown = { title, options }; } },
        clients: {
            async matchAll() { return [{ postMessage: message => messages.push(message) }]; },
            async openWindow(url) { opened = url; }
        },
        addEventListener: (name, listener) => events.set(name, listener)
    };
    let synced;
    installNotificationWorker(worker, { syncSubscription: async details => { synced = details; } });
    const fire = async (name, props) => {
        let done;
        events.get(name)({ ...props, waitUntil: promise => { done = promise; } });
        await done;
    };
    await fire('push', { data: { json: () => ({
        type: 'notification', title: 'Remote', notificationId: 'note', unseen: 4,
        icon: '/icon.png', data: { url: '/inbox' }, reference: { object: { uuid: 'affected' } }
    }) } });
    assert.equal(badge, 4);
    assert.equal(shown.options.icon, 'https://app.test/icon.png');
    assert.equal(shown.options.data.reference.object.uuid, 'affected');
    const notification = { data: shown.options.data, close() {} };
    await fire('notificationclick', { notification });
    assert.equal(opened, 'https://app.test/inbox');
    await fire('notificationclose', { notification });
    assert.equal(messages.at(-1).type, 'notification.close');
    await fire('pushsubscriptionchange', { newSubscription: { toJSON: () => ({ endpoint: 'new' }) } });
    assert.equal(synced.subscription.endpoint, 'new');
    await refreshBadge(async () => ({ success: true, count: 0 }), { clearAppBadge: async () => { badge = 0; } });
    assert.equal(badge, 0);
});

test('server resolves both payload shapes, recipient scope and trusted presentation workflow', async () => {
    const queries = [];
    const server = {
        authorize: { async request(input, userId) {
            assert.equal(userId, 'recipient');
            input.filter = { query: { authorized: true } };
            return true;
        } },
        db: { async execute(input) {
            queries.push(input);
            if (input.array === 'notifications') return { filter: { count: 3 } };
            if (input.array === 'apps') return { object: [{ notification: { icon: '/app.png' } }] };
            return { object: [{ title: 'Reference title', body: 'Reference body' }] };
        } },
        workflow: { async execute(input, options) {
            assert.equal(options.send, false);
            return { presentation: { body: 'Rendered' } };
        } }
    };
    const scope = { organizationId: 'org', host: 'app.test' };
    const payload = await resolvePayload(server, scope, {
        uuid: 'notification', userId: 'recipient', appId: 'app', array: 'items', object: { uuid: 'item' }
    }, { workflow: 'render' });
    assert.equal(payload.notificationId, 'notification');
    assert.equal(payload.reference.object.uuid, 'item');
    assert.equal(payload.title, 'Reference title');
    assert.equal(payload.body, 'Rendered');
    assert.equal(payload.icon, '/app.png');
    assert.equal(payload.unseen, 3);
    assert.equal(queries.find(query => query.array === 'notifications').filter.query.userId, 'recipient');
    assert.deepEqual(queries.find(query => query.array === 'items').filter.query, {
        $and: [{ uuid: 'item' }, { authorized: true }]
    });
    const direct = await resolvePayload(server, scope, { uuid: 'second', userId: 'recipient', title: 'Direct', body: 'Text' });
    assert.equal(direct.title, 'Direct');
    assert.deepEqual(direct.reference, {});
});
