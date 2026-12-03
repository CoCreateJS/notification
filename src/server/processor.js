import { randomUUID } from 'node:crypto';
import { deliverPush } from './push.js';

const defaults = {
    interval: 300_000,
    retention: { seen: 2_592_000_000, unseen: 7_776_000_000 },
    push: { retry: { attempts: 3, delay: 60_000, strategy: 'exponential' } },
    email: { retry: { attempts: 5, delay: 300_000, strategy: 'exponential' } },
    sms: { retry: { attempts: 2, delay: 60_000, strategy: 'fixed' } }
};

const channels = { push: deliverPush, email: null, sms: null };
const batch = 50;
const timeout = 60_000;
const lease = 120_000;
const maxTimer = 2_147_483_647;
const iso = (time = Date.now()) => new Date(time).toISOString();
const absent = field => ({ $or: [{ [field]: null }, { [field]: { $exists: false } }] });
const order = [{ key: 'uuid', direction: 'asc' }];

function merge(base, override = {}) {
    const merged = { ...base };
    for (const [key, value] of Object.entries(override ?? {})) {
        merged[key] = value && typeof value === 'object' && !Array.isArray(value)
            ? merge(base?.[key], value)
            : value;
    }
    return merged;
}

async function db(server, scope, array, operation, fields) {
    const response = await server.db.execute({ ...scope, array, execute: `db.object.${operation}`, ...fields });
    const errors = [].concat(response?.error ?? []);
    if (!response || response.success === false || errors.length)
        throw new Error(`[@cocreate/notification] ${array} ${operation}: ${errors.join('; ') || 'No response'}`);
    return response.object ?? [];
}

async function* pages(read, array, query) {
    let after;
    for (;;) {
        const filter = { limit: batch, sort: order, query: after ? { $and: [query, { uuid: { $gt: after } }] } : query };
        const records = await read(array, 'read', { filter });
        if (!records.length) return;
        yield records;
        if (records.length < batch) return;
        after = records.at(-1).uuid;
    }
}

async function* scopes(server) {
    const organizationId = server.organizationId ?? server.uuid;
    const platform = { organizationId, host: server.host };
    const storage = server.db.config?.storage ?? 'production';
    const database = server.db.config?.database ?? 'app';
    const seen = new Set();

    function resolve(id, mapping) {
        if (!id || !mapping.name || !mapping.storage || !mapping.database) return;
        const key = JSON.stringify([id, mapping.storage, mapping.database]);
        if (seen.has(key)) return;
        seen.add(key);
        return { organizationId: id, host: mapping.name, storage: mapping.storage, database: mapping.database };
    }

    const own = resolve(organizationId, { name: server.host, storage, database });
    if (own) yield own;

    const read = (array, operation, fields) => db(server, platform, array, operation, fields);
    for await (const organizations of pages(read, 'organizations', {})) {
        for (const organization of organizations) {
            if (organization.enabled === false) continue;
            for (const mapping of Array.isArray(organization.host) ? organization.host : []) {
                const scope = resolve(organization.uuid, mapping);
                if (scope) yield scope;
            }
        }
    }
}

function due(channel, now) {
    return {
        $or: [
            { [`${channel}.status`]: 'pending', $or: [
                { [`${channel}.next`]: { $lte: now } }, absent(`${channel}.next`)
            ] },
            { [`${channel}.status`]: { $in: ['retry', 'processing'] }, [`${channel}.next`]: { $lte: now } }
        ]
    };
}

function retentionQuery(retention, now) {
    const query = [];
    if (Number.isFinite(retention?.seen) && retention.seen >= 0)
        query.push({ 'seen.on': { $type: 'string', $lte: iso(now - retention.seen) } });
    if (Number.isFinite(retention?.unseen) && retention.unseen >= 0)
        query.push({ $and: [absent('seen.on'), { 'created.on': { $type: 'string', $lte: iso(now - retention.unseen) } }] });
    return query.length ? { $or: query } : null;
}

function idle(now) {
    return { $nor: Object.keys(channels).map(channel => ({
        [`${channel}.status`]: 'processing', [`${channel}.next`]: { $gt: now }
    })) };
}

function update(read, uuid, query, $set, $unset = {}) {
    return read('notifications', 'update', {
        filter: { query, limit: 1 },
        object: { uuid, $update: { $set, $unset } }
    });
}

async function applyRetention(read, retention, signal) {
    const now = iso();
    const expired = retentionQuery(retention, Date.parse(now));
    if (!expired) return;
    const query = { $and: [expired, idle(now)] };
    const candidates = await read('notifications', 'read', { filter: { query, limit: batch, sort: order } });
    for (const record of candidates) {
        signal.throwIfAborted();
        const updates = {};
        for (const channel of Object.keys(channels)) {
            if (!['pending', 'retry', 'processing'].includes(record[channel]?.status)) continue;
            updates[`${channel}.status`] = 'expired';
            updates[`${channel}.on`] = now;
            updates[`${channel}.next`] = null;
        }
        if (Object.keys(updates).length && !(await update(read, record.uuid, query, updates)).length) continue;
        await read('notifications', 'delete', {
            object: { uuid: record.uuid },
            filter: { query, limit: 1 }
        });
    }
}

