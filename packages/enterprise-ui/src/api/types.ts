/**
 * PEBOZ Studio V1 企业前端领域模型与 REST API 契约（对应 docs/ARCHITECTURE-V1.md 第 3/4 节）。
 * 所有金额统一以人民币「毫」存储（10000 = ¥1.00，100 = ¥0.01，1 = ¥0.0001）。
 */

export type PlatformRole = "platform_admin" | "user";
export type UserStatus = "pending" | "active" | "disabled";
export type WorkspaceKind = "personal" | "team";
export type WorkspaceRole = "owner" | "admin" | "member" | "viewer";
export type MediaKind = "image" | "video" | "audio" | "file";
export type AssetStatus = "pending" | "ready" | "deleting";
export type ModelModality = "image" | "video" | "text" | "audio";
export type ModelSource = "provider" | "manual" | "preset";
export type ChannelProviderType = "openai_compat" | "volcengine_ark" | "minimax" | "custom";

export type LedgerEntryType =
    | "topup"
    | "trial_grant"
    | "reserve"
    | "settle"
    | "release"
    | "refund"
    | "adjust";

export type TaskStatus =
    | "queued"
    | "running"
    | "succeeded"
    | "failed"
    | "needs_reconcile"
    | "cancelled";

export interface EnterpriseUser {
    id: string;
    email: string;
    displayName: string;
    platformRole: PlatformRole;
    status: UserStatus;
    createdAt: string;
    updatedAt: string;
}

export interface AuthSession {
    user: EnterpriseUser;
    needsInitialSetup: boolean;
    expiresAt: string;
}

export interface WorkspaceSummary {
    id: string;
    name: string;
    kind: WorkspaceKind;
    ownerUserId: string;
    role: WorkspaceRole;
    monthlyCapM: number | null;
    monthlySpentM: number;
    memberCount: number;
    createdAt: string;
}

export interface WorkspaceMember {
    workspaceId: string;
    userId: string;
    email: string;
    displayName: string;
    role: WorkspaceRole;
    monthlyCapM: number | null;
    monthlySpentM: number;
    joinedAt: string;
}

export interface WorkspaceInvitation {
    id: string;
    workspaceId: string;
    inviteUrl: string;
    role: Exclude<WorkspaceRole, "owner">;
    createdBy: string;
    expiresAt: string;
    usedCount: number;
    maxUses: number;
    revokedAt: string | null;
}

export interface InvitationPreview {
    token: string;
    workspaceId: string;
    workspaceName: string;
    workspaceKind: WorkspaceKind;
    role: Exclude<WorkspaceRole, "owner">;
    inviterName: string;
    expiresAt: string;
    usedCount: number;
    maxUses: number;
    status: "valid" | "expired" | "revoked" | "exhausted";
    alreadyMember: boolean;
}

export interface EnterpriseAsset {
    id: string;
    workspaceId: string;
    uploaderId: string | null;
    objectKey: string;
    mimeType: string;
    mediaKind: MediaKind;
    sizeBytes: number;
    width: number | null;
    height: number | null;
    durationMs: number | null;
    status: AssetStatus;
    refCount: number;
    downloadUrl?: string;
    createdAt: string;
}

export interface ModelChannel {
    id: string;
    name: string;
    providerType: ChannelProviderType;
    baseUrl: string;
    apiKeyMasked: string;
    enabled: boolean;
    importedModelCount: number;
    createdAt: string;
    updatedAt: string;
}

export interface CatalogModelPreview {
    rawModelId: string;
    suggestedDisplayName: string;
    modality: ModelModality;
    alreadyImported: boolean;
    capabilities: Record<string, unknown>;
}

export interface ModelPrice {
    id: string;
    modelId: string;
    specKey: string;
    label: string;
    unitPriceM: number;
    reserveMult: number;
    updatedAt: string;
}

export interface EnterpriseModel {
    id: string;
    channelId: string;
    channelName: string;
    rawModelId: string;
    displayName: string;
    modality: ModelModality;
    source: ModelSource;
    enabled: boolean;
    monthlyCapM: number | null;
    capabilities: {
        aspectRatios?: string[];
        resolutions?: string[];
        durationsSec?: number[];
        maxBatch?: number;
    };
    prices: ModelPrice[];
    createdAt: string;
}

export interface WalletSnapshot {
    workspaceId: string;
    availableM: number;
    reservedM: number;
    monthlyCapM: number | null;
    monthlySpentM: number;
    memberMonthlyCapM: number | null;
    memberMonthlySpentM: number;
    updatedAt: string;
}

export interface WalletLedgerEntry {
    id: string;
    workspaceId: string;
    userId: string | null;
    userName: string | null;
    taskId: string | null;
    entryType: LedgerEntryType;
    deltaAvailM: number;
    deltaResvM: number;
    balanceAfterM: number;
    note: string;
    idempotencyKey: string | null;
    createdAt: string;
}

export interface TaskQuoteRequest {
    workspaceId: string;
    modelId: string;
    specKey: string;
    quantity: number;
    aspectRatio: string;
    width: number;
    height: number;
}

export interface TaskQuoteResponse {
    modelId: string;
    displayName: string;
    rawModelId: string;
    channelName: string;
    specKey: string;
    aspectRatio: string;
    width: number;
    height: number;
    quantity: number;
    unitPriceM: number;
    reserveMult: number;
    estimatedM: number;
    reservedM: number;
    availableM: number;
    sufficient: boolean;
    limitWarning: string | null;
}

