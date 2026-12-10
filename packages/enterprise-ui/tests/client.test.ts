import test from "node:test";
import assert from "node:assert/strict";
import { createLocalEnterpriseClient } from "../src/api/local-client";
import { createSeedEnterpriseState } from "../src/api/seed";

test("channel catalog fetch stays strictly read-only until models are explicitly imported", async () => {
    const client = createLocalEnterpriseClient({
        storageKey: null,
        initialState: createSeedEnterpriseState(),
    });

    const beforeModels = await client.listAvailableModels();
    const catalog = await client.fetchChannelCatalog("ch-volcengine");
    const afterFetchModels = await client.listAvailableModels();

    assert.equal(afterFetchModels.length, beforeModels.length);
    const unimported = catalog.find((item) => item.rawModelId === "doubao-seedream-5-5-fast");
    if (!unimported) assert.fail("expected unimported model in catalog");
    assert.equal(unimported.alreadyImported, false);

    await client.importChannelModels("ch-volcengine", [
        {
            rawModelId: unimported.rawModelId,
            displayName: unimported.suggestedDisplayName,
            modality: unimported.modality,
        },
    ]);

    const afterImportModels = await client.listAvailableModels();
    assert.equal(afterImportModels.length, beforeModels.length + 1);
    const catalogAfter = await client.fetchChannelCatalog("ch-volcengine");
    assert.equal(
        catalogAfter.find((item) => item.rawModelId === "doubao-seedream-5-5-fast")?.alreadyImported,
        true,
    );
});

test("quote -> createTask -> settle / fail / reconcile preserves wallet invariants", async () => {
    const client = createLocalEnterpriseClient({
        storageKey: null,
        initialState: createSeedEnterpriseState(),
    });

    const wsId = "ws-team-brand";
    const walletBefore = await client.getCurrentWallet(wsId);

    // 1. Quote is read-only and never locks funds
    const quote = await client.quoteTask({
        workspaceId: wsId,
        modelId: "mdl-seedream-55",
        specKey: "image:4k",
        quantity: 2,
        aspectRatio: "4:3",
        width: 2048,
        height: 1536,
    });
    assert.equal(quote.estimatedM, 10_000);
    assert.equal(quote.reservedM, 12_000);
    assert.equal((await client.getCurrentWallet(wsId)).availableM, walletBefore.availableM);

    // 2. Confirming task atomically moves reservedM from availableM to reservedM
    const task = await client.createTask({
        workspaceId: wsId,
        modelId: "mdl-seedream-55",
        specKey: "image:4k",
        quantity: 2,
        aspectRatio: "4:3",
        width: 2048,
        height: 1536,
        prompt: "极简建筑光影产品图",
    });
    const walletAfterReserve = await client.getCurrentWallet(wsId);
    assert.equal(walletAfterReserve.availableM, walletBefore.availableM - 12_000);
    assert.equal(walletAfterReserve.reservedM, walletBefore.reservedM + 12_000);

    // 3. Settling charges actual (10,000) and releases difference (2,000)
    const settled = await client.simulateTaskOutcome(task.id, {
        status: "succeeded",
        actualChargedM: 10_000,
    });
    assert.equal(settled.status, "succeeded");
    assert.equal(settled.chargedM, 10_000);
    assert.equal(settled.releasedM, 2_000);

    const walletAfterSettle = await client.getCurrentWallet(wsId);
    assert.equal(walletAfterSettle.availableM, walletBefore.availableM - 10_000);
    assert.equal(walletAfterSettle.reservedM, walletBefore.reservedM);

    // 4. Reconciling an existing needs_reconcile task releases full reserve on refund
    const reconciled = await client.reconcileTask("tsk-20261209-02", {
        resolution: "refund",
        note: "核对供应商未计费，全额释放",
    });
    assert.equal(reconciled.status, "failed");
    assert.equal(reconciled.chargedM, 0);
    assert.equal(reconciled.releasedM, 52_500);

    const walletAfterReconcile = await client.getCurrentWallet(wsId);
    assert.equal(walletAfterReconcile.reservedM, 0);
    assert.equal(walletAfterReconcile.availableM, walletAfterSettle.availableM + 52_500);
});

test("registration stays pending until admin activates user", async () => {
    const client = createLocalEnterpriseClient({
        storageKey: null,
        initialState: createSeedEnterpriseState(),
    });

    const reg = await client.register({
        email: "new.designer@peboz.studio",
        displayName: "周叙",
        password: "StrongPassword123!",
    });
    assert.equal(reg.user.status, "pending");

    await client.logout();
    await assert.rejects(
        () => client.login({ email: "new.designer@peboz.studio", password: "StrongPassword123!" }),
        /等待管理员审批/,
    );

    await client.login({ email: "admin@peboz.studio", password: "any" });
    await client.updateUserStatus(reg.user.id, "active");
    await client.logout();

    const session = await client.login({
        email: "new.designer@peboz.studio",
        password: "StrongPassword123!",
    });
    assert.equal(session.user.status, "active");
});

test("workspace invitation preview, accept, idempotency, and revoke work end-to-end", async () => {
    const client = createLocalEnterpriseClient({
        storageKey: null,
        initialState: createSeedEnterpriseState(),
    });

    // Admin creates invitation for team workspace
    const inv = await client.createInvitation("ws-team-brand", {
        role: "member",
        maxUses: 2,
        expiresInHours: 24,
    });
    const token = inv.inviteUrl.split("/invite/").pop() ?? "";
    assert.ok(token.startsWith("pbz-"));

    // Activate pending user Chen Mo, then switch to Chen Mo
    const chenMo = (await client.listUsers()).find((u) => u.email === "chen.mo@peboz.studio");
    assert.ok(chenMo, "expected seeded pending user chen.mo@peboz.studio");
    await client.updateUserStatus(chenMo.id, "active");
    await client.logout();

    // Preview works even while signed out
    const previewSignedOut = await client.getInvitationByToken(token);
    assert.equal(previewSignedOut.workspaceId, "ws-team-brand");
    assert.equal(previewSignedOut.status, "valid");
    assert.equal(previewSignedOut.alreadyMember, false);

    // Chen Mo signs in and accepts invitation
    await client.login({ email: "chen.mo@peboz.studio", password: "peboz-demo-2026" });
    const accepted = await client.acceptInvitation(token);
    assert.equal(accepted.alreadyMember, false);
    assert.equal(accepted.workspace.id, "ws-team-brand");

    // Accepting again is idempotent and does not increment usedCount
    const second = await client.acceptInvitation(token);
    assert.equal(second.alreadyMember, true);
    const previewAfter = await client.getInvitationByToken(token);
    assert.equal(previewAfter.usedCount, 1);
    assert.equal(previewAfter.alreadyMember, true);

    // Admin revokes invitation; new invitee cannot accept
    await client.logout();
    await client.login({ email: "admin@peboz.studio", password: "peboz-demo-2026" });
    await client.revokeInvitation("ws-team-brand", inv.id);
    const revokedPreview = await client.getInvitationByToken(token);
    assert.equal(revokedPreview.status, "revoked");
});

