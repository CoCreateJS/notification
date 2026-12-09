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

function retryAfter(value, now = Date.now()) {
    if (!value) return;
    const time = /^\d+$/.test(value) ? now + Number(value) * 1_000 :
        /^[A-Za-z]{3}/.test(value) ? Date.parse(value) : NaN;
    if (Number.isFinite(time) && time > now && time <= 8.64e15) return time;
}

async function sendPush(server, client, payload, batch) {
    const { scope, options, signal, tokens, deferRetry } = batch;
    // CoCreate DB checks update predicates before awaiting the mutation.
    // Leave expired subscriptions in place until DB supports atomic conditional cleanup.
    if (Number.isFinite(client.expirationTime) && client.expirationTime <= Date.now()) return 'failed';

    if (typeof client.endpoint !== 'string' || typeof client.vapidKeyId !== 'string' || !client.vapidKeyId)
        return 'failed';
    let url;
    try {
        url = new URL(client.endpoint);
    } catch {
        return 'failed';
    }
    if (url.protocol !== 'https:' || url.username || url.password ||
        !(options.allowedOrigins ?? allowedOrigins).includes(url.origin))
        return 'failed';

    const security = server.kms.security;
    let cipherText;
    try {
        cipherText = security.encryptWebPush(client.keys?.p256dh, client.keys?.auth, payload);
    } catch (error) {
        if (!(error instanceof TypeError || error instanceof RangeError ||
            error.code === 'ERR_CRYPTO_ECDH_INVALID_PUBLIC_KEY')) throw error;
        console.error(`[@cocreate/notification] Invalid push input for client ${client.uuid}:`, error.message);
        return 'failed';
    }

    const host = client.pushHost ?? scope.host;
    const key = await server.kms.read({
        organizationId: scope.organizationId, host, uuid: client.vapidKeyId, material: true
    });
    if (key?.purpose !== 'vapid' || key.algorithm !== 'ES256') return 'failed';

    const subject = options.subject ?? `https://${host}`;
    const cacheKey = JSON.stringify([host, client.vapidKeyId, key.version, key.key.publicKey, url.origin, subject]);
    const now = Math.floor(Date.now() / 1_000);
    let token = tokens.get(cacheKey);
    if (!token || token.expiration <= now + 30) {
        const expiration = now + 300;
        token = {
            expiration,
            authorization: security.createVapidToken({
                publicKey: key.key.publicKey, audience: url.origin, subject, expiration
            }, key.key.privateKey)
        };
        tokens.set(cacheKey, token);
    }

    const response = await fetch(url, {
        method: 'POST', body: cipherText, signal, redirect: 'manual',
        headers: { Authorization: token.authorization, 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '300' }
    });
    const { status } = response;
    const retry = status === 408 || status === 429 || (status >= 500 && status <= 599);
    const providerRetryAt = retry ? retryAfter(response.headers?.get('Retry-After')) : undefined;
    await response.body?.cancel().catch(() => {});
    if (status >= 200 && status < 300) return 'delivered';
    if (status === 404 || status === 410) return 'failed';

    console.error(`[@cocreate/notification] Push provider returned ${status} for client ${client.uuid}.`);
    if (providerRetryAt) deferRetry?.(providerRetryAt);
    return retry ? 'retry' : 'failed';
}

async function deliverTargets(server, { scope, notification, options, signal, read, saveTargets, retryAt }, batch) {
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
            let next = retryAt;
            if (associated && client?.endpoint && client.vapidKeyId && client.keys?.p256dh && client.keys?.auth) {
                try {
                    const payload = JSON.stringify(await resolvePayload(server, scope, notification, options, target));
                    status = await sendPush(server, client, payload, {
                        ...batch,
                        deferRetry(time) {
                            if (next && time > Date.parse(next)) next = new Date(time).toISOString();
                            batch.deferRetry?.(time);
                        }
                    });
                } catch (error) {
                    signal.throwIfAborted();
                    status = 'retry';
                    console.error(`[@cocreate/notification] Push failed for client ${target.clientId}:`, error.message);
                }
                target.attempts = (target.attempts ?? 0) + 1;
                target.on = new Date().toISOString();
            }
            if (status === 'retry' && !retryAt) status = 'failed';
            Object.assign(target, { status, next: status === 'retry' ? next : null });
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
    const { scope, notification, options = {}, signal, pages, saveAccepted, retryAt, deferRetry } = input;
    const batch = { scope, options, signal, tokens: new Map(), deferRetry };
    if (Array.isArray(notification.push.clients)) return deliverTargets(server, { ...input, options }, batch);
    if (!notification.userId) throw new Error('Notification recipient userId is required.');
    const payload = JSON.stringify(await resolvePayload(server, scope, notification, options));
    try {
        server.kms.security.validateWebPushPayload(payload);
    } catch (error) {
        if (!(error instanceof RangeError)) throw error;
        console.error('[@cocreate/notification]', error.message);
        return 'failed';
    }
    const accepted = new Set(notification.push.accepted ?? []);
    const failed = new Set(notification.push.failed ?? []);
    let retry = false;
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
            if (accepted.has(client.uuid) || failed.has(client.uuid)) continue;
            let status;
            try {
                status = await sendPush(server, client, payload, batch);
            } catch (error) {
                signal.throwIfAborted();
                status = 'retry';
                console.error(`[@cocreate/notification] Push failed for client ${client.uuid}:`, error.message);
            }
            if (status === 'retry') {
                retry = true;
            } else {
                (status === 'delivered' ? accepted : failed).add(client.uuid);
                await saveAccepted([...accepted], [...failed]);
            }
        }
    }
    if (retry && retryAt) return 'retry';
    if (!accepted.size) return 'failed';
    return failed.size || retry ? 'partial' : true;
}
