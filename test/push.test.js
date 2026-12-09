import assert from 'node:assert/strict';
import test from 'node:test';
import { deliverPush } from '../src/server/push.js';
import { initProcessor } from '../src/server/processor.js';

const origin = 'https://fcm.googleapis.com';
const otherOrigin = 'https://web.push.apple.com';
const device = (uuid, overrides) => ({
    uuid, userId: 'user', endpoint: `${origin}/${uuid}`, vapidKeyId: 'key',
    keys: { p256dh: 'public', auth: 'secret' }, ...overrides
});

function fixture(clients, { legacy = false, organizationId = 'tenant' } = {}) {
    const records = new Map(clients.map(client => [client.uuid, client]));
    const signed = [];
    const lookups = [];
    const push = legacy ? {} : { clients: clients.map(({ uuid }) => ({ clientId: uuid, status: 'pending' })) };
    const validateWebPushPayload = payload => {
        if (Buffer.byteLength(payload) > 3993) throw new RangeError('Payload exceeds size limit');
    };
    const server = {
        db: { execute: async () => ({ filter: { count: 1 } }) },
        kms: {
            async read(selector) {
                lookups.push(selector);
                return { purpose: 'vapid', algorithm: 'ES256', version: 1,
                    key: { publicKey: selector.uuid, privateKey: selector.uuid } };
            },
            security: {
                validateWebPushPayload,
                encryptWebPush(publicKey, auth, payload) {
                    validateWebPushPayload(payload);
                    if (publicKey !== 'public' || auth !== 'secret') throw new TypeError('Invalid subscription keys');
                    return Buffer.from(payload);
                },
                createVapidToken(options) {
                    signed.push(options);
                    return `token-${signed.length}`;
                }
            }
        }
    };
    const deferred = [];
    const input = {
        scope: { organizationId, host: 'app.test' },
        notification: { uuid: 'notification', userId: 'user', body: '', push },
        signal: new AbortController().signal,
        retryAt: new Date(Date.now() + 1_000).toISOString(),
        deferRetry: time => deferred.push(time),
        async read(array, operation, { filter }) {
            assert.equal(array, 'clients');
            assert.equal(operation, 'read');
            return [records.get(filter.query.uuid)];
        },
        async *pages() { yield [...records.values()]; },
        async saveTargets() {},
        async saveAccepted(accepted, failed) { Object.assign(push, { accepted, failed }); }
    };
    return { server, input, records, signed, lookups, deferred, push };
}

test('only transient provider and transport failures are retried', async t => {
    const statuses = [201, 400, 401, 403, 413, 408, 429, 503, 'network', 'malformed', 'bad-url'];
    const clients = statuses.map(status => device(String(status),
        status === 'malformed' ? { keys: { p256dh: 'bad', auth: 'bad' } } :
            status === 'bad-url' ? { endpoint: 'not a URL' } : undefined));
    const { server, input, push } = fixture(clients);
    const fetch = t.mock.method(globalThis, 'fetch', async url => {
        const code = url.pathname.slice(1);
        if (code === 'network') throw new Error('Connection reset');
        return new Response(null, { status: Number(code) });
    });
    assert.equal(await deliverPush(server, input), 'retry');
    assert.deepEqual(push.clients.map(target => target.status), [
        'delivered', 'failed', 'failed', 'failed', 'failed', 'retry', 'retry', 'retry', 'retry', 'failed', 'failed'
    ]);
    assert.equal(fetch.mock.callCount(), 9);
    input.retryAt = null;
    assert.equal(await deliverPush(server, input), 'partial');
    assert.equal(fetch.mock.callCount(), 13);
});

test('legacy fanout persists terminal outcomes across retries', async t => {
    const { server, input, push } = fixture(['400', '201', '503'].map(id => device(id)), { legacy: true });
    const fetch = t.mock.method(globalThis, 'fetch', async url =>
        new Response(null, { status: Number(url.pathname.slice(1)) }));
    assert.equal(await deliverPush(server, input), 'retry');
    assert.deepEqual(push.failed, ['400']);
    assert.deepEqual(push.accepted, ['201']);
    input.retryAt = null;
    assert.equal(await deliverPush(server, input), 'partial');
    assert.deepEqual(fetch.mock.calls.map(call => call.arguments[0].pathname), ['/400', '/201', '/503', '/503']);
});

test('Retry-After uses delay seconds or HTTP dates and ignores malformed or stale values', async t => {
    const { server, input, push, deferred } = fixture(['seconds', 'date', 'bad', 'old', 'short'].map(id => device(id)));
    const date = new Date(Math.ceil(Date.now() / 1_000) * 1_000 + 120_000);
    const headers = { seconds: '60', date: date.toUTCString(), bad: 'invalid', old: new Date(0).toUTCString(), short: '0' };
    t.mock.method(globalThis, 'fetch', async url => new Response(null, {
        status: url.pathname === '/seconds' ? 429 : 503,
        headers: { 'Retry-After': headers[url.pathname.slice(1)] }
    }));
    const before = Date.now();
    assert.equal(await deliverPush(server, input), 'retry');
    const [seconds, httpDate, ...ignored] = push.clients.map(target => target.next);
    assert.ok(Date.parse(seconds) >= before + 60_000 && Date.parse(seconds) <= Date.now() + 60_000);
    assert.equal(httpDate, date.toISOString());
    assert.deepEqual(ignored, [input.retryAt, input.retryAt, input.retryAt]);
    assert.deepEqual(deferred, [Date.parse(seconds), date.getTime()]);
});

