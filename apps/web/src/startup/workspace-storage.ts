import { canvasDocumentSchema } from "@infinite-canvas/shared/canvas/schema/canvas";
import type { StorageAdapter, StorageCollection } from "@infinite-canvas/shared/storage";
import { StorageError } from "@infinite-canvas/shared/storage-data";
import {
    applyAssetEdits,
    assetLibraryEditsSchema,
    assetLibraryKey,
} from "@infinite-canvas/shared/sync-records";
import {
    createScopedKeyValueCollection,
    scopeWorkspaceKey,
    unscopeWorkspaceKey,
    type KeyValueCollectionLike,
} from "@peboz/enterprise-ui";
import { createBrowserChats } from "@workbench/services/storage/browser-chats";
import { browserStores } from "@workbench/services/storage/browser-stores";
import { browserStorageTransaction, readIDBRequest } from "@workbench/utils/indexed-db";

const SCOPED_STATE_KEYS = new Set<string>([assetLibraryKey]);

/**
 * 基于上游已建好的 IndexedDB 对象表创建最小 KV 读写视图，
 * 避免 apps/web 直接依赖 localforage，同时与上游存储结构完全同表兼容。
 */
function createIndexedDbStoreCollection(storeName: string): KeyValueCollectionLike {
    return {
        async getItem<T>(key: string): Promise<T | null> {
            return browserStorageTransaction([storeName], "readonly", async (tx) => {
                const value = await readIDBRequest<T | undefined>(tx.objectStore(storeName).get(key));
                return value === undefined ? null : value;
            });
        },
        async setItem<T>(key: string, value: T): Promise<T> {
            await browserStorageTransaction([storeName], "readwrite", async (tx) => {
                await readIDBRequest(tx.objectStore(storeName).put(value, key));
            });
            return value;
        },
        async removeItem(key: string): Promise<void> {
            await browserStorageTransaction([storeName], "readwrite", async (tx) => {
                await readIDBRequest(tx.objectStore(storeName).delete(key));
            });
        },
        async clear(): Promise<void> {
            await browserStorageTransaction([storeName], "readwrite", async (tx) => {
                await readIDBRequest(tx.objectStore(storeName).clear());
            });
        },
        async iterate<T, R>(
            iterator: (value: T, key: string, index: number) => R,
        ): Promise<R | undefined> {
            const entries = await browserStorageTransaction([storeName], "readonly", async (tx) => {
                const store = tx.objectStore(storeName);
                const keys = await readIDBRequest<IDBValidKey[]>(store.getAllKeys());
                const values = await readIDBRequest<T[]>(store.getAll());
                return keys.map((k, idx) => [String(k), values[idx]] as [string, T]);
            });
            let index = 0;
            for (const [key, value] of entries) {
                index += 1;
                const result = iterator(value, key, index);
                if (result !== undefined) return result;
            }
            return undefined;
        },
    };
}

/**
 * 工作区隔离存储代理：
 * 将画布项目、画布偏好、创作生成记录、对话线程以及资产库按当前活动 workspaceId 进行逻辑隔离，
 * 同时保持图片/媒体原件池与全局模型调用脚本可读。
 */
export function createWorkspaceScopedStorage(
    baseStorage: StorageAdapter,
    getWorkspaceId: () => string,
): StorageAdapter {
    const scopedProjectsView = createScopedKeyValueCollection(
        createIndexedDbStoreCollection(browserStores.projects),
        getWorkspaceId,
    );
    const scopedChatsView = createScopedKeyValueCollection(
        createIndexedDbStoreCollection(browserStores.chats),
        getWorkspaceId,
    );

    const scopedState: StorageCollection = {
        async getItem<T>(key: string) {
            const targetKey = SCOPED_STATE_KEYS.has(key)
                ? scopeWorkspaceKey(getWorkspaceId(), key)
                : key;
            return baseStorage.state.getItem<T>(targetKey);
        },
        async setItem<T>(key: string, value: T) {
            const targetKey = SCOPED_STATE_KEYS.has(key)
                ? scopeWorkspaceKey(getWorkspaceId(), key)
                : key;
            return baseStorage.state.setItem<T>(targetKey, value);
        },
        async removeItem(key: string) {
            const targetKey = SCOPED_STATE_KEYS.has(key)
                ? scopeWorkspaceKey(getWorkspaceId(), key)
                : key;
            await baseStorage.state.removeItem(targetKey);
        },
        async clear() {
            await baseStorage.state.clear();
        },
        async iterate<T, R>(iterator: (value: T, key: string, index: number) => R) {
            const wsId = getWorkspaceId();
            let index = 0;
            return baseStorage.state.iterate<T, R>((value, rawKey) => {
                if (rawKey.startsWith("ws:")) {
                    const unscoped = unscopeWorkspaceKey(wsId, rawKey);
                    if (unscoped === null) return undefined as unknown as R;
                    index += 1;
                    return iterator(value, unscoped, index);
                }
                index += 1;
                return iterator(value, rawKey, index);
            });
        },
    };

    const scopedProjects: StorageAdapter["projects"] = {
        getItem: scopedProjectsView.getItem.bind(scopedProjectsView),
        iterate: scopedProjectsView.iterate.bind(scopedProjectsView),
        async setItem(key, value) {
            const parsed = canvasDocumentSchema.safeParse(value);
            if (!parsed.success || parsed.data.id !== key) {
                throw new StorageError("STORAGE_INVALID");
            }
            await scopedProjectsView.setItem(key, structuredClone(value));
            return value;
        },
        async removeItem(key) {
            await scopedProjectsView.removeItem(key);
        },
        async clear() {
            await scopedProjectsView.clear();
        },
    };

    return {
        ...baseStorage,
        state: scopedState,
        async editAssetLibrary(edits) {
            const patch = assetLibraryEditsSchema.safeParse(structuredClone(edits));
            if (!patch.success) throw new StorageError("STORAGE_INVALID");
            const raw = await scopedState.getItem<string>(assetLibraryKey);
            await scopedState.setItem(
                assetLibraryKey,
                JSON.stringify(applyAssetEdits(raw === null ? null : JSON.parse(raw), patch.data)),
            );
        },
        projects: scopedProjects,
        preferences: createScopedKeyValueCollection(baseStorage.preferences, getWorkspaceId),
        imageRecords: createScopedKeyValueCollection(baseStorage.imageRecords, getWorkspaceId),
        videoRecords: createScopedKeyValueCollection(baseStorage.videoRecords, getWorkspaceId),
        audioRecords: createScopedKeyValueCollection(baseStorage.audioRecords, getWorkspaceId),
        agentRecords: createScopedKeyValueCollection(baseStorage.agentRecords, getWorkspaceId),
        chats: createBrowserChats(
            scopedChatsView as unknown as Parameters<typeof createBrowserChats>[0],
            scopedProjectsView as unknown as Parameters<typeof createBrowserChats>[1],
        ),
    };
}
