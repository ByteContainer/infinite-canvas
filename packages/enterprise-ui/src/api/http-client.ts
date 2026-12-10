import type {
    AuditLogEntry,
    AuthSession,
    CatalogModelPreview,
    ChannelProviderType,
    CreateTaskRequest,
    EnterpriseApiClient,
    EnterpriseModel,
    EnterpriseTask,
    EnterpriseUser,
    ModelChannel,
    ModelModality,
    ReconcileTaskInput,
    TaskQuoteRequest,
    TaskQuoteResponse,
    UserStatus,
    WalletLedgerEntry,
    WalletSnapshot,
    WorkspaceInvitation,
    WorkspaceKind,
    WorkspaceMember,
    WorkspaceRole,
    WorkspaceSummary,
} from "./types";

export class EnterpriseApiError extends Error {
    readonly status: number;
    readonly code: string;

    constructor(message: string, status = 500, code = "ENTERPRISE_API_ERROR") {
        super(message);
        this.name = "EnterpriseApiError";
        this.status = status;
        this.code = code;
    }
}

export function createHttpEnterpriseClient(baseUrl = "/api/v1"): EnterpriseApiClient {
    const normalizedBase = baseUrl.replace(/\/+$/, "");

    async function request<T>(path: string, init?: RequestInit): Promise<T> {
        const response = await fetch(`${normalizedBase}${path}`, {
            credentials: "include",
            ...init,
            headers: {
                "Content-Type": "application/json",
                ...(init?.headers ?? {}),
            },
        });

        if (response.status === 204) {
            return undefined as T;
        }

        const payload = (await response.json().catch(() => null)) as
            | { error?: string; message?: string; code?: string }
            | null;

        if (!response.ok) {
            throw new EnterpriseApiError(
                payload?.message || payload?.error || `请求失败（HTTP ${response.status}）`,
                response.status,
                payload?.code || "HTTP_ERROR",
            );
        }

        return payload as T;
    }

    return {
        mode: "http",

        getSession: () => request<AuthSession | null>("/auth/session"),
        getSetupStatus: () => request<{ initialized: boolean }>("/auth/setup-status"),
        setupInitialAdmin: (input) =>
            request<AuthSession>("/auth/setup", { method: "POST", body: JSON.stringify(input) }),
        login: (input) =>
            request<AuthSession>("/auth/login", { method: "POST", body: JSON.stringify(input) }),
        register: (input) =>
            request<{ user: EnterpriseUser; message: string }>("/auth/register", {
                method: "POST",
                body: JSON.stringify(input),
            }),
        logout: () => request<void>("/auth/logout", { method: "POST" }),

        listWorkspaces: () => request<WorkspaceSummary[]>("/workspaces"),
        createWorkspace: (input) =>
            request<WorkspaceSummary>("/workspaces", { method: "POST", body: JSON.stringify(input) }),
        listMembers: (workspaceId) =>
            request<WorkspaceMember[]>(`/workspaces/${encodeURIComponent(workspaceId)}/members`),
        updateMember: (workspaceId, userId, patch) =>
            request<WorkspaceMember>(
                `/workspaces/${encodeURIComponent(workspaceId)}/members/${encodeURIComponent(userId)}`,
                { method: "PATCH", body: JSON.stringify(patch) },
            ),
        listInvitations: (workspaceId) =>
            request<WorkspaceInvitation[]>(`/workspaces/${encodeURIComponent(workspaceId)}/invitations`),
        createInvitation: (workspaceId, input) =>
            request<WorkspaceInvitation>(
                `/workspaces/${encodeURIComponent(workspaceId)}/invitations`,
                { method: "POST", body: JSON.stringify(input) },
            ),
        revokeInvitation: (workspaceId, invitationId) =>
            request<void>(
                `/workspaces/${encodeURIComponent(workspaceId)}/invitations/${encodeURIComponent(invitationId)}`,
                { method: "DELETE" },
            ),
        getInvitationByToken: (token) =>
            request<import("./types").InvitationPreview>(`/invitations/${encodeURIComponent(token)}`),
        acceptInvitation: (token) =>
            request<{ workspace: WorkspaceSummary; alreadyMember: boolean }>(
                `/invitations/${encodeURIComponent(token)}/accept`,
                { method: "POST" },
            ),
        updateWorkspaceLimits: (workspaceId, input) =>
            request<WorkspaceSummary>(`/workspaces/${encodeURIComponent(workspaceId)}/limits`, {
                method: "PUT",
                body: JSON.stringify(input),
            }),

        listAvailableModels: () => request<EnterpriseModel[]>("/models"),
        listChannels: () => request<ModelChannel[]>("/admin/channels"),
        createChannel: (input: {
            name: string;
            providerType: ChannelProviderType;
            baseUrl: string;
            apiKey: string;
        }) => request<ModelChannel>("/admin/channels", { method: "POST", body: JSON.stringify(input) }),
        toggleChannel: (channelId, enabled) =>
            request<ModelChannel>(`/admin/channels/${encodeURIComponent(channelId)}`, {
                method: "PATCH",
                body: JSON.stringify({ enabled }),
            }),
        fetchChannelCatalog: (channelId) =>
            request<CatalogModelPreview[]>(
                `/admin/channels/${encodeURIComponent(channelId)}/fetch-catalog`,
                { method: "POST" },
            ),
        importChannelModels: (
            channelId: string,
            items: Array<{ rawModelId: string; displayName: string; modality: ModelModality }>,
        ) =>
            request<EnterpriseModel[]>(
                `/admin/channels/${encodeURIComponent(channelId)}/import-models`,
                { method: "POST", body: JSON.stringify({ items }) },
            ),
        updateModelPrices: (modelId, prices) =>
            request<EnterpriseModel>(`/admin/models/${encodeURIComponent(modelId)}/prices`, {
                method: "PUT",
                body: JSON.stringify({ prices }),
            }),

        getCurrentWallet: (workspaceId) =>
            request<WalletSnapshot>(`/wallets/current?workspaceId=${encodeURIComponent(workspaceId)}`),
        listWalletLedger: (workspaceId) =>
            request<WalletLedgerEntry[]>(`/wallets/ledger?workspaceId=${encodeURIComponent(workspaceId)}`),
        topupWallet: (workspaceId, input) =>
            request<WalletSnapshot>(`/admin/wallets/${encodeURIComponent(workspaceId)}/topup`, {
                method: "POST",
                body: JSON.stringify(input),
            }),

        quoteTask: (input: TaskQuoteRequest) =>
            request<TaskQuoteResponse>("/tasks/quote", { method: "POST", body: JSON.stringify(input) }),
        createTask: (input: CreateTaskRequest) =>
            request<EnterpriseTask>("/tasks", { method: "POST", body: JSON.stringify(input) }),
        listTasks: (workspaceId) =>
            request<EnterpriseTask[]>(`/tasks?workspaceId=${encodeURIComponent(workspaceId)}`),
        getTask: (taskId) => request<EnterpriseTask | null>(`/tasks/${encodeURIComponent(taskId)}`),
        reconcileTask: (taskId: string, input: ReconcileTaskInput) =>
            request<EnterpriseTask>(`/tasks/${encodeURIComponent(taskId)}/reconcile`, {
                method: "POST",
                body: JSON.stringify(input),
            }),

        listUsers: () => request<EnterpriseUser[]>("/admin/users"),
        updateUserStatus: (userId: string, status: UserStatus) =>
            request<EnterpriseUser>(`/admin/users/${encodeURIComponent(userId)}`, {
                method: "PATCH",
                body: JSON.stringify({ status }),
            }),
        listAuditLogs: (workspaceId) => {
            const query = workspaceId ? `?workspaceId=${encodeURIComponent(workspaceId)}` : "";
            return request<AuditLogEntry[]>(`/admin/audit-logs${query}`);
        },
    };
}
