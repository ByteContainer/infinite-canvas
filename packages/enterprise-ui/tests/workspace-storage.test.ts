import test from "node:test";
import assert from "node:assert/strict";
import {
    createScopedKeyValueCollection,
    scopeWorkspaceKey,
    unscopeWorkspaceKey,
    type KeyValueCollectionLike,
} from "../src/api/workspace-key";

function createMemoryCollection(): KeyValueCollectionLike & { map: Map<string, unknown> } {
    const map = new Map<string, unknown>();
    return {
        map,
        async getItem<T>(key: string): Promise<T | null> {
            return map.has(key) ? (structuredClone(map.get(key)) as T) : null;
        },
        async setItem<T>(key: string, value: T): Promise<T> {
            map.set(key, structuredClone(value));
            return value;
        },
        async removeItem(key: string): Promise<void> {
            map.delete(key);
        },
        async clear(): Promise<void> {
            map.clear();
        },
        async iterate<T, R>(
            iterator: (value: T, key: string, index: number) => R,
        ): Promise<R | undefined> {
            let i = 0;
            for (const [k, v] of map.entries()) {
                i += 1;
                const result = iterator(structuredClone(v) as T, k, i);
                if (result !== undefined) return result;
            }
            return undefined;
        },
    };
}

test("workspace key scoping round-trips and rejects keys from other workspaces", () => {
    const k = scopeWorkspaceKey("ws-team-brand", "canvas-01");
    assert.equal(k, "ws:ws-team-brand::canvas-01");
    assert.equal(unscopeWorkspaceKey("ws-team-brand", k), "canvas-01");
    assert.equal(unscopeWorkspaceKey("ws-personal-lin", k), null);
    assert.equal(unscopeWorkspaceKey("ws-team-brand", "legacy-unscoped-key"), null);
});

test("scoped KV collection isolates reads, writes, iteration, and clear per active workspace", async () => {
    const raw = createMemoryCollection();
    let activeWs = "ws-team-brand";
    const scoped = createScopedKeyValueCollection(raw, () => activeWs);

    // Write canvas in team workspace
    await scoped.setItem("proj-1", { id: "proj-1", title: "品牌主视觉画布" });
    await scoped.setItem("proj-2", { id: "proj-2", title: "双十一海报画布" });

    // Switch to personal workspace: team canvases must NOT leak
    activeWs = "ws-personal-lin";
    assert.equal(await scoped.getItem("proj-1"), null);

    const personalBefore: string[] = [];
    await scoped.iterate((_val, key) => {
        personalBefore.push(key);
    });
    assert.deepEqual(personalBefore, []);

    // Create a canvas in personal workspace with overlapping key id
    await scoped.setItem("proj-1", { id: "proj-1", title: "个人草图" });
    const personalItem = await scoped.getItem<{ title: string }>("proj-1");
    assert.equal(personalItem?.title, "个人草图");

    // Clear personal workspace: team workspace records must stay completely intact
    await scoped.clear();
    assert.equal(await scoped.getItem("proj-1"), null);

    activeWs = "ws-team-brand";
    const teamKeys: string[] = [];
    await scoped.iterate((_val, key) => {
        teamKeys.push(key);
    });
    assert.deepEqual(teamKeys.sort(), ["proj-1", "proj-2"]);
    const teamItem = await scoped.getItem<{ title: string }>("proj-1");
    assert.equal(teamItem?.title, "品牌主视觉画布");
});
