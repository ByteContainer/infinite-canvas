import type {
    AuditLogEntry,
    CatalogModelPreview,
    EnterpriseModel,
    EnterpriseTask,
    EnterpriseUser,
    ModelChannel,
    WalletLedgerEntry,
    WalletSnapshot,
    WorkspaceInvitation,
    WorkspaceMember,
    WorkspaceSummary,
} from "./types";

export interface LocalEnterpriseState {
    initialized: boolean;
    activeUserId: string | null;
    users: EnterpriseUser[];
    workspaces: WorkspaceSummary[];
    members: WorkspaceMember[];
    invitations: WorkspaceInvitation[];
    channels: ModelChannel[];
    catalogByChannel: Record<string, CatalogModelPreview[]>;
    models: EnterpriseModel[];
    wallets: Record<string, WalletSnapshot>;
    ledger: WalletLedgerEntry[];
    tasks: EnterpriseTask[];
    auditLogs: AuditLogEntry[];
}

export function createSeedEnterpriseState(nowIso = "2026-12-09T09:00:00.000Z"): LocalEnterpriseState {
    const adminUser: EnterpriseUser = {
        id: "usr-admin-01",
        email: "admin@peboz.studio",
        displayName: "林致远",
        platformRole: "platform_admin",
        status: "active",
        createdAt: "2026-11-01T08:00:00.000Z",
        updatedAt: nowIso,
    };

    const designerUser: EnterpriseUser = {
        id: "usr-member-02",
        email: "shen.yi@peboz.studio",
        displayName: "沈亦然",
        platformRole: "user",
        status: "active",
        createdAt: "2026-11-05T10:30:00.000Z",
        updatedAt: nowIso,
    };

    const pendingUser: EnterpriseUser = {
        id: "usr-pending-03",
        email: "chen.mo@peboz.studio",
        displayName: "陈默",
        platformRole: "user",
        status: "pending",
        createdAt: "2026-12-08T15:20:00.000Z",
        updatedAt: "2026-12-08T15:20:00.000Z",
    };

    const personalWs: WorkspaceSummary = {
        id: "ws-personal-01",
        name: "林致远 · 个人工作区",
        kind: "personal",
        ownerUserId: adminUser.id,
        role: "owner",
        monthlyCapM: 5_000_000, // ¥500.00
        monthlySpentM: 420_000, // ¥42.00
        memberCount: 1,
        createdAt: "2026-11-01T08:00:00.000Z",
    };

    const teamWs: WorkspaceSummary = {
        id: "ws-team-brand",
        name: "品牌视觉中心",
        kind: "team",
        ownerUserId: adminUser.id,
        role: "owner",
        monthlyCapM: 50_000_000, // ¥5000.00
        monthlySpentM: 6_850_000, // ¥685.00
        memberCount: 2,
        createdAt: "2026-11-02T09:00:00.000Z",
    };

    const channels: ModelChannel[] = [
        {
            id: "ch-volcengine",
            name: "火山引擎方舟 · 企业主渠道",
            providerType: "volcengine_ark",
            baseUrl: "https://ark.cn-beijing.volces.com/api/v3",
            apiKeyMasked: "ark-****-9f2a",
            enabled: true,
            importedModelCount: 2,
            createdAt: "2026-11-02T10:00:00.000Z",
            updatedAt: nowIso,
        },
        {
            id: "ch-minimax",
            name: "MiniMax 视觉渠道",
            providerType: "minimax",
            baseUrl: "https://api.minimax.chat/v1",
            apiKeyMasked: "mmx-****-4c8d",
            enabled: true,
            importedModelCount: 1,
            createdAt: "2026-11-10T11:00:00.000Z",
            updatedAt: nowIso,
        },
    ];

    const models: EnterpriseModel[] = [
        {
            id: "mdl-seedream-55",
            channelId: "ch-volcengine",
            channelName: "火山引擎方舟 · 企业主渠道",
            rawModelId: "doubao-seedream-5-5",
            displayName: "Seedream 5.5",
            modality: "image",
            source: "provider",
            enabled: true,
            monthlyCapM: 20_000_000,
            capabilities: {
                aspectRatios: ["1:1", "4:3", "3:4", "16:9", "9:16", "3:2", "2:3"],
                resolutions: ["2K", "4K"],
                maxBatch: 4,
            },
            prices: [
                {
                    id: "prc-sr55-2k",
                    modelId: "mdl-seedream-55",
                    specKey: "image:2k",
                    label: "2K 高清成图",
                    unitPriceM: 2_500, // ¥0.25 / 张
                    reserveMult: 1.2,
                    updatedAt: nowIso,
                },
                {
                    id: "prc-sr55-4k",
                    modelId: "mdl-seedream-55",
                    specKey: "image:4k",
                    label: "4K 商业精修",
                    unitPriceM: 5_000, // ¥0.50 / 张
                    reserveMult: 1.2,
                    updatedAt: nowIso,
                },
            ],
            createdAt: "2026-11-02T10:15:00.000Z",
        },
        {
            id: "mdl-seedance-20",
            channelId: "ch-volcengine",
            channelName: "火山引擎方舟 · 企业主渠道",
            rawModelId: "doubao-seedance-2-0-pro",
            displayName: "Seedance 2.0 Pro",
            modality: "video",
            source: "provider",
            enabled: true,
            monthlyCapM: 30_000_000,
            capabilities: {
                aspectRatios: ["16:9", "9:16", "1:1"],
                resolutions: ["1080p"],
                durationsSec: [5, 10],
                maxBatch: 1,
            },
            prices: [
                {
                    id: "prc-sd20-5s",
                    modelId: "mdl-seedance-20",
                    specKey: "video:1080p:5s",
                    label: "1080p · 5 秒视频",
                    unitPriceM: 35_000, // ¥3.50
                    reserveMult: 1.5,
                    updatedAt: nowIso,
                },
                {
                    id: "prc-sd20-10s",
                    modelId: "mdl-seedance-20",
                    specKey: "video:1080p:10s",
                    label: "1080p · 10 秒视频",
                    unitPriceM: 68_000, // ¥6.80
                    reserveMult: 1.5,
                    updatedAt: nowIso,
                },
            ],
            createdAt: "2026-11-03T10:00:00.000Z",
        },
        {
            id: "mdl-hailuo-23",
            channelId: "ch-minimax",
            channelName: "MiniMax 视觉渠道",
            rawModelId: "MiniMax-Hailuo-2.3",
            displayName: "海螺 Hailuo 2.3",
            modality: "video",
            source: "provider",
            enabled: true,
            monthlyCapM: null,
            capabilities: {
                aspectRatios: ["16:9", "9:16"],
                resolutions: ["1080p"],
                durationsSec: [6],
                maxBatch: 1,
            },
            prices: [
                {
                    id: "prc-hl23-6s",
                    modelId: "mdl-hailuo-23",
                    specKey: "video:1080p:6s",
                    label: "1080p · 6 秒视频",
                    unitPriceM: 42_000, // ¥4.20
                    reserveMult: 1.4,
                    updatedAt: nowIso,
                },
            ],
            createdAt: "2026-11-10T11:30:00.000Z",
        },
    ];

    const catalogByChannel: Record<string, CatalogModelPreview[]> = {
        "ch-volcengine": [
            {
                rawModelId: "doubao-seedream-5-5",
                suggestedDisplayName: "Seedream 5.5",
                modality: "image",
                alreadyImported: true,
                capabilities: { resolutions: ["2K", "4K"] },
            },
            {
                rawModelId: "doubao-seedance-2-0-pro",
                suggestedDisplayName: "Seedance 2.0 Pro",
                modality: "video",
                alreadyImported: true,
                capabilities: { durationsSec: [5, 10] },
            },
            {
                rawModelId: "doubao-seedream-5-5-fast",
                suggestedDisplayName: "Seedream 5.5 Fast",
                modality: "image",
                alreadyImported: false,
                capabilities: { resolutions: ["2K"] },
            },
            {
                rawModelId: "doubao-1-6-vision-pro",
                suggestedDisplayName: "Doubao 1.6 Vision Pro",
                modality: "text",
                alreadyImported: false,
                capabilities: {},
            },
        ],
        "ch-minimax": [
            {
                rawModelId: "MiniMax-Hailuo-2.3",
                suggestedDisplayName: "海螺 Hailuo 2.3",
                modality: "video",
                alreadyImported: true,
                capabilities: { durationsSec: [6] },
            },
            {
                rawModelId: "image-01-live",
                suggestedDisplayName: "MiniMax Image-01 Live",
                modality: "image",
                alreadyImported: false,
                capabilities: { resolutions: ["2K"] },
            },
        ],
    };

    const wallets: Record<string, WalletSnapshot> = {
        [personalWs.id]: {
            workspaceId: personalWs.id,
            availableM: 1_865_000, // ¥186.50
            reservedM: 0,
            monthlyCapM: personalWs.monthlyCapM,
            monthlySpentM: personalWs.monthlySpentM,
            memberMonthlyCapM: null,
            memberMonthlySpentM: 420_000,
            updatedAt: nowIso,
        },
        [teamWs.id]: {
            workspaceId: teamWs.id,
            availableM: 12_480_000, // ¥1248.00
            reservedM: 52_500, // ¥5.25（在途核对预留）
            monthlyCapM: teamWs.monthlyCapM,
            monthlySpentM: teamWs.monthlySpentM,
            memberMonthlyCapM: 15_000_000,
            memberMonthlySpentM: 2_310_000,
            updatedAt: nowIso,
        },
    };

    const tasks: EnterpriseTask[] = [
        {
            id: "tsk-20261209-01",
            workspaceId: teamWs.id,
            projectId: null,
            userId: adminUser.id,
            userName: adminUser.displayName,
            modelId: "mdl-seedream-55",
            modelDisplayName: "Seedream 5.5",
            rawModelId: "doubao-seedream-5-5",
            channelName: "火山引擎方舟 · 企业主渠道",
            specKey: "image:4k",
            status: "succeeded",
            prompt: "极简建筑摄影，哑光石灰岩陈列台上的哑黑耳机，柔和北向自然窗光，商业画册质感",
            aspectRatio: "4:3",
            width: 2048,
            height: 1536,
            quantity: 2,
            providerJobId: "ark-job-90411",
            resultAssets: [],
            estimatedM: 10_000,
            reservedM: 12_000,
            chargedM: 10_000,
            releasedM: 2_000,
            errorMessage: null,
            attempts: 1,
            createdAt: "2026-12-09T08:12:00.000Z",
            finishedAt: "2026-12-09T08:12:28.000Z",
        },
        {
            id: "tsk-20261209-02",
            workspaceId: teamWs.id,
            projectId: null,
            userId: designerUser.id,
            userName: designerUser.displayName,
            modelId: "mdl-seedance-20",
            modelDisplayName: "Seedance 2.0 Pro",
            rawModelId: "doubao-seedance-2-0-pro",
            channelName: "火山引擎方舟 · 企业主渠道",
            specKey: "video:1080p:5s",
            status: "needs_reconcile",
            prompt: "镜头缓慢推近玻璃香水瓶，冷调晨光折射水波纹，电影级景深",
            aspectRatio: "16:9",
            width: 1920,
            height: 1080,
            quantity: 1,
            providerJobId: "ark-vid-77204",
            resultAssets: [],
            estimatedM: 35_000,
            reservedM: 52_500,
            chargedM: null, // 供应商未返回回执，展示「未知」
            releasedM: 0,
            errorMessage: "上游回执超时，已保留预留金额等待核对",
            attempts: 2,
            createdAt: "2026-12-09T08:40:00.000Z",
            finishedAt: null,
        },
        {
            id: "tsk-20261209-03",
            workspaceId: teamWs.id,
            projectId: null,
            userId: designerUser.id,
            userName: designerUser.displayName,
            modelId: "mdl-seedream-55",
            modelDisplayName: "Seedream 5.5",
            rawModelId: "doubao-seedream-5-5",
            channelName: "火山引擎方舟 · 企业主渠道",
            specKey: "image:2k",
            status: "failed",
            prompt: "高饱和霓虹街头海报测试",
            aspectRatio: "3:4",
            width: 1440,
            height: 1920,
            quantity: 1,
            providerJobId: null,
            resultAssets: [],
            estimatedM: 2_500,
            reservedM: 3_000,
            chargedM: 0, // 失败全额释放，展示 ¥0
            releasedM: 3_000,
            errorMessage: "上游安全审核未通过，预留金额已全额释放",
            attempts: 1,
            createdAt: "2026-12-09T07:55:00.000Z",
            finishedAt: "2026-12-09T07:55:06.000Z",
        },
    ];

    const ledger: WalletLedgerEntry[] = [
        {
            id: "ldg-01",
            workspaceId: teamWs.id,
            userId: adminUser.id,
            userName: adminUser.displayName,
            taskId: null,
            entryType: "topup",
            deltaAvailM: 12_542_500,
            deltaResvM: 0,
            balanceAfterM: 12_542_500,
            note: "对公转账核销入账（12 月视觉生产预算）",
            idempotencyKey: "topup-20261201-01",
            createdAt: "2026-12-01T09:00:00.000Z",
        },
        {
            id: "ldg-02",
            workspaceId: teamWs.id,
            userId: adminUser.id,
            userName: adminUser.displayName,
            taskId: "tsk-20261209-01",
            entryType: "settle",
            deltaAvailM: -10_000,
            deltaResvM: 0,
            balanceAfterM: 12_532_500,
            note: "Seedream 5.5 · image:4k × 2 实际结算（已释放差额 ¥0.20）",
            idempotencyKey: "settle-tsk-20261209-01",
            createdAt: "2026-12-09T08:12:28.000Z",
        },
        {
            id: "ldg-03",
            workspaceId: teamWs.id,
            userId: designerUser.id,
            userName: designerUser.displayName,
            taskId: "tsk-20261209-02",
            entryType: "reserve",
            deltaAvailM: -52_500,
            deltaResvM: 52_500,
            balanceAfterM: 12_480_000,
            note: "Seedance 2.0 Pro · video:1080p:5s 任务预留",
            idempotencyKey: "reserve-tsk-20261209-02",
            createdAt: "2026-12-09T08:40:00.000Z",
        },
    ];

    const auditLogs: AuditLogEntry[] = [
        {
            id: "aud-01",
            actorUserId: adminUser.id,
            actorName: adminUser.displayName,
            workspaceId: teamWs.id,
            action: "wallet.topup",
            targetType: "wallet",
            targetId: teamWs.id,
            metadata: { amountM: 12_542_500, note: "对公转账核销入账" },
            createdAt: "2026-12-01T09:00:00.000Z",
        },
        {
            id: "aud-02",
            actorUserId: adminUser.id,
            actorName: adminUser.displayName,
            workspaceId: null,
            action: "model.import",
            targetType: "channel",
            targetId: "ch-volcengine",
            metadata: { imported: ["doubao-seedream-5-5", "doubao-seedance-2-0-pro"] },
            createdAt: "2026-11-03T10:00:00.000Z",
        },
    ];

    return {
        initialized: true,
        activeUserId: adminUser.id,
        users: [adminUser, designerUser, pendingUser],
        workspaces: [teamWs, personalWs],
        members: [
            {
                workspaceId: teamWs.id,
                userId: adminUser.id,
                email: adminUser.email,
                displayName: adminUser.displayName,
                role: "owner",
                monthlyCapM: 15_000_000,
                monthlySpentM: 2_310_000,
                joinedAt: "2026-11-02T09:00:00.000Z",
            },
            {
                workspaceId: teamWs.id,
                userId: designerUser.id,
                email: designerUser.email,
                displayName: designerUser.displayName,
                role: "member",
                monthlyCapM: 10_000_000,
                monthlySpentM: 4_540_000,
                joinedAt: "2026-11-05T10:35:00.000Z",
            },
            {
                workspaceId: personalWs.id,
                userId: adminUser.id,
                email: adminUser.email,
                displayName: adminUser.displayName,
                role: "owner",
                monthlyCapM: null,
                monthlySpentM: 420_000,
                joinedAt: "2026-11-01T08:00:00.000Z",
            },
        ],
        invitations: [
            {
                id: "inv-01",
                workspaceId: teamWs.id,
                inviteUrl: "https://studio.peboz.local/invite/pbz-team-88a1",
                role: "member",
                createdBy: adminUser.id,
                expiresAt: "2026-12-31T23:59:59.000Z",
                usedCount: 1,
                maxUses: 20,
                revokedAt: null,
            },
        ],
        channels,
        catalogByChannel,
        models,
        wallets,
        ledger,
        tasks,
        auditLogs,
    };
}
