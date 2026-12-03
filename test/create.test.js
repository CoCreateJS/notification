import assert from 'node:assert/strict';
import test from 'node:test';
import { init, matchesWatch } from '../src/server/index.js';

const activity = {
    organizationId: 'tenant', host: 'tenant.test',
    execute: 'db.object.create', storage: 'production', database: 'accounting',
    array: 'invoices', object: { uuid: 'invoice', body: 'Do not copy the submitted object' },
    userId: 'actor', clientId: 'actor-device'
};
const watch = [{ array: ['invoices'], execute: ['db.object.create'] }];

test('watch evaluation requires all constraints of at least one nonempty rule', () => {
    assert.equal(matchesWatch([{ array: ['other'] }, { uuid: ['other', 'invoice'] }], activity), true);
    assert.equal(matchesWatch([{ storage: ['production'], database: ['accounting'], array: ['invoices'], execute: ['db.object.create'] }], activity), true);
    assert.equal(matchesWatch([{ array: ['invoices'], execute: ['db.object.update'] }], activity), false);
    assert.equal(matchesWatch([{ array: ['invoices'], uuid: [] }], activity), false);
    assert.equal(matchesWatch([{ array: ['invoices'], unknown: ['value'] }], activity), false);
    assert.equal(matchesWatch([{ database: ['accounting'] }], { array: 'invoices' }), false);
    for (const empty of [undefined, [], [{}]]) assert.equal(matchesWatch(empty, activity), false);
});

test('creation qualifies clients, groups users and persists resolved records in recipient scope', async t => {
    const subscription = { endpoint: 'https://push.test/device', vapidKeyId: 'vapid', keys: { p256dh: 'key', auth: 'auth' } };
    const device = (uuid, userId, notification = { watch }) => ({ uuid, userId, notification, ...subscription });
    const clients = [
        device('actor-device', 'actor'),
        device('alice-1', 'alice', { watch, push: { foreground: false }, presentation: { actions: [] } }),
        device('alice-2', 'alice'),
        device('denied', 'denied'),
        device('filtered', 'filtered'),
        device('guest', undefined),
        device('miss', undefined, { watch: [{ array: ['invoices'], execute: ['db.object.update'] }] }),
        device('opt-out', 'alice', { watch: [] }),
        device('inherited', undefined, {})
    ];
    const requests = [];
    let written;
    let allowBroadcast = false;
    const server = {
        uuid: 'platform', host: 'platform.test',
        on() {},
        config: { get: async () => ({}) },
        authorize: { async request(input, userId) {
            assert.equal(input.organizationId, activity.organizationId);
            if (input.execute === 'notification.broadcast') {
                assert.equal(userId, 'actor');
                if (!allowBroadcast) throw Object.assign(new Error('Broadcast denied'), { code: 'AUTHORIZATION_DENIED' });
                return input;
            }
            assert.equal(input.database, 'accounting');
            if (userId === 'denied') throw Object.assign(new Error('Denied'), { code: 'AUTHORIZATION_DENIED' });
            if (userId === 'filtered') input.filter.query = { visible: false };
            return input;
        } },
        db: { async execute(input) {
            requests.push(input);
            const { array, filter, execute } = input;
            if (array === 'organizations') {
                assert.equal(input.organizationId, 'platform');
                return { object: [{ notification: { notifyActor: true, presentation: { actions: [{ action: 'open' }] } } }] };
            }
            if (array === 'clients') {
                assert.equal(input.organizationId, activity.organizationId);
                if (allowBroadcast) {
                    assert.deepEqual(filter.query, {});
                    return { object: clients };
                }
                assert.deepEqual(filter.query['notification.watch'].$elemMatch.$or, [
                    { execute: { $in: ['db.object.create'] } }, { storage: { $in: ['production'] } },
                    { database: { $in: ['accounting'] } }, { array: { $in: ['invoices'] } }, { uuid: { $in: ['invoice'] } }
                ]);
                return { object: clients.filter(client => client.notification.watch?.length) };
            }
            if (array === 'users') {
                const uuid = filter.query.uuid;
                return { object: [{ uuid, notification: uuid === 'alice'
                    ? { push: { delivery: 'all', foreground: true }, email: { enabled: true } }
                    : { notifyActor: false } }] };
            }
            if (array === 'invoices') {
                return { object: filter.query.$and[1].visible === false ? [] : [{ uuid: 'invoice', title: 'Authorized title' }] };
            }
            assert.equal(array, 'notifications');
            assert.equal(execute, 'db.object.create');
            assert.equal(input.database, undefined);
            written = input.object;
            return { object: written.map((record, index) => ({ uuid: `note-${index}`, ...record })) };
        } }
    };
    const notification = await init(server);
    t.after(notification.stop);
    const created = await notification.create(activity);
    assert.deepEqual(created.map(record => record.uuid), ['note-0', 'note-1']);
    assert.equal(requests.filter(request => request.array === 'users' && request.filter.query.uuid === 'alice').length, 1);
    assert.equal(written.length, 2);
    const [alice, guest] = written;
    assert.equal(alice.userId, 'alice');
    assert.deepEqual(alice.object, { uuid: 'invoice' });
    assert.equal(alice.execute, activity.execute);
    assert.equal(alice.title, 'Authorized title');
    assert.deepEqual(alice.seen, { on: null });
    assert.ok(Number.isFinite(Date.parse(alice.created.on)));
    assert.equal(alice.foreground, true);
    assert.equal(alice.email.status, 'pending');
    assert.equal(alice.push.delivery, 'all');
    assert.deepEqual(alice.push.clients.map(target => target.clientId), ['alice-1', 'alice-2']);
    assert.deepEqual(alice.push.clients[0].options, { foreground: false, actions: [] });
    assert.equal(guest.clientId, 'guest');
    assert.equal(guest.userId, undefined);
    assert.equal(guest.push.clients[0].clientId, 'guest');
    await assert.rejects(notification.create(activity, { broadcastOrganizationId: 'other' }), /outside the authorized organization/);
    const broadcast = { broadcastOrganizationId: activity.organizationId };
    await assert.rejects(notification.create(activity, broadcast), /Broadcast denied/);
    allowBroadcast = true;
    const broadcastRecords = await notification.create(activity, broadcast);
    assert.deepEqual(broadcastRecords.map(record => record.userId ?? record.clientId), ['alice', 'guest', 'miss', 'inherited']);
});

test('push processing honors persisted targets and current client ownership', async () => {
    const { deliverPush } = await import('../src/server/push.js');
    const makeInput = delivery => {
        const reads = [];
        const targets = [
            { clientId: 'accepted', status: 'delivered' },
            { clientId: 'reassigned', status: 'pending' }
        ];
        return {
            reads, targets, signal: new AbortController().signal,
            notification: { userId: 'original-user', push: { delivery, clients: targets } },
            async read(array, execute, { filter }) {
                reads.push({ array, execute, clientId: filter.query.uuid });
                return [{ uuid: 'reassigned', userId: 'new-user', endpoint: 'https://push.test/device' }];
            },
            async saveTargets(persisted) {
                assert.deepEqual(persisted, targets);
            }
        };
    };
    const any = makeInput('any');
    assert.equal(await deliverPush({}, any), 'delivered');
    assert.equal(any.targets[1].status, 'skipped');
    assert.deepEqual(any.reads, []);

    const all = makeInput('all');
    assert.equal(await deliverPush({}, all), 'partial');
    assert.equal(all.targets[1].status, 'failed');
    assert.deepEqual(all.reads, [{ array: 'clients', execute: 'read', clientId: 'reassigned' }]);
});
