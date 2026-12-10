import { create } from "zustand";
import { getEnterpriseClient } from "../api/client";
import type { LocalEnterpriseClient } from "../api/local-client";
import type {
    AuthSession,
    EnterpriseModel,
    EnterpriseTask,
    ModelModality,
    TaskQuoteResponse,
    WalletSnapshot,
    WorkspaceKind,
    WorkspaceSummary,
} from "../api/types";
import { computePixelDimensions, resolveModelSpecKey } from "../shell/aspect-ratio";

const ACTIVE_WS_STORAGE_KEY = "peboz-studio:active-workspace-id";

export interface InteractiveQuoteInput {
    modelNameOrId: string;
    modality: ModelModality;
    prompt: string;
    aspectRatio?: string;
    resolution?: string;
    durationSec?: number;
    quantity?: number;
    referenceAssetIds?: string[];
}

export interface PendingQuoteRequest {
    prompt: string;
    referenceAssetIds: string[];
    quote: TaskQuoteResponse;
    resolve: (task: EnterpriseTask | null) => void;
}

interface EnterpriseStoreState {
    hydrated: boolean;
    loading: boolean;
    initialized: boolean;
    session: AuthSession | null;
    workspaces: WorkspaceSummary[];
    activeWorkspaceId: string | null;
    wallet: WalletSnapshot | null;
    models: EnterpriseModel[];
    tasks: EnterpriseTask[];

    pendingQuote: PendingQuoteRequest | null;
    submitBusy: boolean;
    quoteError: string | null;

    bootstrap: () => Promise<void>;
    refreshWorkspaceData: (workspaceId?: string) => Promise<void>;
    selectWorkspace: (workspaceId: string) => Promise<void>;
    createWorkspace: (input: { name: string; kind: WorkspaceKind; monthlyCapM?: number | null }) => Promise<WorkspaceSummary>;
    logout: () => Promise<void>;

    /**
     * 供原生 ModelAdapter 调用的“生成前报价拦截器”：
     * 自动向后端/本地账本询价并弹出 QuoteConfirmDialog，返回已入队任务或 null（用户取消）。
     */
    requestInteractiveQuote: (input: InteractiveQuoteInput) => Promise<EnterpriseTask | null>;
    cancelQuote: () => void;
    confirmGenerate: () => Promise<EnterpriseTask | null>;
    simulateLocalTaskOutcome: (
        taskId: string,
        outcome:
            | { status: "succeeded"; actualChargedM: number }
            | { status: "failed"; errorMessage: string }
            | { status: "needs_reconcile"; errorMessage: string },
    ) => Promise<void>;
}

function readStoredWorkspaceId(): string | null {
    if (typeof window === "undefined") return null;
    try {
        return window.localStorage.getItem(ACTIVE_WS_STORAGE_KEY);
    } catch {
        return null;
    }
}

function writeStoredWorkspaceId(id: string | null): void {
    if (typeof window === "undefined") return;
    try {
        if (id) window.localStorage.setItem(ACTIVE_WS_STORAGE_KEY, id);
        else window.localStorage.removeItem(ACTIVE_WS_STORAGE_KEY);
    } catch {
        // 忽略隐私模式存储限制
    }
}

function matchEnterpriseModel(
    models: EnterpriseModel[],
    modelNameOrId: string,
    modality: ModelModality,
): EnterpriseModel | null {
    const clean = modelNameOrId.trim().toLowerCase();
    const byExact = models.find(
        (m) =>
            m.id.toLowerCase() === clean ||
            m.rawModelId.toLowerCase() === clean ||
            m.displayName.toLowerCase() === clean,
    );
    if (byExact) return byExact;
    return models.find((m) => m.modality === modality) ?? models[0] ?? null;
}

