import { EnterpriseApiError } from "./http-client";
import { calculateQuoteMath, formatHao } from "./money";
import { createSeedEnterpriseState, type LocalEnterpriseState } from "./seed";
import type {
    AuditLogEntry,
    AuthSession,
    CatalogModelPreview,
    EnterpriseApiClient,
    EnterpriseModel,
    EnterpriseTask,
    EnterpriseUser,
    ModelChannel,
    ReconcileTaskInput,
    WalletSnapshot,
    WorkspaceInvitation,
    WorkspaceMember,
    WorkspaceSummary,
} from "./types";

const DEFAULT_STORAGE_KEY = "peboz-studio:enterprise-local-v1";

export interface LocalEnterpriseClient extends EnterpriseApiClient {
    /** 测试与本地联调辅助：模拟 Worker 完成/失败/回执超时 */
    simulateTaskOutcome(
        taskId: string,
        outcome:
            | { status: "succeeded"; actualChargedM: number }
            | { status: "failed"; errorMessage: string }
            | { status: "needs_reconcile"; errorMessage: string },
    ): Promise<EnterpriseTask>;
    resetState(): void;
}

export interface LocalClientOptions {
    storageKey?: string | null;
    initialState?: LocalEnterpriseState;
}

function makeId(prefix: string): string {
    return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function maskKey(apiKey: string): string {
    const trimmed = apiKey.trim();
    if (trimmed.length <= 8) return "****";
    return `${trimmed.slice(0, 4)}-****-${trimmed.slice(-4)}`;
}

function loadPersistedState(storageKey: string | null): LocalEnterpriseState {
    if (!storageKey || typeof window === "undefined" || !window.localStorage) {
        return createSeedEnterpriseState();
    }
    try {
        const raw = window.localStorage.getItem(storageKey);
        if (!raw) return createSeedEnterpriseState();
        return JSON.parse(raw) as LocalEnterpriseState;
    } catch {
        return createSeedEnterpriseState();
    }
}

export function createLocalEnterpriseClient(options: LocalClientOptions = {}): LocalEnterpriseClient {
    const storageKey = options.storageKey === undefined ? DEFAULT_STORAGE_KEY : options.storageKey;
    let state: LocalEnterpriseState = options.initialState
        ? structuredClone(options.initialState)
        : loadPersistedState(storageKey);

    const persist = () => {
        if (!storageKey || typeof window === "undefined" || !window.localStorage) return;
        try {
            window.localStorage.setItem(storageKey, JSON.stringify(state));
        } catch {
            // 浏览器存储受限时静默保留内存态
        }
    };

    const requireUser = (): EnterpriseUser => {
        const user = state.users.find((u) => u.id === state.activeUserId);
        if (!user) throw new EnterpriseApiError("请先登录 PEBOZ Studio", 401, "UNAUTHORIZED");
        return user;
    };

    const appendAudit = (
        action: string,
        targetType: string,
        targetId: string | null,
        metadata: Record<string, unknown>,
        workspaceId: string | null = null,
    ) => {
        const actor = state.users.find((u) => u.id === state.activeUserId) ?? null;
        const entry: AuditLogEntry = {
            id: makeId("aud"),
            actorUserId: actor?.id ?? null,
            actorName: actor?.displayName ?? null,
            workspaceId,
            action,
            targetType,
            targetId,
            metadata,
            createdAt: new Date().toISOString(),
        };
        state.auditLogs.unshift(entry);
    };

    return {
        mode: "local",

        resetState() {
            state = options.initialState ? structuredClone(options.initialState) : createSeedEnterpriseState();
            persist();
        },

        async getSession(): Promise<AuthSession | null> {
            const user = state.users.find((u) => u.id === state.activeUserId);
            if (!user) return null;
            return {
                user: { ...user },
                needsInitialSetup: !state.initialized,
                expiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
            };
        },

        async getSetupStatus() {
            return { initialized: state.initialized };
        },

        async setupInitialAdmin(input) {
            if (state.initialized) {
                throw new EnterpriseApiError("平台已完成初始化，请直接登录", 409, "ALREADY_INITIALIZED");
            }
            if (!input.setupCode.trim()) {
                throw new EnterpriseApiError("请输入首次部署初始化口令", 400, "INVALID_SETUP_CODE");
            }
            const now = new Date().toISOString();
            const admin: EnterpriseUser = {
                id: makeId("usr"),
                email: input.email.trim().toLowerCase(),
                displayName: input.displayName.trim() || "平台管理员",
                platformRole: "platform_admin",
                status: "active",
                createdAt: now,
                updatedAt: now,
            };
            const ws: WorkspaceSummary = {
                id: makeId("ws"),
                name: `${admin.displayName} · 个人工作区`,
                kind: "personal",
                ownerUserId: admin.id,
                role: "owner",
                monthlyCapM: null,
                monthlySpentM: 0,
                memberCount: 1,
                createdAt: now,
            };
            state.initialized = true;
            state.users.push(admin);
            state.workspaces.unshift(ws);
            state.members.push({
                workspaceId: ws.id,
                userId: admin.id,
                email: admin.email,
                displayName: admin.displayName,
                role: "owner",
                monthlyCapM: null,
                monthlySpentM: 0,
                joinedAt: now,
            });
            state.wallets[ws.id] = {
                workspaceId: ws.id,
                availableM: 0,
                reservedM: 0,
                monthlyCapM: null,
                monthlySpentM: 0,
                memberMonthlyCapM: null,
                memberMonthlySpentM: 0,
                updatedAt: now,
            };
            state.activeUserId = admin.id;
            appendAudit("auth.setup", "user", admin.id, { email: admin.email });
            persist();
            return {
                user: { ...admin },
                needsInitialSetup: false,
                expiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
            };
        },

        async login(input) {
            const email = input.email.trim().toLowerCase();
            const user = state.users.find((u) => u.email.toLowerCase() === email);
            if (!user) throw new EnterpriseApiError("账号或密码不正确", 401, "INVALID_CREDENTIALS");
            if (user.status === "pending") {
                throw new EnterpriseApiError("账号正在等待管理员审批，通过后即可登录", 403, "ACCOUNT_PENDING");
            }
            if (user.status === "disabled") {
                throw new EnterpriseApiError("该账号已被停用，请联系管理员", 403, "ACCOUNT_DISABLED");
            }
            state.activeUserId = user.id;
            persist();
            return {
                user: { ...user },
                needsInitialSetup: false,
                expiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
            };
        },

        async register(input) {
            const email = input.email.trim().toLowerCase();
            if (state.users.some((u) => u.email.toLowerCase() === email)) {
                throw new EnterpriseApiError("该邮箱已注册", 409, "EMAIL_EXISTS");
            }
            const now = new Date().toISOString();
            const user: EnterpriseUser = {
                id: makeId("usr"),
                email,
                displayName: input.displayName.trim() || email.split("@")[0],
                platformRole: "user",
                status: "pending",
                createdAt: now,
                updatedAt: now,
            };
            state.users.push(user);
            appendAudit("auth.register", "user", user.id, { email: user.email });
            persist();
            return { user: { ...user }, message: "注册申请已提交，请等待管理员审批" };
        },

        async logout() {
            state.activeUserId = null;
            persist();
        },

        async listWorkspaces() {
            const user = requireUser();
            return state.workspaces
                .map((ws) => {
                    const membership = state.members.find(
                        (m) => m.workspaceId === ws.id && m.userId === user.id,
                    );
                    if (!membership) return null;
                    return {
                        ...ws,
                        role: membership.role,
                        memberCount: state.members.filter((m) => m.workspaceId === ws.id).length,
                    };
                })
                .filter((ws): ws is WorkspaceSummary => ws !== null);
        },

        async createWorkspace(input) {
            const user = requireUser();
            const now = new Date().toISOString();
            const ws: WorkspaceSummary = {
                id: makeId("ws"),
                name: input.name.trim(),
                kind: input.kind,
                ownerUserId: user.id,
                role: "owner",
                monthlyCapM: input.monthlyCapM ?? null,
                monthlySpentM: 0,
                memberCount: 1,
                createdAt: now,
            };
            state.workspaces.unshift(ws);
            state.members.push({
                workspaceId: ws.id,
                userId: user.id,
                email: user.email,
                displayName: user.displayName,
                role: "owner",
                monthlyCapM: null,
                monthlySpentM: 0,
                joinedAt: now,
            });
            state.wallets[ws.id] = {
                workspaceId: ws.id,
                availableM: 0,
                reservedM: 0,
                monthlyCapM: ws.monthlyCapM,
                monthlySpentM: 0,
                memberMonthlyCapM: null,
                memberMonthlySpentM: 0,
                updatedAt: now,
            };
            appendAudit("workspace.create", "workspace", ws.id, { name: ws.name, kind: ws.kind }, ws.id);
            persist();
            return { ...ws };
        },

        async listMembers(workspaceId) {
            requireUser();
            return state.members.filter((m) => m.workspaceId === workspaceId).map((m) => ({ ...m }));
        },

        async updateMember(workspaceId, userId, patch) {
            requireUser();
            const member = state.members.find((m) => m.workspaceId === workspaceId && m.userId === userId);
            if (!member) throw new EnterpriseApiError("成员不存在", 404, "NOT_FOUND");
            if (patch.role !== undefined) member.role = patch.role;
            if (patch.monthlyCapM !== undefined) member.monthlyCapM = patch.monthlyCapM;
            const wallet = state.wallets[workspaceId];
            if (wallet && userId === state.activeUserId && patch.monthlyCapM !== undefined) {
                wallet.memberMonthlyCapM = patch.monthlyCapM;
            }
            appendAudit("workspace.member_update", "workspace_member", userId, patch, workspaceId);
            persist();
            return { ...member };
        },

        async listInvitations(workspaceId) {
            requireUser();
            return state.invitations.filter((inv) => inv.workspaceId === workspaceId).map((inv) => ({ ...inv }));
        },

        async createInvitation(workspaceId, input) {
            const user = requireUser();
            const token = Math.random().toString(36).slice(2, 10);
            const invitation: WorkspaceInvitation = {
                id: makeId("inv"),
                workspaceId,
                inviteUrl: `${typeof window !== "undefined" ? window.location.origin : "https://studio.peboz.local"}/invite/pbz-${token}`,
                role: input.role,
                createdBy: user.id,
                expiresAt: new Date(Date.now() + (input.expiresInHours ?? 168) * 3_600_000).toISOString(),
                usedCount: 0,
                maxUses: input.maxUses ?? 20,
                revokedAt: null,
            };
            state.invitations.unshift(invitation);
            appendAudit("workspace.invite_create", "invitation", invitation.id, { role: invitation.role }, workspaceId);
            persist();
            return { ...invitation };
        },

        async revokeInvitation(workspaceId, invitationId) {
            requireUser();
            const inv = state.invitations.find((i) => i.workspaceId === workspaceId && i.id === invitationId);
            if (!inv) throw new EnterpriseApiError("邀请链接不存在", 404, "NOT_FOUND");
            inv.revokedAt = new Date().toISOString();
            appendAudit("workspace.invite_revoke", "invitation", inv.id, {}, workspaceId);
            persist();
        },

        async getInvitationByToken(token) {
            const cleanToken = token.trim();
            const inv = state.invitations.find((item) => {
                const seg = item.inviteUrl.split("/invite/").pop()?.split("?")[0]?.trim();
                return seg === cleanToken;
            });
            if (!inv) {
                throw new EnterpriseApiError("邀请链接不存在或已失效", 404, "INVITE_NOT_FOUND");
            }
            const ws = state.workspaces.find((w) => w.id === inv.workspaceId);
            if (!ws) {
                throw new EnterpriseApiError("目标工作区不存在", 404, "WORKSPACE_NOT_FOUND");
            }
            const inviter = state.users.find((u) => u.id === inv.createdBy);
            const now = Date.now();
            let status: "valid" | "expired" | "revoked" | "exhausted" = "valid";
            if (inv.revokedAt) status = "revoked";
            else if (Number.isFinite(Date.parse(inv.expiresAt)) && Date.parse(inv.expiresAt) < now) {
                status = "expired";
            } else if (inv.usedCount >= inv.maxUses) {
                status = "exhausted";
            }
            const activeUserId = state.activeUserId;
            const alreadyMember = Boolean(
                activeUserId &&
                    state.members.some(
                        (m) => m.workspaceId === ws.id && m.userId === activeUserId,
                    ),
            );
            return {
                token: cleanToken,
                workspaceId: ws.id,
                workspaceName: ws.name,
                workspaceKind: ws.kind,
                role: inv.role,
                inviterName: inviter?.displayName ?? "团队管理员",
                expiresAt: inv.expiresAt,
                usedCount: inv.usedCount,
                maxUses: inv.maxUses,
                status,
                alreadyMember,
            };
        },

        async acceptInvitation(token) {
            const user = requireUser();
            const cleanToken = token.trim();
            const inv = state.invitations.find((item) => {
                const seg = item.inviteUrl.split("/invite/").pop()?.split("?")[0]?.trim();
                return seg === cleanToken;
            });
            if (!inv) {
                throw new EnterpriseApiError("邀请链接不存在或已失效", 404, "INVITE_NOT_FOUND");
            }
            const ws = state.workspaces.find((w) => w.id === inv.workspaceId);
            if (!ws) {
                throw new EnterpriseApiError("目标工作区不存在", 404, "WORKSPACE_NOT_FOUND");
            }

            const existing = state.members.find(
                (m) => m.workspaceId === ws.id && m.userId === user.id,
            );
            if (existing) {
                return {
                    workspace: { ...ws, role: existing.role },
                    alreadyMember: true,
                };
            }

            if (inv.revokedAt) {
                throw new EnterpriseApiError("该邀请链接已被管理员撤销", 410, "INVITE_REVOKED");
            }
            if (Number.isFinite(Date.parse(inv.expiresAt)) && Date.parse(inv.expiresAt) < Date.now()) {
                throw new EnterpriseApiError("该邀请链接已过期，请联系管理员重新生成", 410, "INVITE_EXPIRED");
            }
            if (inv.usedCount >= inv.maxUses) {
                throw new EnterpriseApiError("该邀请链接已达使用次数上限", 409, "INVITE_EXHAUSTED");
            }

            state.members.push({
                workspaceId: ws.id,
                userId: user.id,
                email: user.email,
                displayName: user.displayName,
                role: inv.role,
                monthlyCapM: null,
                monthlySpentM: 0,
                joinedAt: new Date().toISOString(),
            });
            inv.usedCount += 1;
            ws.memberCount = state.members.filter((m) => m.workspaceId === ws.id).length;
            appendAudit(
                "workspace.invite_accept",
                "invitation",
                inv.id,
                { role: inv.role, userEmail: user.email },
                ws.id,
            );
            persist();
            return {
                workspace: { ...ws, role: inv.role },
                alreadyMember: false,
            };
        },

        async updateWorkspaceLimits(workspaceId, input) {
            requireUser();
            const ws = state.workspaces.find((w) => w.id === workspaceId);
            if (!ws) throw new EnterpriseApiError("工作区不存在", 404, "NOT_FOUND");
            ws.monthlyCapM = input.monthlyCapM;
            if (state.wallets[workspaceId]) {
                state.wallets[workspaceId].monthlyCapM = input.monthlyCapM;
            }
            appendAudit("workspace.limits_update", "workspace", workspaceId, input, workspaceId);
            persist();
            return { ...ws };
        },

        async listAvailableModels() {
            requireUser();
            return state.models.filter((m) => m.enabled).map((m) => structuredClone(m));
        },

        async listChannels() {
            requireUser();
            return state.channels.map((ch) => ({
                ...ch,
                importedModelCount: state.models.filter((m) => m.channelId === ch.id).length,
            }));
        },

        async createChannel(input) {
            requireUser();
            const now = new Date().toISOString();
            const ch: ModelChannel = {
                id: makeId("ch"),
                name: input.name.trim(),
                providerType: input.providerType,
                baseUrl: input.baseUrl.trim(),
                apiKeyMasked: maskKey(input.apiKey),
                enabled: true,
                importedModelCount: 0,
                createdAt: now,
                updatedAt: now,
            };
            state.channels.unshift(ch);
            state.catalogByChannel[ch.id] = [
                {
                    rawModelId: `${input.providerType}-image-pro`,
                    suggestedDisplayName: `${ch.name} 图像旗舰`,
                    modality: "image",
                    alreadyImported: false,
                    capabilities: { resolutions: ["2K", "4K"] },
                },
                {
                    rawModelId: `${input.providerType}-video-1080p`,
                    suggestedDisplayName: `${ch.name} 视频 1080p`,
                    modality: "video",
                    alreadyImported: false,
                    capabilities: { durationsSec: [5] },
                },
            ];
            appendAudit("channel.create", "channel", ch.id, { name: ch.name, providerType: ch.providerType });
            persist();
            return { ...ch };
        },

        async toggleChannel(channelId, enabled) {
            requireUser();
            const ch = state.channels.find((c) => c.id === channelId);
            if (!ch) throw new EnterpriseApiError("渠道不存在", 404, "NOT_FOUND");
            ch.enabled = enabled;
            ch.updatedAt = new Date().toISOString();
            persist();
            return { ...ch };
        },

        async fetchChannelCatalog(channelId): Promise<CatalogModelPreview[]> {
            requireUser();
            const ch = state.channels.find((c) => c.id === channelId);
            if (!ch) throw new EnterpriseApiError("渠道不存在", 404, "NOT_FOUND");
            const importedIds = new Set(
                state.models.filter((m) => m.channelId === channelId).map((m) => m.rawModelId),
            );
            // 严格只读：仅返回上游目录预览，绝不向 state.models 写入任何数据
            return (state.catalogByChannel[channelId] ?? []).map((item) => ({
                ...item,
                alreadyImported: importedIds.has(item.rawModelId),
            }));
        },

        async importChannelModels(channelId, items) {
            requireUser();
            const ch = state.channels.find((c) => c.id === channelId);
            if (!ch) throw new EnterpriseApiError("渠道不存在", 404, "NOT_FOUND");
            const now = new Date().toISOString();
            const imported: EnterpriseModel[] = [];

            for (const item of items) {
                const exists = state.models.find(
                    (m) => m.channelId === channelId && m.rawModelId === item.rawModelId,
                );
                if (exists) {
                    imported.push(structuredClone(exists));
                    continue;
                }
                const modelId = makeId("mdl");
                const defaultSpec =
                    item.modality === "video"
                        ? { specKey: "video:1080p:5s", label: "1080p · 5 秒视频", unitPriceM: 30_000, reserveMult: 1.5 }
                        : { specKey: "image:2k", label: "2K 高清成图", unitPriceM: 2_000, reserveMult: 1.2 };
                const model: EnterpriseModel = {
                    id: modelId,
                    channelId: ch.id,
                    channelName: ch.name,
                    rawModelId: item.rawModelId,
                    displayName: item.displayName.trim() || item.rawModelId,
                    modality: item.modality,
                    source: "provider",
                    enabled: true,
                    monthlyCapM: null,
                    capabilities:
                        item.modality === "video"
                            ? { aspectRatios: ["16:9", "9:16"], resolutions: ["1080p"], durationsSec: [5] }
                            : { aspectRatios: ["1:1", "4:3", "3:4", "16:9", "9:16"], resolutions: ["2K", "4K"], maxBatch: 4 },
                    prices: [
                        {
                            id: makeId("prc"),
                            modelId,
                            ...defaultSpec,
                            updatedAt: now,
                        },
                    ],
                    createdAt: now,
                };
                state.models.push(model);
                imported.push(structuredClone(model));
            }
            ch.importedModelCount = state.models.filter((m) => m.channelId === channelId).length;
            appendAudit("model.import", "channel", channelId, { rawModelIds: items.map((i) => i.rawModelId) });
            persist();
            return imported;
        },

        async updateModelPrices(modelId, prices) {
            requireUser();
            const model = state.models.find((m) => m.id === modelId);
            if (!model) throw new EnterpriseApiError("模型不存在", 404, "NOT_FOUND");
            const now = new Date().toISOString();
            model.prices = prices.map((p) => ({
                id: makeId("prc"),
                modelId,
                specKey: p.specKey.trim(),
                label: p.label.trim() || p.specKey,
                unitPriceM: Math.max(0, Math.round(p.unitPriceM)),
                reserveMult: Math.max(1, p.reserveMult),
                updatedAt: now,
            }));
            appendAudit("model.prices_update", "model", modelId, { count: model.prices.length });
            persist();
            return structuredClone(model);
        },

        async getCurrentWallet(workspaceId) {
            const user = requireUser();
            const wallet = state.wallets[workspaceId];
            if (!wallet) throw new EnterpriseApiError("钱包不存在", 404, "NOT_FOUND");
            const member = state.members.find((m) => m.workspaceId === workspaceId && m.userId === user.id);
            return {
                ...wallet,
                memberMonthlyCapM: member ? member.monthlyCapM : wallet.memberMonthlyCapM,
                memberMonthlySpentM: member ? member.monthlySpentM : wallet.memberMonthlySpentM,
            };
        },

        async listWalletLedger(workspaceId) {
            requireUser();
            return state.ledger.filter((e) => e.workspaceId === workspaceId).map((e) => ({ ...e }));
        },

        async topupWallet(workspaceId, input) {
            const user = requireUser();
            const wallet = state.wallets[workspaceId];
            if (!wallet) throw new EnterpriseApiError("钱包不存在", 404, "NOT_FOUND");
            if (input.amountM <= 0) {
                throw new EnterpriseApiError("入账金额必须大于 0", 400, "INVALID_AMOUNT");
            }
            if (state.ledger.some((e) => e.idempotencyKey === input.idempotencyKey)) {
                return { ...wallet };
            }
            const amount = Math.round(input.amountM);
            wallet.availableM += amount;
            wallet.updatedAt = new Date().toISOString();
            state.ledger.unshift({
                id: makeId("ldg"),
                workspaceId,
                userId: user.id,
                userName: user.displayName,
                taskId: null,
                entryType: "topup",
                deltaAvailM: amount,
                deltaResvM: 0,
                balanceAfterM: wallet.availableM,
                note: input.note.trim() || "管理员入账",
                idempotencyKey: input.idempotencyKey,
                createdAt: wallet.updatedAt,
            });
            appendAudit("wallet.topup", "wallet", workspaceId, { amountM: amount, note: input.note }, workspaceId);
            persist();
            return { ...wallet };
        },

        async quoteTask(input) {
            const user = requireUser();
            const model = state.models.find((m) => m.id === input.modelId);
            if (!model) throw new EnterpriseApiError("所选模型不可用", 404, "MODEL_NOT_FOUND");
            const price = model.prices.find((p) => p.specKey === input.specKey);
            if (!price) throw new EnterpriseApiError(`模型缺少规格定价：${input.specKey}`, 400, "PRICE_NOT_FOUND");
            const wallet = state.wallets[input.workspaceId];
            if (!wallet) throw new EnterpriseApiError("工作区钱包不存在", 404, "WALLET_NOT_FOUND");
            const member = state.members.find((m) => m.workspaceId === input.workspaceId && m.userId === user.id);

            const calc = calculateQuoteMath({
                unitPriceM: price.unitPriceM,
                reserveMult: price.reserveMult,
                quantity: input.quantity,
                availableM: wallet.availableM,
                workspaceMonthlyCapM: wallet.monthlyCapM,
                workspaceMonthlySpentM: wallet.monthlySpentM,
                memberMonthlyCapM: member?.monthlyCapM ?? null,
                memberMonthlySpentM: member?.monthlySpentM ?? 0,
            });

            return {
                modelId: model.id,
                displayName: model.displayName,
                rawModelId: model.rawModelId,
                channelName: model.channelName,
                specKey: price.specKey,
                aspectRatio: input.aspectRatio,
                width: input.width,
                height: input.height,
                quantity: Math.max(1, Math.floor(input.quantity)),
                unitPriceM: price.unitPriceM,
                reserveMult: price.reserveMult,
                estimatedM: calc.estimatedM,
                reservedM: calc.reservedM,
                availableM: wallet.availableM,
                sufficient: calc.sufficient,
                limitWarning: calc.limitWarning,
            };
        },

        async createTask(input) {
            const user = requireUser();
            const quote = await this.quoteTask(input);
            if (!quote.sufficient) {
                throw new EnterpriseApiError(quote.limitWarning || "余额不足", 402, "INSUFFICIENT_FUNDS");
            }
            const wallet = state.wallets[input.workspaceId];
            const now = new Date().toISOString();
            const taskId = makeId("tsk");

            wallet.availableM -= quote.reservedM;
            wallet.reservedM += quote.reservedM;
            wallet.updatedAt = now;

            const task: EnterpriseTask = {
                id: taskId,
                workspaceId: input.workspaceId,
                projectId: input.projectId ?? null,
                userId: user.id,
                userName: user.displayName,
                modelId: quote.modelId,
                modelDisplayName: quote.displayName,
                rawModelId: quote.rawModelId,
                channelName: quote.channelName,
                specKey: quote.specKey,
                status: "queued",
                prompt: input.prompt,
                aspectRatio: quote.aspectRatio,
                width: quote.width,
                height: quote.height,
                quantity: quote.quantity,
                providerJobId: null,
                resultAssets: [],
                estimatedM: quote.estimatedM,
                reservedM: quote.reservedM,
                chargedM: null,
                releasedM: 0,
                errorMessage: null,
                attempts: 0,
                createdAt: now,
                finishedAt: null,
            };

            state.tasks.unshift(task);
            state.ledger.unshift({
                id: makeId("ldg"),
                workspaceId: input.workspaceId,
                userId: user.id,
                userName: user.displayName,
                taskId,
                entryType: "reserve",
                deltaAvailM: -quote.reservedM,
                deltaResvM: quote.reservedM,
                balanceAfterM: wallet.availableM,
                note: `${quote.displayName} · ${quote.specKey} 任务预留`,
                idempotencyKey: input.idempotencyKey ?? `reserve-${taskId}`,
                createdAt: now,
            });
            persist();
            return structuredClone(task);
        },

        async simulateTaskOutcome(taskId, outcome) {
            const task = state.tasks.find((t) => t.id === taskId);
            if (!task) throw new EnterpriseApiError("任务不存在", 404, "NOT_FOUND");
            const wallet = state.wallets[task.workspaceId];
            const ws = state.workspaces.find((w) => w.id === task.workspaceId);
            const member = state.members.find((m) => m.workspaceId === task.workspaceId && m.userId === task.userId);
            const now = new Date().toISOString();
            task.attempts += 1;

            if (outcome.status === "succeeded") {
                const actual = Math.min(task.reservedM, Math.max(0, Math.round(outcome.actualChargedM)));
                const release = task.reservedM - actual;
                wallet.reservedM = Math.max(0, wallet.reservedM - task.reservedM);
                wallet.availableM += release;
                wallet.monthlySpentM += actual;
                wallet.updatedAt = now;
                if (ws) ws.monthlySpentM += actual;
                if (member) member.monthlySpentM += actual;

                task.status = "succeeded";
                task.chargedM = actual;
                task.releasedM = release;
                task.errorMessage = null;
                task.finishedAt = now;
                state.ledger.unshift({
                    id: makeId("ldg"),
                    workspaceId: task.workspaceId,
                    userId: task.userId,
                    userName: task.userName,
                    taskId: task.id,
                    entryType: "settle",
                    deltaAvailM: release,
                    deltaResvM: -task.reservedM,
                    balanceAfterM: wallet.availableM,
                    note: `${task.modelDisplayName} 实际结算 ${formatHao(actual)}，释放差额 ${formatHao(release)}`,
                    idempotencyKey: `settle-${task.id}`,
                    createdAt: now,
                });
            } else if (outcome.status === "failed") {
                wallet.reservedM = Math.max(0, wallet.reservedM - task.reservedM);
                wallet.availableM += task.reservedM;
                wallet.updatedAt = now;

                task.status = "failed";
                task.chargedM = 0;
                task.releasedM = task.reservedM;
                task.errorMessage = outcome.errorMessage;
                task.finishedAt = now;
                state.ledger.unshift({
                    id: makeId("ldg"),
                    workspaceId: task.workspaceId,
                    userId: task.userId,
                    userName: task.userName,
                    taskId: task.id,
                    entryType: "release",
                    deltaAvailM: task.reservedM,
                    deltaResvM: -task.reservedM,
                    balanceAfterM: wallet.availableM,
                    note: `${task.modelDisplayName} 任务失败，全额释放预留 ${formatHao(task.reservedM)}`,
                    idempotencyKey: `release-${task.id}`,
                    createdAt: now,
                });
            } else {
                task.status = "needs_reconcile";
                task.chargedM = null;
                task.errorMessage = outcome.errorMessage;
            }

            persist();
            return structuredClone(task);
        },

        async listTasks(workspaceId) {
            requireUser();
            return state.tasks.filter((t) => t.workspaceId === workspaceId).map((t) => structuredClone(t));
        },

        async getTask(taskId) {
            requireUser();
            const task = state.tasks.find((t) => t.id === taskId);
            return task ? structuredClone(task) : null;
        },

        async reconcileTask(taskId: string, input: ReconcileTaskInput) {
            const actor = requireUser();
            const task = state.tasks.find((t) => t.id === taskId);
            if (!task) throw new EnterpriseApiError("任务不存在", 404, "NOT_FOUND");
            if (task.status !== "needs_reconcile") {
                throw new EnterpriseApiError("仅待核对状态的任务可执行核对", 409, "INVALID_TASK_STATE");
            }
            const next =
                input.resolution === "refund"
                    ? await this.simulateTaskOutcome(taskId, {
                          status: "failed",
                          errorMessage: input.note?.trim() || "人工核对确认未扣费，已全额释放预留",
                      })
                    : await this.simulateTaskOutcome(taskId, {
                          status: "succeeded",
                          actualChargedM: input.actualChargedM ?? task.estimatedM,
                      });
            appendAudit(
                "task.reconcile",
                "task",
                taskId,
                { resolution: input.resolution, actualChargedM: next.chargedM, actor: actor.email },
                task.workspaceId,
            );
            persist();
            return next;
        },

        async listUsers() {
            requireUser();
            return state.users.map((u) => ({ ...u }));
        },

        async updateUserStatus(userId, status) {
            requireUser();
            const target = state.users.find((u) => u.id === userId);
            if (!target) throw new EnterpriseApiError("用户不存在", 404, "NOT_FOUND");
            target.status = status;
            target.updatedAt = new Date().toISOString();
            appendAudit("user.status_update", "user", userId, { status });
            persist();
            return { ...target };
        },

        async listAuditLogs(workspaceId) {
            requireUser();
            if (!workspaceId) return state.auditLogs.map((l) => structuredClone(l));
            return state.auditLogs
                .filter((l) => l.workspaceId === workspaceId || l.workspaceId === null)
                .map((l) => structuredClone(l));
        },
    };
}
