import { encrypt } from 'web-push';
import { clientUser } from './create.js';
import { resolvePayload } from './payload.js';

const allowedOrigins = [
    'https://fcm.googleapis.com',
    'https://updates.push.services.mozilla.com',
    'https://web.push.apple.com'
];

export const subscriptionFields = {
    endpoint: true, keys: true, vapidKeyId: true, pushHost: true, expirationTime: true
};

async function sendPush(server, client, scope, payload, options, signal) {
    const url = new URL(client.endpoint);
    if (url.protocol !== 'https:' || url.username || url.password ||
        !(options.allowedOrigins ?? allowedOrigins).includes(url.origin))
        throw new Error('Push endpoint origin is not configured.');

    const host = client.pushHost ?? scope.host;
    const key = await server.kms.read({
        organizationId: scope.organizationId, host, uuid: client.vapidKeyId, material: true
    });
    if (key?.purpose !== 'vapid' || key.algorithm !== 'ES256')
        throw new Error('The subscription VAPID key was not found.');

    const authorization = server.kms.security.createVapidToken({
        publicKey: key.key.publicKey, audience: url.origin,
        subject: options.subject ?? `https://${host}`,
        expiration: Math.floor(Date.now() / 1_000) + 300
    }, key.key.privateKey);
    const { cipherText } = encrypt(client.keys.p256dh, client.keys.auth, payload, 'aes128gcm');
    const response = await fetch(url, {
        method: 'POST', body: cipherText, signal, redirect: 'error',
        headers: { Authorization: authorization, 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '300' }
    });
    await response.body?.cancel().catch(() => {});
    return response.status;
}

async function submit(server, client, scope, notification, options, signal, read, target) {
    const payload = JSON.stringify(await resolvePayload(server, scope, notification, options, target));
    if (Buffer.byteLength(payload) > 3993) throw new Error('Notification payload exceeds the Web Push size limit.');
    const status = Number.isFinite(client.expirationTime) && client.expirationTime <= Date.now()
        ? 410 : await sendPush(server, client, scope, payload, options, signal);
    if (status === 404 || status === 410) {
        await read('clients', 'update', {
            filter: { query: { endpoint: client.endpoint, vapidKeyId: client.vapidKeyId }, limit: 1 },
            object: { uuid: client.uuid, $update: { $unset: subscriptionFields } }
        });
        return 'failed';
    }
    if (status >= 200 && status < 300) return 'delivered';
    console.error(`[@cocreate/notification] Push provider returned ${status} for client ${client.uuid}.`);
    return 'retry';
}

async function deliverTargets(server, { scope, notification, options, signal, read, saveTargets, retryAt }) {
    const targets = notification.push.clients;
    const any = notification.push.delivery === 'any';
    let accepted = targets.some(target => target.status === 'delivered');
    for (const target of targets) {
        signal.throwIfAborted();
        if (!['pending', 'retry', 'processing'].includes(target.status)) continue;
        if (any && accepted) {
            Object.assign(target, { status: 'skipped', next: null });
        } else {
            const [client] = await read('clients', 'read', {
                filter: { query: { uuid: target.clientId }, limit: 1 }
            });
            const userId = client && clientUser(client);
            const associated = notification.userId ? userId === notification.userId :
                !userId && target.clientId === notification.clientId;
            let status = 'failed';
            if (associated && client?.endpoint && client.vapidKeyId && client.keys?.p256dh && client.keys?.auth) {
                try {
                    status = await submit(server, client, scope, notification, options, signal, read, target);
                } catch (error) {
                    signal.throwIfAborted();
                    status = 'retry';
                    console.error(`[@cocreate/notification] Push failed for client ${target.clientId}:`, error.message);
                }
                target.attempts = (target.attempts ?? 0) + 1;
                target.on = new Date().toISOString();
            }
            if (status === 'retry' && !retryAt) status = 'failed';
            Object.assign(target, { status, next: status === 'retry' ? retryAt : null });
            accepted ||= status === 'delivered';
        }
        await saveTargets(targets);
    }

    if (any && accepted) {
        for (const target of targets) {
            if (target.status === 'retry') Object.assign(target, { status: 'skipped', next: null });
        }
        await saveTargets(targets);
        return 'delivered';
    }
    if (targets.some(target => target.status === 'retry')) return 'retry';
    if (!accepted) return 'failed';
    return targets.every(target => target.status === 'delivered') ? 'delivered' : 'partial';
}

export async function deliverPush(server, input) {
    const { scope, notification, options = {}, signal, read, pages, saveAccepted } = input;
    if (Array.isArray(notification.push.clients)) return deliverTargets(server, { ...input, options });
    if (!notification.userId) throw new Error('Notification recipient userId is required.');
    const payload = JSON.stringify(await resolvePayload(server, scope, notification, options));
    if (Buffer.byteLength(payload) > 3993) throw new Error('Notification payload exceeds the Web Push size limit.');
    const accepted = new Set(notification.push.accepted ?? []);
    let failed = false;
    const query = {
        $or: [
            { 'session.userId': notification.userId },
            { 'session.userId': { $exists: false }, userId: notification.userId }
        ],
        endpoint: { $type: 'string' },
        vapidKeyId: { $type: 'string' }
    };
    for await (const clients of pages('clients', query)) {
        for (const client of clients) {
            signal.throwIfAborted();
            if (accepted.has(client.uuid)) continue;
            let status;
            try {
                status = Number.isFinite(client.expirationTime) && client.expirationTime <= Date.now()
                    ? 410 : await sendPush(server, client, scope, payload, options, signal);
            } catch (error) {
                signal.throwIfAborted();
                failed = true;
                console.error(`[@cocreate/notification] Push failed for client ${client.uuid}:`, error.message);
                continue;
            }
            if (status === 404 || status === 410) {
                await read('clients', 'update', {
                    filter: { query: { endpoint: client.endpoint, vapidKeyId: client.vapidKeyId }, limit: 1 },
                    object: {
                        uuid: client.uuid,
                        $update: { $unset: subscriptionFields }
                    }
                });
            } else if (status >= 200 && status < 300) {
                accepted.add(client.uuid);
                await saveAccepted([...accepted]);
            } else {
                failed = true;
                console.error(`[@cocreate/notification] Push provider returned ${status} for client ${client.uuid}.`);
            }
        }
    }
    return !failed && accepted.size > 0;
}
