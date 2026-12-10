/**
 * 工作区本地存储键隔离纯函数。
 * 供浏览器 StorageAdapter 代理与单元测试共享，确保不同工作区的画布、创作会话与资产库互不串联。
 */

const WORKSPACE_PREFIX = "ws:";
const WORKSPACE_SEP = "::";

export function normalizeWorkspaceScope(workspaceId: string | null | undefined): string {
    const trimmed = (workspaceId ?? "").trim();
    return trimmed || "default";
}

export function scopeWorkspaceKey(workspaceId: string | null | undefined, key: string): string {
    const scope = normalizeWorkspaceScope(workspaceId);
    return `${WORKSPACE_PREFIX}${scope}${WORKSPACE_SEP}${key}`;
}

export function unscopeWorkspaceKey(
    workspaceId: string | null | undefined,
    rawKey: string,
): string | null {
    const prefix = `${WORKSPACE_PREFIX}${normalizeWorkspaceScope(workspaceId)}${WORKSPACE_SEP}`;
    if (!rawKey.startsWith(prefix)) return null;
    return rawKey.slice(prefix.length);
}

export interface KeyValueCollectionLike {
    getItem<T>(key: string): Promise<T | null>;
    setItem<T>(key: string, value: T): Promise<T>;
    removeItem(key: string): Promise<void>;
    clear(): Promise<void>;
    iterate<T, R>(iterator: (value: T, key: string, index: number) => R): Promise<R | undefined>;
}

/**
 * 将任意 KV 集合按当前活动工作区进行读写与遍历隔离。
 * clear() 仅清除当前工作区名下的记录，绝不影响其他工作区数据。
 */
export function createScopedKeyValueCollection(
    raw: KeyValueCollectionLike,
    getWorkspaceId: () => string,
): KeyValueCollectionLike {
    return {
        async getItem<T>(key: string): Promise<T | null> {
            return raw.getItem<T>(scopeWorkspaceKey(getWorkspaceId(), key));
        },
        async setItem<T>(key: string, value: T): Promise<T> {
            return raw.setItem<T>(scopeWorkspaceKey(getWorkspaceId(), key), value);
        },
        async removeItem(key: string): Promise<void> {
            await raw.removeItem(scopeWorkspaceKey(getWorkspaceId(), key));
        },
        async clear(): Promise<void> {
            const wsId = getWorkspaceId();
            const keysToDelete: string[] = [];
            await raw.iterate<unknown, void>((_value, rawKey) => {
                if (unscopeWorkspaceKey(wsId, rawKey) !== null) {
                    keysToDelete.push(rawKey);
                }
            });
            for (const rawKey of keysToDelete) {
                await raw.removeItem(rawKey);
            }
        },
        async iterate<T, R>(
            iterator: (value: T, key: string, index: number) => R,
        ): Promise<R | undefined> {
            const wsId = getWorkspaceId();
            let scopedIndex = 0;
            return raw.iterate<T, R>((value, rawKey) => {
                const unscoped = unscopeWorkspaceKey(wsId, rawKey);
                if (unscoped === null) return undefined as unknown as R;
                scopedIndex += 1;
                return iterator(value, unscoped, scopedIndex);
            });
        },
    };
}
