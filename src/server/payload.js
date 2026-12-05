import { db } from './database.js';
import { presentation } from '../presentation.js';

export async function countUnseen(server, scope, userId, clientId) {
    if (!userId && !clientId) return 0;
    const response = await server.db.execute({
        ...scope, execute: 'db.object.read', array: 'notifications',
        filter: { query: { ...(userId ? { userId } : { clientId, userId: { $exists: false } }), $or: [{ 'seen.on': null }, { 'seen.on': { $exists: false } }] }, limit: 1 }
    });
    if (!response || response.success === false || !Number.isSafeInteger(response.filter?.count))
        throw new Error('Could not count unseen notifications.');
    return response.filter.count;
}

export async function authorizedRead(server, scope, userId, array, uuid) {
    if (!server.authorize?.request) return { allowed: false };
    const request = {
        ...scope, execute: 'db.object.read', array, userId,
        filter: { query: uuid ? { uuid } : {}, limit: 1 }
    };
    let authorized;
    try {
        authorized = await server.authorize.request(request, userId);
    } catch (error) {
        if (error.code === 'AUTHORIZATION_DENIED') return { allowed: false };
        throw error;
    }
    if (!authorized || authorized.storage !== scope.storage || authorized.database !== scope.database)
        return { allowed: false };
    const filter = authorized.filter;
    if (!uuid) return { allowed: !Object.keys(filter?.query ?? {}).length && !filter?.search };
    const [record] = await db(server, scope, array, 'read', {
        filter: { ...filter, isFilter: true, query: { $and: [{ uuid }, filter?.query ?? {}] }, limit: 1 }
    });
    if (!record) return { allowed: false };
    if (!filter?.key) return { allowed: true, record };
    const keys = filter.key;
    const includes = Object.values(keys).some(value => value === true || value === 1);
    const visible = Object.entries(record).filter(([key]) => {
        if (includes && keys[key] !== true && keys[key] !== 1) return false;
        return !Object.entries(keys).some(([path, value]) =>
            (value === false || value === 0) && (path === key || path.startsWith(key + '.') || path.startsWith(key + '[')));
    });
    return { allowed: true, record: Object.fromEntries(visible) };
}

export async function resolveContent(server, scope, notification, options = {}, authorizedRecord) {
    const { uuid, userId, appId, array, object, storage, database } = notification;
    const reference = {
        ...(appId && { appId }),
        ...(array && object?.uuid && { array, object: { uuid: object.uuid } })
    };
    const [app, record] = await Promise.all([
        appId ? authorizedRead(server, scope, userId, 'apps', appId).then(result => result.record) : undefined,
        authorizedRecord ?? (array && object?.uuid
            ? authorizedRead(server, { ...scope, ...(storage && { storage }), ...(database && { database }) },
                userId, array, object.uuid).then(result => result.record)
            : undefined)
    ]);
    const configured = appId && Object.hasOwn(options.apps ?? {}, appId) ? options.apps[appId] : undefined;
    const referenceText = { title: record?.title, body: record?.body };
    let content = presentation(options.presentation, app?.notification, configured, referenceText, record?.notification, notification);
    const workflow = configured?.workflow ?? options.workflow;
    if (workflow) {
        const reply = await server.workflow.execute({
            ...scope, execute: `workflow.${workflow}`,
            [workflow]: { userId, notificationId: uuid, reference, presentation: content }
        }, { send: false });
        if (reply?.error?.length || reply?.success === false)
            throw new Error('Notification presentation workflow failed.');
        content = presentation(content, reply?.presentation);
    }
    return { title: 'New notification', ...content };
}

export async function resolvePayload(server, scope, notification, options = {}, target) {
    const { uuid, userId, clientId, appId, array, object } = notification;
    const reference = {
        ...(appId && { appId }),
        ...(array && object?.uuid && { array, object: { uuid: object.uuid } })
    };
    const [content, badgeCount] = await Promise.all([
        target ? presentation(notification, target.options) : resolveContent(server, scope, notification, options),
        countUnseen(server, scope, userId, clientId)
    ]);
    return {
        ...content, foreground: target?.options?.foreground ?? notification.foreground,
        type: 'notification', notificationId: uuid, reference, badgeCount, unseen: badgeCount
    };
}