async function deliver(read, scope, channel, handler, record, config, signal) {
    const previous = record[channel];
    const now = iso();
    const retry = config[channel]?.retry ?? defaults[channel].retry;
    const limit = Number.isSafeInteger(retry.attempts) && retry.attempts > 0 ? retry.attempts : defaults[channel].retry.attempts;
    const attempts = Number.isSafeInteger(previous.attempts) && previous.attempts >= 0 ? previous.attempts : 0;
    const attemptId = randomUUID();
    const available = due(channel, now);
    const retention = retentionQuery(config.retention, Date.parse(now));
    const eligible = retention ? { $and: [available, { $nor: [retention] }] } : available;
    if (attempts >= limit) {
        await update(read, record.uuid, eligible, {
            [`${channel}.status`]: 'failed', [`${channel}.on`]: now, [`${channel}.next`]: null
        }, { [`${channel}.attemptId`]: true });
        return;
    }
    const [claimed] = await update(read, record.uuid, eligible, {
        [`${channel}.status`]: 'processing',
        [`${channel}.attempts`]: attempts + 1,
        [`${channel}.on`]: now,
        [`${channel}.next`]: iso(Date.parse(now) + lease),
        [`${channel}.attemptId`]: attemptId
    });
    if (claimed?.[channel]?.attemptId !== attemptId) return;

    const owns = { [`${channel}.attemptId`]: attemptId, [`${channel}.status`]: 'processing' };
    let delivered = false;
    try {
        const attemptSignal = AbortSignal.any([signal, AbortSignal.timeout(timeout)]);
        delivered = await handler({
            scope, notification: claimed, options: config[channel], signal: attemptSignal,
            read, pages: (array, query) => pages(read, array, query),
            async saveAccepted(accepted) {
                attemptSignal.throwIfAborted();
                if (!(await update(read, record.uuid, owns, { [`${channel}.accepted`]: accepted })).length)
                    throw new Error('Notification attempt is no longer active.');
            }
        });
    } catch (error) {
        if (signal.aborted) return;
        console.error(`[@cocreate/notification] ${channel} attempt failed for ${record.uuid}:`, error.message);
    }

    const finished = Date.now();
    const delay = Number.isFinite(retry.delay) && retry.delay >= 0 ? retry.delay : defaults[channel].retry.delay;
    const factor = retry.strategy === 'exponential' ? 2 ** Math.min(attempts, 31) : 1;
    const backoff = Math.min(maxTimer, delay * factor);
    const status = delivered ? 'delivered' : attempts + 1 >= limit ? 'failed' : 'retry';
    await update(read, record.uuid, owns, {
        [`${channel}.status`]: status,
        [`${channel}.on`]: iso(finished),
        [`${channel}.next`]: status === 'retry' ? iso(finished + backoff) : null
    }, { [`${channel}.attemptId`]: true });
}

async function processScope(server, scope, config, signal) {
    const read = (array, operation, fields) => db(server, scope, array, operation, fields);
    for (const [channel, handler] of Object.entries(channels)) {
        if (!handler || config[channel]?.enabled === false) continue;
        const now = Date.now();
        const expired = retentionQuery(config.retention, now);
        const available = due(channel, iso(now));
        const query = expired ? { $and: [available, { $nor: [expired] }] } : available;
        const records = await read('notifications', 'read', { filter: { query, limit: batch, sort: order } });
        for (const record of records) {
            signal.throwIfAborted();
            await deliver(read, scope, channel, input => handler(server, input), record, config, signal);
        }
    }
    await applyRetention(read, config.retention, signal);
}

export async function initProcessor(server) {
    const base = merge(defaults, await server.config.get('notification'));
    const shutdown = new AbortController();
    let timer;
    let active;

    async function cycle() {
        let interval = base.interval;
        // One configured server and logical worker own all delivery writes for this deployment.
        if (base.processor?.serverId !== server.id ||
            (base.processor?.workerId ?? 1) !== (server.workerId ?? 1)) return;
        try {
            const config = merge(base, await server.config.query('notification'));
            interval = config.interval;
            if (config.enabled === false) return;
            for await (const scope of scopes(server)) {
                shutdown.signal.throwIfAborted();
                try {
                    await processScope(server, scope, config, shutdown.signal);
                } catch (error) {
                    if (!shutdown.signal.aborted)
                        console.error(`[@cocreate/notification] Processing failed for ${scope.organizationId}:`, error.message);
                }
            }
        } catch (error) {
            if (!shutdown.signal.aborted)
                console.error('[@cocreate/notification] Processing cycle failed:', error.message);
        } finally {
            schedule(interval);
        }
    }

    function schedule(interval) {
        if (shutdown.signal.aborted || server.state?.isShuttingDown) return;
        const delay = Number.isFinite(interval) && interval > 0 ? Math.min(maxTimer, interval) : defaults.interval;
        timer = setTimeout(() => { active = cycle(); }, delay);
        timer.unref?.();
    }

    async function stop() {
        shutdown.abort();
        clearTimeout(timer);
        await active;
        server.shutdownHandlers?.delete(stop);
    }

    (server.shutdownHandlers ??= new Set()).add(stop);
    if (base.processor?.serverId) schedule(base.interval);
    return { stop };
}
