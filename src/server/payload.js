import { presentation } from '../presentation.js';

export async function countUnseen(server, scope, userId) {
    if (!userId) return 0;
    const response = await server.db.execute({
        ...scope, execute: 'db.object.read', array: 'notifications',
        filter: { query: { userId, $or: [{ 'seen.on': null }, { 'seen.on': { $exists: false } }] }, limit: 1 }
    });
    if (!response || response.success === false || !Number.isSafeInteger(response.filter?.count))
        throw new Error('Could not count unseen notifications.');
    return response.filter.count;
}

async function referenceRecord(server, scope, userId, array, uuid) {
    if (!array || !uuid || !server.authorize?.request) return;
    const request = {
        ...scope, execute: 'db.object.read', array, userId,
        filter: { query: { uuid }, limit: 1 }
    };
    let authorized;
    try {
        authorized = await server.authorize.request(request, userId);
    } catch (error) {
        if (error.code === 'AUTHORIZATION_DENIED') return;
        throw error;
    }
    const result = await server.db.execute({
        ...request,
        filter: { ...authorized.filter, query: { $and: [{ uuid }, authorized.filter?.query ?? {}] }, limit: 1 }
    });
    if (!result || result.success === false) throw new Error('Notification reference could not be read.');
    const record = result.object?.[0];
    if (!record || !authorized.filter?.key) return record;
    const keys = authorized.filter.key;
    const includes = Object.values(keys).some(value => value === true || value === 1);
    return Object.fromEntries(Object.entries(record).filter(([key]) =>
        includes ? keys[key] === true || keys[key] === 1 : keys[key] !== false && keys[key] !== 0));
}

export async function resolvePayload(server, scope, notification, options = {}) {
    const { uuid, userId, appId, array, object } = notification;
    const [app, record, unseen] = await Promise.all([
        referenceRecord(server, scope, userId, 'apps', appId),
        referenceRecord(server, scope, userId, array, object?.uuid),
        countUnseen(server, scope, userId)
    ]);
    const reference = {
        ...(appId && { appId }),
        ...(array && object?.uuid && { array, object: { uuid: object.uuid } })
    };
    const configured = appId && Object.hasOwn(options.apps ?? {}, appId) ? options.apps[appId] : undefined;
    const referenceText = { title: record?.title, body: record?.body };
    let content = presentation(options.presentation, app?.notification, configured, referenceText, record?.notification, notification);
    const workflow = configured?.workflow ?? options.workflow;
    if (workflow) {
        const reply = await server.workflow.execute({
            ...scope, execute: `workflow.${workflow}`, userId,
            notificationId: uuid, reference, presentation: content
        }, { send: false });
        if (reply?.error?.length || reply?.success === false)
            throw new Error('Notification presentation workflow failed.');
        content = presentation(content, reply?.presentation);
    }
    return {
        title: 'New notification', ...content,
        type: 'notification', notificationId: uuid, reference, unseen
    };
}
