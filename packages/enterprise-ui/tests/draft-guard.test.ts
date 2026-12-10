import test from "node:test";
import assert from "node:assert/strict";
import {
    createStrictModeDraftGuard,
    resolveDefaultCreateMode,
} from "../src/api/draft-guard";

test("resolveDefaultCreateMode defaults to image when no enterprise text model is configured", () => {
    assert.equal(resolveDefaultCreateMode(false), "image");
    assert.equal(resolveDefaultCreateMode(true), "agent");
});

test("StrictModeDraftGuard replays once within window and expires after normal navigation", () => {
    const guard = createStrictModeDraftGuard<{ type: string; count: number }>(1200);

    // Record at t=1000
    guard.record({ type: "image", count: 1 }, 1000);
    assert.equal(guard.hasRecentDraft(1050), true);

    // StrictMode immediate synthetic unmount at t=1020 replays exactly once
    const replayed = guard.consumeForStrictReplay(1020);
    assert.deepEqual(replayed, { type: "image", count: 1 });

    // Second unmount does not replay again
    assert.equal(guard.consumeForStrictReplay(1030), null);

    // Expired draft after user stays on page > windowMs does NOT replay
    guard.record({ type: "video", count: 2 }, 5000);
    assert.equal(guard.hasRecentDraft(7000), false);
    assert.equal(guard.consumeForStrictReplay(7000), null);
});
