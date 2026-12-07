import { presentation } from '../presentation.js';
import { db, pages } from './database.js';
import { merge } from './config.js';
import { authorizedRead, resolveContent } from './payload.js';

const fields = ['execute', 'storage', 'database', 'array', 'uuid'];
const channels = ['email', 'sms'];
const pending = () => ({ status: 'pending', attempts: 0, on: null, next: null });

function matchProperties(data) {
    return Object.fromEntries(fields.map(field => [
        field, field === 'uuid' ? data.object?.uuid ?? data.uuid : data[field]
    ]).filter(([, value]) => typeof value === 'string' && value.length));
}

export function matchesWatch(watch, data) {
    const properties = matchProperties(data);
    return Array.isArray(watch) && watch.some(entry => {
        if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return false;
        const constraints = Object.entries(entry);
        return constraints.length > 0 && constraints.every(([key, values]) =>
            Object.hasOwn(properties, key) && Array.isArray(values) && values.includes(properties[key]));
    });
}

export function candidateQuery(data) {
    const terms = Object.entries(matchProperties(data)).map(([key, value]) => ({ [key]: { $in: [value] } }));
    return terms.length ? { 'notification.watch': { $elemMatch: { $or: terms } } } : null;
}

export function clientUser(client) {
    return Object.hasOwn(client.session ?? {}, 'userId') ? client.session.userId : client.userId;
}

function channelEnabled(config, channel, fallback) {
    const value = config[channel];
    return (typeof value === 'boolean' ? value : value?.enabled) ?? fallback;
}

function foreground(...sources) {
    const value = sources.reduce((resolved, source) => source?.foreground ?? resolved, undefined);
    return value === undefined ? {} : { foreground: value };
}

export async function createNotifications(server, data, { broadcastOrganizationId } = {}) {
    const { organizationId, host, userId: actorUserId, clientId: actorClientId, appId } = data;
    if (typeof organizationId !== 'string' || !organizationId || typeof host !== 'string' || !host) throw new TypeError('Notification creation requires organizationId and host.');
    if (broadcastOrganizationId !== undefined && broadcastOrganizationId !== organizationId)
        throw new Error('Broadcast is outside the authorized organization.');
    const scope = { organizationId, host };
    const broadcast = broadcastOrganizationId === organizationId;
    if (broadcast) {
        if (!server.authorize?.request) throw new Error('Broadcast authorization is unavailable.');
        const authorization = await server.authorize.request({ ...scope, userId: actorUserId, execute: 'notification.broadcast' });
        if (authorization.authorize !== true) throw Object.assign(new Error('Broadcast is not authorized.'), { code: 'AUTHORIZATION_DENIED' });
    }
    const query = broadcast ? {} : candidateQuery(data);
    if (!query) return [];

    const platform = { organizationId: server.organizationId, host: server.host };
    const [organization] = await db(server, platform, 'organizations', 'read', {
        filter: { query: { uuid: organizationId }, limit: 1 }
    });
    if (organization?.enabled === false || (!organization && organizationId !== platform.organizationId)) return [];
    const defaults = await server.config.get('notification');
    const runtime = organizationId === platform.organizationId ? await server.config.query?.('notification') : undefined;
    const organizationConfig = merge(merge(defaults, runtime), organization?.notification);
    const read = (array, action, input) => db(server, scope, array, action, input);

    const properties = matchProperties(data);
    const { uuid, array, execute, storage, database } = properties;
    const resourceScope = { ...scope, ...(storage && { storage }), ...(database && { database }) };
    // Resource UUIDs are valid watch keys on their own. Authorization still requires an array for object reads.
    if (uuid && !array) return [];

    const created = { on: new Date().toISOString() };
    const users = new Map();
    const recipients = new Map();
    for await (const clients of pages(read, 'clients', query)) {
        for (const client of clients) {
            const userId = clientUser(client) || undefined;
            if (userId && !users.has(userId)) {
                const [user] = await read('users', 'read', { filter: { query: { uuid: userId }, limit: 1 } });
                users.set(userId, user);
            }
            const user = users.get(userId);
            if (userId && (!user || user.enabled === false)) continue;
            const recipientConfig = merge(organizationConfig, user?.notification);
            const config = merge(recipientConfig, client.notification);
            if (config.enabled === false || (!broadcast && !matchesWatch(config.watch, data))) continue;
            const isActor = (userId && userId === actorUserId) || client.uuid === actorClientId;
            if (isActor && config.notifyActor !== true) continue;

            const key = userId ? `user:${userId}` : `client:${client.uuid}`;
            if (!recipients.has(key)) {
                const access = array
                    ? await authorizedRead(server, resourceScope, userId, array, uuid)
                    : appId ? await authorizedRead(server, scope, userId, 'apps', appId) : { allowed: true };
                if (!access.allowed) {
                    recipients.set(key, null);
                    continue;
                }
                const reference = { ...(typeof appId === 'string' && appId && { appId }), ...(array && { array }), ...(uuid && { object: { uuid } }) };
                const content = await resolveContent(server, scope, {
                    ...presentation(recipientConfig, recipientConfig.presentation, data), ...reference, storage, database, userId
                }, {
                    apps: organizationConfig.push?.apps,
                    workflow: organizationConfig.push?.workflow,
                    presentation: recipientConfig.push?.presentation
                }, array ? access.record : undefined);
                const record = {
                    ...(userId ? { userId } : { clientId: client.uuid }),
                    ...reference, ...(execute && { execute }), ...(storage && { storage }),
                    ...(database && { database }), created, seen: { on: null }, ...content,
                    ...foreground(recipientConfig, recipientConfig.push, recipientConfig.presentation, recipientConfig.push?.presentation, data)
                };
                for (const channel of channels) {
                    if (userId && channelEnabled(recipientConfig, channel, false)) record[channel] = pending();
                }
                recipients.set(key, record);
            }

            const record = recipients.get(key);
            if (!record || !channelEnabled(config, 'push', true) || !client.endpoint ||
                !client.vapidKeyId || !client.keys?.p256dh || !client.keys?.auth ||
                (Number.isFinite(client.expirationTime) && client.expirationTime <= Date.now())) continue;
            record.push ??= {
                ...pending(), delivery: recipientConfig.push?.delivery === 'all' ? 'all' : 'any', clients: []
            };
            record.push.clients.push({
                clientId: client.uuid, ...pending(),
                options: {
                    ...presentation(client.notification, client.notification?.presentation, client.notification?.push?.presentation),
                    ...foreground(config, config.push, config.presentation, config.push?.presentation, data, client.notification, client.notification?.push,
                        client.notification?.presentation, client.notification?.push?.presentation)
                }
            });
        }
    }

    const object = [...recipients.values()].filter(Boolean);
    return object.length ? read('notifications', 'create', { object }) : [];
}
