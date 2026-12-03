import { encrypt } from 'web-push';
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

export async function deliverPush(server, { scope, notification, options = {}, signal, read, pages, saveAccepted }) {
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
