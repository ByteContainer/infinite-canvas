/**
 * 创作模式默认选择与开发态 StrictMode 草稿防丢纯逻辑。
 */

export type DefaultCreateMode = "agent" | "image";

export function resolveDefaultCreateMode(hasEnterpriseTextModel: boolean): DefaultCreateMode {
    return hasEnterpriseTextModel ? "agent" : "image";
}

export interface StrictModeDraftGuard<T> {
    record(draft: T, now?: number): void;
    hasRecentDraft(now?: number): boolean;
    consumeForStrictReplay(now?: number): T | null;
    clear(): void;
}

/**
 * 上游 CreatePage 在 useEffect 中一次性消费 takeCreateDraft() 并在 StrictMode 首次模拟卸载时中止读取。
 * 该守卫在短时间窗内保留一份草稿副本，仅允许 StrictMode 的瞬时卸载触发一次补投，
 * 既不移除 StrictMode，也不会在用户正常离开页面后误重放旧草稿。
 */
export function createStrictModeDraftGuard<T>(windowMs = 1500): StrictModeDraftGuard<T> {
    let entry: { draft: T; recordedAt: number } | null = null;

    return {
        record(draft: T, now = Date.now()) {
            entry = { draft, recordedAt: now };
        },
        hasRecentDraft(now = Date.now()) {
            if (!entry) return false;
            if (now - entry.recordedAt > windowMs) {
                entry = null;
                return false;
            }
            return true;
        },
        consumeForStrictReplay(now = Date.now()) {
            if (!entry) return null;
            const current = entry;
            entry = null;
            if (now - current.recordedAt > windowMs) return null;
            return current.draft;
        },
        clear() {
            entry = null;
        },
    };
}
