const batch = 50;
const order = [{ key: 'uuid', direction: 'asc' }];

export async function db(server, scope, array, operation, fields) {
    const response = await server.db.execute({ ...scope, array, execute: `db.object.${operation}`, ...fields });
    const errors = [].concat(response?.error ?? []);
    if (!response || response.success === false || errors.length)
        throw new Error(`[@cocreate/notification] ${array} ${operation}: ${errors.join('; ') || 'No response'}`);
    return response.object ?? [];
}

export async function* pages(read, array, query) {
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
