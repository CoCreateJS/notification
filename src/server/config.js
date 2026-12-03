export function merge(base, override = {}) {
    const merged = { ...base };
    for (const [key, value] of Object.entries(override ?? {})) {
        const previous = base && Object.hasOwn(base, key) ? base[key] : undefined;
        const resolved = value && typeof value === 'object' && !Array.isArray(value)
            ? merge(previous, value)
            : value;
        Object.defineProperty(merged, key, { value: resolved, enumerable: true, writable: true, configurable: true });
    }
    return merged;
}
