/********************************************************************************
 * Copyright (C) 2023-2026 CoCreate and Contributors.
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published
 * by the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
 * GNU Affero General Public License for more details.
 *
 * You should have received a copy of the GNU Affero General Public License
 * along with this program. If not, see <https://www.gnu.org/licenses/>.
 ********************************************************************************/

import { initProcessor } from './processor.js';
import { subscriptionFields } from './push.js';
import { createNotifications } from './create.js';
import { countUnseen } from './payload.js';

let server = null;

export { matchesWatch } from './create.js';

/** Creates notifications for a trusted server event. */
export async function create(data, options) {
    if (!server) throw new Error('Notification service is not initialized.');
    return createNotifications(server, data, options);
}

/**
 * Specifically registers client identifiers and associated active user pairings.
 * @public
 * @environment server
 */
export function addUser({ clientId, userId, organizationId, host }) {
    if (!clientId || !userId) return;
    return server.db.execute({
        execute: 'db.object.update', organizationId, host, array: 'clients',
        object: { uuid: clientId, userId }
    });
}

async function readVapidKey({ organizationId, host }) {
    const kms = server.kms;
    const selector = { organizationId, host, identifier: 'notification.vapid' };
    const key = await kms.read(selector);
    if (key) return key;

    try {
        return await kms.create({
            ...selector, type: 'cryptographic', purpose: 'vapid', algorithm: 'ES256',
            name: 'Push Notifications',
            description: 'Application push notification signing key'
        });
    } catch (error) {
        if (!/duplicate identity|UUID already exists/i.test(error.message)) throw error;
        const winner = await kms.read(selector);
        if (!winner) throw error;
        return winner;
    }
}

/**
 * Reads the shared VAPID public key through the server KMS API.
 * @public
 * @environment server
 */
export async function publicKey(data) {
    const key = await readVapidKey(data);
    return { publicKey: key.key.publicKey, vapidKeyId: key.uuid };
}

/**
 * Persists a push endpoint on its client record with the VAPID key identity.
 * @public
 * @environment server
 */
export async function subscription(data) {
    const { clientId, userId, organizationId, host, vapidKeyId, subscription } = data;
    if (!clientId || !subscription?.endpoint || !subscription.keys?.p256dh || !subscription.keys?.auth)
        throw new Error('[@cocreate/notification] Client UUID, push endpoint and subscription keys are required.');

    const key = vapidKeyId
        ? await server.kms.read({ organizationId, host, uuid: vapidKeyId })
        : await readVapidKey(data);
    if (key?.identifier !== 'notification.vapid' || !['active', 'historical'].includes(key.status))
        throw new Error('[@cocreate/notification] The subscription VAPID key is unavailable.');

    return server.db.execute({
        execute: 'db.object.update',
        host: data.host,
        array: 'clients',
        organizationId: data.organizationId,
        object: {
            uuid: clientId,
            endpoint: subscription.endpoint,
            expirationTime: subscription.expirationTime ?? null,
            keys: { p256dh: subscription.keys.p256dh, auth: subscription.keys.auth },
            pushHost: host,
            ...(userId && { userId }),
            vapidKeyId: key.uuid,
            privateKey: null,
            publicKey: null,
            jwt: null,
            headers: null
        }
    });
}

export function unsubscribe({ clientId, organizationId, host, subscription }) {
    if (!clientId || !subscription?.endpoint) return;
    return server.db.execute({
        execute: 'db.object.update', organizationId, host, array: 'clients',
        filter: { query: { endpoint: subscription.endpoint }, limit: 1 },
        object: { uuid: clientId, $update: { $unset: subscriptionFields } }
    });
}

const handlers = new Map([
    ['notification.publicKey', publicKey],
    ['notification.subscription', subscription],
    ['notification.user', addUser],
    ['notification.unsubscribe', unsubscribe],
    ['notification.count', async ({ userId, organizationId, host }) => ({
        count: await countUnseen(server, { organizationId, host }, userId)
    })]
]);

async function execute(data, { send = false } = {}) {
    const { subscription: submitted, ...reply } = data;
    const handler = handlers.get(data.execute);
    let result;
    try {
        if (!handler) throw new Error('Unknown notification operation.');
        const response = await handler(data);
        const errors = [].concat(response?.error ?? []);
        if (response?.success === false || errors.length)
            throw new Error(errors.join('; ') || 'Notification request failed.');
        if (data.execute === 'notification.subscription' && !response?.object?.length)
            throw new Error('Client record was not found.');
        result = { success: true };
        if (['notification.publicKey', 'notification.count'].includes(data.execute)) Object.assign(result, response);
    } catch (error) {
        result = { success: false, error: [error.message] };
    }
    if (send) await server.send({ ...reply, ...result });
    return result;
}

/**
 * Auto-initialization loop.
 * @public
 * @environment server
 */
export async function init(serverInstance) {
    if (!serverInstance?.db?.execute || typeof serverInstance.on !== 'function') {
        throw new Error('[@cocreate/notification] init requires a server with db.execute() and on().');
    }

    server = serverInstance;
    const processor = await initProcessor(server);
    for (const name of handlers.keys()) {
        server.on(name, data => {
            void execute({ ...data, execute: name }, { send: name === 'notification.publicKey' })
                .catch(error => console.error('[@cocreate/notification] Socket response failed:', error.message));
        });
    }

    return { create: (data, options) => createNotifications(serverInstance, data, options), execute, addUser, publicKey, subscription, unsubscribe, stop: processor.stop };
}

export default { init, create };

/**
 * Simple HTML5 & JavaScript component add, update & remove values in element's notification from input, select or js api. Easily configured using HTML5 notification and/or JavaScript API.
 *
 * @module notification
 * @environment server
 */