// 同一帧并发触发的多图槽位自动合并为一次报价弹窗，避免连续弹窗打断创作。
interface CoalescedBatch {
    key: string;
    baseInput: InteractiveQuoteInput;
    totalQuantity: number;
    waiters: Array<(task: EnterpriseTask | null) => void>;
    timer: ReturnType<typeof setTimeout>;
}

let activeBatch: CoalescedBatch | null = null;

export const useEnterpriseStore = create<EnterpriseStoreState>((set, get) => ({
    hydrated: false,
    loading: false,
    initialized: true,
    session: null,
    workspaces: [],
    activeWorkspaceId: null,
    wallet: null,
    models: [],
    tasks: [],

    pendingQuote: null,
    submitBusy: false,
    quoteError: null,

    async bootstrap() {
        set({ loading: true });
        const client = getEnterpriseClient();
        try {
            const [setupStatus, session] = await Promise.all([
                client.getSetupStatus(),
                client.getSession(),
            ]);

            if (!session) {
                set({
                    hydrated: true,
                    loading: false,
                    initialized: setupStatus.initialized,
                    session: null,
                    workspaces: [],
                    activeWorkspaceId: null,
                    wallet: null,
                    models: [],
                    tasks: [],
                });
                return;
            }

            const [workspaces, models] = await Promise.all([
                client.listWorkspaces(),
                client.listAvailableModels(),
            ]);
            const storedId = readStoredWorkspaceId();
            const activeWorkspaceId =
                workspaces.find((ws) => ws.id === storedId)?.id ?? workspaces[0]?.id ?? null;

            let wallet: WalletSnapshot | null = null;
            let tasks: EnterpriseTask[] = [];
            if (activeWorkspaceId) {
                writeStoredWorkspaceId(activeWorkspaceId);
                [wallet, tasks] = await Promise.all([
                    client.getCurrentWallet(activeWorkspaceId),
                    client.listTasks(activeWorkspaceId),
                ]);
            }

            set({
                hydrated: true,
                loading: false,
                initialized: setupStatus.initialized,
                session,
                workspaces,
                activeWorkspaceId,
                wallet,
                models,
                tasks,
            });
        } catch {
            set({ hydrated: true, loading: false });
        }
    },

    async refreshWorkspaceData(targetId) {
        const wsId = targetId ?? get().activeWorkspaceId;
        if (!wsId) return;
        const client = getEnterpriseClient();
        const [workspaces, wallet, models, tasks] = await Promise.all([
            client.listWorkspaces(),
            client.getCurrentWallet(wsId),
            client.listAvailableModels(),
            client.listTasks(wsId),
        ]);
        set({ workspaces, wallet, models, tasks });
    },

    async selectWorkspace(workspaceId) {
        const existing = get().pendingQuote;
        if (existing) existing.resolve(null);
        writeStoredWorkspaceId(workspaceId);
        set({ activeWorkspaceId: workspaceId, pendingQuote: null, quoteError: null });
        await get().refreshWorkspaceData(workspaceId);
    },

    async createWorkspace(input) {
        const client = getEnterpriseClient();
        const created = await client.createWorkspace(input);
        await get().selectWorkspace(created.id);
        return created;
    },

    async logout() {
        const existing = get().pendingQuote;
        if (existing) existing.resolve(null);
        const client = getEnterpriseClient();
        await client.logout();
        set({
            session: null,
            workspaces: [],
            activeWorkspaceId: null,
            wallet: null,
            tasks: [],
            pendingQuote: null,
            quoteError: null,
        });
    },

    requestInteractiveQuote(input) {
        const batchKey = [
            input.modelNameOrId,
            input.modality,
            input.aspectRatio ?? "",
            input.resolution ?? "",
            input.durationSec ?? "",
            input.prompt.trim(),
        ].join("|");

        return new Promise<EnterpriseTask | null>((resolve) => {
            if (activeBatch && activeBatch.key === batchKey) {
                activeBatch.totalQuantity += Math.max(1, input.quantity ?? 1);
                activeBatch.waiters.push(resolve);
                return;
            }

            const flush = async (batch: CoalescedBatch) => {
                if (activeBatch === batch) activeBatch = null;
                const finishAll = (task: EnterpriseTask | null) => {
                    batch.waiters.forEach((fn) => fn(task));
                };

                try {
                    if (!get().hydrated) await get().bootstrap();
                    const { activeWorkspaceId, models } = get();
                    if (!activeWorkspaceId) {
                        finishAll(null);
                        return;
                    }

                    const model = matchEnterpriseModel(models, batch.baseInput.modelNameOrId, batch.baseInput.modality);
                    if (!model) {
                        finishAll(null);
                        return;
                    }

                    const aspectRatio =
                        batch.baseInput.aspectRatio ||
                        model.capabilities.aspectRatios?.[0] ||
                        (model.modality === "video" ? "16:9" : "1:1");
                    const resolution =
                        batch.baseInput.resolution ||
                        model.capabilities.resolutions?.[0] ||
                        (model.modality === "video" ? "1080p" : "2K");
                    const durationSec =
                        batch.baseInput.durationSec ?? model.capabilities.durationsSec?.[0] ?? 5;
                    const specKey = resolveModelSpecKey(model, resolution, durationSec);
                    const dims = computePixelDimensions(aspectRatio, resolution);

                    const quote = await getEnterpriseClient().quoteTask({
                        workspaceId: activeWorkspaceId,
                        modelId: model.id,
                        specKey,
                        quantity: batch.totalQuantity,
                        aspectRatio,
                        width: dims.width,
                        height: dims.height,
                    });

                    // 若有上一个未关闭弹窗，先安全取消
                    const previous = get().pendingQuote;
                    if (previous) previous.resolve(null);

                    set({
                        pendingQuote: {
                            prompt: batch.baseInput.prompt.trim(),
                            referenceAssetIds: batch.baseInput.referenceAssetIds ?? [],
                            quote,
                            resolve: finishAll,
                        },
                        submitBusy: false,
                        quoteError: null,
                    });
                } catch {
                    finishAll(null);
                }
            };

            const batch: CoalescedBatch = {
                key: batchKey,
                baseInput: input,
                totalQuantity: Math.max(1, input.quantity ?? 1),
                waiters: [resolve],
                timer: setTimeout(() => {
                    void flush(batch);
                }, 24),
            };
            activeBatch = batch;
        });
    },

    cancelQuote() {
        const pending = get().pendingQuote;
        set({ pendingQuote: null, quoteError: null, submitBusy: false });
        if (pending) pending.resolve(null);
    },

    async confirmGenerate() {
        const { activeWorkspaceId, pendingQuote } = get();
        if (!activeWorkspaceId || !pendingQuote || !pendingQuote.quote.sufficient) return null;

        set({ submitBusy: true, quoteError: null });
        try {
            const { quote, prompt, referenceAssetIds, resolve } = pendingQuote;
            const task = await getEnterpriseClient().createTask({
                workspaceId: activeWorkspaceId,
                modelId: quote.modelId,
                specKey: quote.specKey,
                quantity: quote.quantity,
                aspectRatio: quote.aspectRatio,
                width: quote.width,
                height: quote.height,
                prompt,
                referenceAssetIds,
            });
            await get().refreshWorkspaceData(activeWorkspaceId);
            set({ submitBusy: false, pendingQuote: null, quoteError: null });
            resolve(task);
            return task;
        } catch (error) {
            set({
                submitBusy: false,
                quoteError: error instanceof Error ? error.message : "提交生成任务失败",
            });
            return null;
        }
    },

    async simulateLocalTaskOutcome(taskId, outcome) {
        const client = getEnterpriseClient();
        if (client.mode !== "local") return;
        await (client as LocalEnterpriseClient).simulateTaskOutcome(taskId, outcome);
        await get().refreshWorkspaceData();
    },
}));