export interface CreateTaskRequest extends TaskQuoteRequest {
    projectId?: string | null;
    prompt: string;
    referenceAssetIds?: string[];
    idempotencyKey?: string;
}

export interface TaskResultAsset {
    assetId: string;
    url: string;
    mimeType: string;
    width: number;
    height: number;
}

export interface EnterpriseTask {
    id: string;
    workspaceId: string;
    projectId: string | null;
    userId: string;
    userName: string;
    modelId: string;
    modelDisplayName: string;
    rawModelId: string;
    channelName: string;
    specKey: string;
    status: TaskStatus;
    prompt: string;
    aspectRatio: string;
    width: number;
    height: number;
    quantity: number;
    providerJobId: string | null;
    resultAssets: TaskResultAsset[];
    estimatedM: number;
    reservedM: number;
    /** NULL 表示供应商未返回回执，界面必须展示「未知」 */
    chargedM: number | null;
    releasedM: number;
    errorMessage: string | null;
    attempts: number;
    createdAt: string;
    finishedAt: string | null;
}

export interface AuditLogEntry {
    id: string;
    actorUserId: string | null;
    actorName: string | null;
    workspaceId: string | null;
    action: string;
    targetType: string;
    targetId: string | null;
    metadata: Record<string, unknown>;
    createdAt: string;
}

export interface ReconcileTaskInput {
    resolution: "settle" | "refund";
    actualChargedM?: number;
    note?: string;
}

export interface EnterpriseApiClient {
    readonly mode: "local" | "http";

    // Auth
    getSession(): Promise<AuthSession | null>;
    getSetupStatus(): Promise<{ initialized: boolean }>;
    setupInitialAdmin(input: {
        setupCode: string;
        email: string;
        displayName: string;
        password: string;
    }): Promise<AuthSession>;
    login(input: { email: string; password: string }): Promise<AuthSession>;
    register(input: {
        email: string;
        displayName: string;
        password: string;
    }): Promise<{ user: EnterpriseUser; message: string }>;
    logout(): Promise<void>;

    // Workspaces & Members
    listWorkspaces(): Promise<WorkspaceSummary[]>;
    createWorkspace(input: {
        name: string;
        kind: WorkspaceKind;
        monthlyCapM?: number | null;
    }): Promise<WorkspaceSummary>;
    listMembers(workspaceId: string): Promise<WorkspaceMember[]>;
    updateMember(
        workspaceId: string,
        userId: string,
        patch: { role?: WorkspaceRole; monthlyCapM?: number | null },
    ): Promise<WorkspaceMember>;
    listInvitations(workspaceId: string): Promise<WorkspaceInvitation[]>;
    createInvitation(
        workspaceId: string,
        input: { role: Exclude<WorkspaceRole, "owner">; maxUses?: number; expiresInHours?: number },
    ): Promise<WorkspaceInvitation>;
    revokeInvitation(workspaceId: string, invitationId: string): Promise<void>;
    getInvitationByToken(token: string): Promise<InvitationPreview>;
    acceptInvitation(token: string): Promise<{ workspace: WorkspaceSummary; alreadyMember: boolean }>;
    updateWorkspaceLimits(
        workspaceId: string,
        input: { monthlyCapM: number | null },
    ): Promise<WorkspaceSummary>;

    // Models & Channels
    listAvailableModels(): Promise<EnterpriseModel[]>;
    listChannels(): Promise<ModelChannel[]>;
    createChannel(input: {
        name: string;
        providerType: ChannelProviderType;
        baseUrl: string;
        apiKey: string;
    }): Promise<ModelChannel>;
    toggleChannel(channelId: string, enabled: boolean): Promise<ModelChannel>;
    /** 只读拉取上游目录预览，绝不落库 */
    fetchChannelCatalog(channelId: string): Promise<CatalogModelPreview[]>;
    /** 显式勾选后导入模型 */
    importChannelModels(
        channelId: string,
        items: Array<{ rawModelId: string; displayName: string; modality: ModelModality }>,
    ): Promise<EnterpriseModel[]>;
    updateModelPrices(
        modelId: string,
        prices: Array<{ specKey: string; label: string; unitPriceM: number; reserveMult: number }>,
    ): Promise<EnterpriseModel>;

    // Wallets & Billing
    getCurrentWallet(workspaceId: string): Promise<WalletSnapshot>;
    listWalletLedger(workspaceId: string): Promise<WalletLedgerEntry[]>;
    topupWallet(
        workspaceId: string,
        input: { amountM: number; note: string; idempotencyKey: string },
    ): Promise<WalletSnapshot>;

    // Quote & Tasks
    quoteTask(input: TaskQuoteRequest): Promise<TaskQuoteResponse>;
    createTask(input: CreateTaskRequest): Promise<EnterpriseTask>;
    listTasks(workspaceId: string): Promise<EnterpriseTask[]>;
    getTask(taskId: string): Promise<EnterpriseTask | null>;
    reconcileTask(taskId: string, input: ReconcileTaskInput): Promise<EnterpriseTask>;

    // Admin Users & Audit
    listUsers(): Promise<EnterpriseUser[]>;
    updateUserStatus(userId: string, status: UserStatus): Promise<EnterpriseUser>;
    listAuditLogs(workspaceId?: string | null): Promise<AuditLogEntry[]>;
}
