const properties = [
    'title', 'body', 'icon', 'image', 'badge', 'tag', 'data', 'actions',
    'timestamp', 'renotify', 'requireInteraction', 'silent', 'vibrate', 'dir', 'lang'
];

export function presentation(...sources) {
    const result = {};
    for (const source of sources) {
        for (const field of properties)
            if (source?.[field] !== undefined) result[field] = source[field];
    }
    return result;
}

export function resourceUrl(path, origin, sameOrigin = false) {
    try {
        const url = new URL(path, origin);
        if (['https:', 'http:'].includes(url.protocol) && (!sameOrigin || url.origin === new URL(origin).origin))
            return url.href;
    } catch {}
}

export function notificationOptions(content, origin) {
    const { title, ...options } = presentation(content);
    for (const field of ['badge', 'icon', 'image']) {
        if (options[field]) options[field] = resourceUrl(options[field], origin);
    }
    if (Array.isArray(options.actions)) {
        options.actions = options.actions.map(action => ({
            ...action, ...(action.icon && { icon: resourceUrl(action.icon, origin) })
        }));
    }
    if (options.renotify && !options.tag) delete options.renotify;
    if (options.silent) delete options.vibrate;
    return { title: title || 'New notification', options };
}