for (const [status, legacy] of [[404, true], [410, false]]) {
    test(`delayed ${status} leaves a concurrent subscription replacement intact`, async t => {
        const original = device('one');
        const { server, input, records, push } = fixture([original], { legacy });
        let enter;
        let respond;
        const entered = new Promise(resolve => { enter = resolve; });
        const response = new Promise(resolve => { respond = resolve; });
        t.mock.method(globalThis, 'fetch', () => {
            enter();
            return response;
        });
        const delivery = deliverPush(server, input);
        await entered;
        // Re-registration can retain the endpoint and signing key.
        const replacement = device('one', { keys: { p256dh: 'new-public', auth: 'new-secret' } });
        records.set('one', replacement);
        respond(new Response(null, { status }));
        assert.equal(await delivery, 'failed');
        assert.equal(records.get('one'), replacement);
        if (legacy) assert.deepEqual(push.failed, ['one']);
        else assert.equal(push.clients[0].status, 'failed');
    });
}

test('both delivery paths reject oversized Unicode payloads without sending', async t => {
    const fetch = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 201 }));
    for (const legacy of [true, false]) {
        const { server, input } = fixture([device('one')], { legacy });
        input.notification.body = 'é'.repeat(1997);
        assert.equal(await deliverPush(server, input), 'failed');
    }
    assert.equal(fetch.mock.callCount(), 0);
});

test('VAPID reuse is scoped to a batch, audience, key version and subject', async t => {
    const clients = [
        device('one'), device('two'), device('different-audience', { endpoint: `${otherOrigin}/three` }),
        device('different-key', { vapidKeyId: 'rotated' }), device('different-subject', { pushHost: 'other.test' }),
        device('near-expiry')
    ];
    const { server, input, signed, lookups } = fixture(clients);
    const now = Date.now();
    const clock = t.mock.method(Date, 'now', () => now);
    const headers = [];
    t.mock.method(globalThis, 'fetch', async (url, options) => {
        headers.push(options.headers.Authorization);
        if (url.pathname === '/different-subject') clock.mock.mockImplementation(() => now + 280_000);
        return new Response(null, { status: 201 });
    });
    assert.equal(await deliverPush(server, input), 'delivered');
    assert.deepEqual(headers, ['token-1', 'token-1', 'token-2', 'token-3', 'token-4', 'token-5']);
    assert.equal(signed[4].expiration - signed[0].expiration, 280);
    const other = fixture([device('one')], { organizationId: 'other-tenant' });
    assert.equal(await deliverPush(server, other.input), 'delivered');
    assert.equal(headers.at(-1), 'token-6');
    assert.deepEqual(lookups.map(key => key.organizationId), [...clients.map(() => 'tenant'), 'other-tenant']);
});

test('processor persists the provider deadline in the next delivery time', { timeout: 2_000 }, async t => {
    const { server, input, records } = fixture([device('one')]);
    const record = input.notification;
    record.push.status = 'pending';
    const providerTime = new Date(Math.ceil(Date.now() / 1_000) * 1_000 + 120_000);
    t.mock.method(globalThis, 'fetch', async () => new Response(null, {
        status: 503, headers: { 'Retry-After': providerTime.toUTCString() }
    }));
    let tick;
    t.mock.method(globalThis, 'setTimeout', callback => {
        tick = callback;
        return {};
    });
    let finish;
    const written = new Promise(resolve => { finish = resolve; });
    Object.assign(server, {
        id: 'processor', organizationId: input.scope.organizationId, host: input.scope.host,
        config: {
            get: async () => ({ processor: { serverId: 'processor' }, retention: { seen: -1, unseen: -1 } }),
            query: async () => ({})
        },
        db: {
            async execute({ array, execute, object }) {
                if (array === 'clients') return { object: [...records.values()] };
                if (array !== 'notifications') return { object: [] };
                if (execute === 'db.object.read') return { object: [structuredClone(record)], filter: { count: 1 } };
                for (const [path, value] of Object.entries(object.$update.$set)) {
                    const [, field] = path.split('.');
                    record.push[field] = value;
                }
                if (record.push.status === 'retry') finish();
                return { object: [structuredClone(record)] };
            }
        }
    });
    const processor = await initProcessor(server);
    tick();
    await written;
    await processor.stop();
    assert.equal(record.push.next, providerTime.toISOString());
    assert.equal(record.push.clients[0].next, providerTime.toISOString());
});
