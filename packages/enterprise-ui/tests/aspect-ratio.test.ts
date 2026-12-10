import test from "node:test";
import assert from "node:assert/strict";
import { computePixelDimensions, resolveModelSpecKey } from "../src/shell/aspect-ratio";
import { createSeedEnterpriseState } from "../src/api/seed";

test("computePixelDimensions computes exact aspect-preserved dimensions across 2K, 4K, and 1080p", () => {
    assert.deepEqual(computePixelDimensions("1:1", "2K"), { width: 1024, height: 1024 });
    assert.deepEqual(computePixelDimensions("1:1", "4K"), { width: 2048, height: 2048 });
    assert.deepEqual(computePixelDimensions("16:9", "4K"), { width: 2560, height: 1472 });
    assert.deepEqual(computePixelDimensions("4:3", "2K"), { width: 1536, height: 1152 });
    assert.deepEqual(computePixelDimensions("16:9", "1080p"), { width: 1920, height: 1080 });
    assert.deepEqual(computePixelDimensions("9:16", "1080p"), { width: 1080, height: 1920 });
});

test("resolveModelSpecKey matches image resolution and video duration spec keys", () => {
    const seed = createSeedEnterpriseState();
    const imageModel = seed.models.find((m) => m.id === "mdl-seedream-55");
    const videoModel = seed.models.find((m) => m.id === "mdl-seedance-20");
    if (!imageModel || !videoModel) assert.fail("expected seed models");

    assert.equal(resolveModelSpecKey(imageModel, "2K"), "image:2k");
    assert.equal(resolveModelSpecKey(imageModel, "4K"), "image:4k");
    assert.equal(resolveModelSpecKey(videoModel, "1080p", 5), "video:1080p:5s");
    assert.equal(resolveModelSpecKey(videoModel, "1080p", 10), "video:1080p:10s");
});
