import type { ModelChannel } from "@infinite-canvas/shared/channels";
import { ModelExecutionError } from "@infinite-canvas/shared/model-http";
import type { ModelCapability } from "@infinite-canvas/shared/models";
import { getEnterpriseClient, useEnterpriseStore } from "@peboz/enterprise-ui";
import { initializeModels } from "@workbench/services/api/models/runtime";
import type { ModelAdapter } from "@workbench/services/api/models/types";
import { initializeChannels, type ChannelAdapter } from "@workbench/services/channels/runtime";
import { initializeNetwork } from "@workbench/services/network/runtime";
import { initializePlugins } from "@workbench/services/plugins/runtime";
import { createBrowserStorageInspection } from "@workbench/services/storage-inspection/browser";
import { initializeStorageInspection } from "@workbench/services/storage-inspection/runtime";
import { createBrowserStorage } from "@workbench/services/storage/browser";
import { prepareBrowserStorage } from "@workbench/services/storage/browser-stores";
import { initializeStorage } from "@workbench/services/storage/runtime";
import { createBrowserWorkspaceConfig } from "@workbench/services/workspace-config/browser";
import { initializeWorkspaceConfig } from "@workbench/services/workspace-config/runtime";
import { loadWorkspaceConfig } from "@workbench/stores/use-workspace-config-store";
import { installPebozTaskBridge } from "@/peboz-task-bridge";
import { renderLocalPreviewPng } from "@/startup/preview-renderer";
import { createWorkspaceScopedStorage } from "@/startup/workspace-storage";

const WORKSPACE_STORAGE_KEY = "peboz-studio:active-workspace-id";

function readInitialWorkspaceId(): string {
    try {
        return localStorage.getItem(WORKSPACE_STORAGE_KEY) || "ws-team-brand";
    } catch {
        return "ws-team-brand";
    }
}

function toCapability(modality: string): ModelCapability {
    if (modality === "video" || modality === "text" || modality === "audio") return modality;
    return "image";
}

function normalizeRatio(raw?: string): string {
    if (!raw || raw === "auto") return "4:3";
    if (/^\d+:\d+$/.test(raw)) return raw;
    const match = raw.match(/(\d+)\s*[x×]\s*(\d+)/i);
    if (match) {
        const w = Number(match[1]);
        const h = Number(match[2]);
        if (w > h) return w / h > 1.55 ? "16:9" : "4:3";
        if (h > w) return h / w > 1.55 ? "9:16" : "3:4";
        return "1:1";
    }
    return "4:3";
}

function normalizeResolution(raw?: string, modality?: string): string {
    if (modality === "video") return "1080p";
    const lower = (raw ?? "").trim().toLowerCase();
    if (lower.includes("4k")) return "4K";
    return "2K";
}

/**
 * PEBOZ 企业渠道适配器：
 * 严格只调用全成员可读的 /models 接口（绝不调用管理员专属的 /admin/channels），
 * 按返回模型的 channelId / channelName 分组注入工作台原生「选择模型」下拉。
 */
function createPebozChannels(): ChannelAdapter {
    return {
        async load(): Promise<ModelChannel[]> {
            try {
                const client = getEnterpriseClient();
                const enterpriseModels = await client.listAvailableModels();
                const byChannel = new Map<
                    string,
                    {
                        id: string;
                        name: string;
                        models: Array<{ name: string; capability: ModelCapability }>;
                    }
                >();

                for (const model of enterpriseModels) {
                    if (!model.enabled) continue;
                    const channelId = model.channelId || "peboz-enterprise";
                    const channelName = model.channelName || "企业托管模型";
                    const bucket = byChannel.get(channelId) ?? {
                        id: channelId,
                        name: channelName,
                        models: [],
                    };
                    bucket.models.push({
                        name: model.displayName,
                        capability: toCapability(model.modality),
                    });
                    byChannel.set(channelId, bucket);
                }

                return Array.from(byChannel.values())
                    .filter((ch) => ch.models.length > 0)
                    .map((ch) => ({
                        id: ch.id,
                        name: ch.name,
                        baseUrl: "https://enterprise.peboz.managed",
                        groups: [
                            {
                                id: ch.id,
                                name: "企业托管",
                                apiKey: "peboz-enterprise-managed",
                                hasApiKey: true,
                                models: ch.models,
                            },
                        ],
                    }));
            } catch {
                // 未登录或会话失效时返回空渠道，待 AuthGate 登录成功后自动刷新
                return [];
            }
        },
        async save(nextChannels) {
            return nextChannels;
        },
        async listModels(channel) {
            return channel.groups.flatMap((g) => g.models.map((m) => m.name));
        },
    };
}

export async function syncEnterpriseChannelsToWorkbench(): Promise<void> {
    const configModule = await import("@workbench/stores/use-config-store");
    await configModule.loadChannelConfig();
    ensureDefaultEnterpriseModelsSelected(configModule);
}

/**
 * PEBOZ 企业模型执行适配器：
 * 拦截全站原生的生图/生视频请求（首页、创作页、画布节点），
 * 统一拉起「确认本次生成费用」弹窗，确认后再扣工作区预留并执行。
 */
function createPebozModels(
    fallbackBrowserModels: ModelAdapter,
    observe: (adapter: ModelAdapter) => ModelAdapter,
): ModelAdapter {
    const settledTasks = new Set<string>();

    const pollHttpTask = async (taskId: string, signal?: AbortSignal) => {
        const client = getEnterpriseClient();
        for (let attempt = 0; attempt < 90; attempt += 1) {
            signal?.throwIfAborted();
            const task = await client.getTask(taskId);
            if (!task) throw new ModelExecutionError("MODEL_TASK_MISSING");
            if (task.status === "succeeded") return task;
            if (task.status === "failed" || task.status === "cancelled") {
                throw new ModelExecutionError("MODEL_FAILED", task.errorMessage || "生成任务未完成");
            }
            await new Promise((r) => setTimeout(r, 1500));
        }
        throw new ModelExecutionError("MODEL_TIMEOUT");
    };

    return observe({
        fetchText: fallbackBrowserModels.fetchText,
        generateText: fallbackBrowserModels.generateText,
        generateAudio: fallbackBrowserModels.generateAudio,

        async generateImages(request, options) {
            options?.signal?.throwIfAborted();
            const aspectRatio = normalizeRatio(request.options.ratio || request.options.size);
            const resolution = normalizeResolution(request.options.resolution, "image");
            const quantity = Math.max(1, request.options.count || 1);

            const task = await useEnterpriseStore.getState().requestInteractiveQuote({
                modelNameOrId: request.call.model,
                modality: "image",
                prompt: request.prompt,
                aspectRatio,
                resolution,
                quantity,
            });

            if (!task) {
                throw new ModelExecutionError("MODEL_TASK_CANCELLED", "已取消本次生成，未扣除余额");
            }

            const client = getEnterpriseClient();
            if (client.mode === "http") {
                const done = await pollHttpTask(task.id, options?.signal);
                const urls = done.resultAssets.map((a) => a.url).filter(Boolean);
                if (!urls.length) throw new ModelExecutionError("MODEL_RESULT_MISSING");
                return urls;
            }

            await new Promise((r) => setTimeout(r, 420));
            const previewUrl = renderLocalPreviewPng({
                width: task.width,
                height: task.height,
                modelName: task.modelDisplayName,
                aspectRatio: task.aspectRatio,
                prompt: request.prompt,
                taskId: task.id,
            });

            if (!settledTasks.has(task.id)) {
                settledTasks.add(task.id);
                await useEnterpriseStore.getState().simulateLocalTaskOutcome(task.id, {
                    status: "succeeded",
                    actualChargedM: task.estimatedM,
                });
            }

            return Array.from({ length: quantity }, () => previewUrl);
        },

        async createVideoTask(request, options) {
            options?.signal?.throwIfAborted();
            const aspectRatio = normalizeRatio(request.options.ratio || request.options.size || "16:9");
            const durationSec = Math.max(5, Number(request.options.seconds) || 5);

            const task = await useEnterpriseStore.getState().requestInteractiveQuote({
                modelNameOrId: request.call.model,
                modality: "video",
                prompt: request.prompt,
                aspectRatio,
                resolution: "1080p",
                durationSec,
                quantity: 1,
            });

            if (!task) {
                throw new ModelExecutionError("MODEL_TASK_CANCELLED", "已取消本次生成，未扣除余额");
            }

            return { id: task.id };
        },

        async queryVideoTask(request, options) {
            options?.signal?.throwIfAborted();
            const client = getEnterpriseClient();
            const task = await client.getTask(request.taskId);
            if (!task) {
                return { status: "failed", error: "未找到对应的视频生成任务" };
            }
            if (task.status === "succeeded" && task.resultAssets[0]?.url) {
                return {
                    status: "completed",
                    result: {
                        url: task.resultAssets[0].url,
                        mimeType: task.resultAssets[0].mimeType,
                    },
                };
            }
            if (task.status === "failed" || task.status === "cancelled") {
                return { status: "failed", error: task.errorMessage || "视频生成未完成" };
            }
            return { status: "pending" };
        },
    });
}

function ensureDefaultEnterpriseModelsSelected(
    configModule: typeof import("@workbench/stores/use-config-store"),
): void {
    const store = configModule.useConfigStore.getState();
    const { config } = store;
    const allModels = config.channels.flatMap((ch) =>
        ch.groups.flatMap((group) =>
            group.models.map((m) => ({
                value: configModule.encodeGroupModel(group.id, m.name),
                capability: m.capability,
            })),
        ),
    );
    const firstImage = allModels.find((m) => m.capability === "image")?.value;
    const firstVideo = allModels.find((m) => m.capability === "video")?.value;

    if (firstImage && (!config.imageModel || !configModule.findGroupModel(config, config.imageModel))) {
        store.updateConfig("imageModel", firstImage);
        store.updateConfig("model", firstImage);
    }
    if (firstVideo && (!config.videoModel || !configModule.findGroupModel(config, config.videoModel))) {
        store.updateConfig("videoModel", firstVideo);
    }
}

export async function startEnterpriseBrowser(): Promise<void> {
    await prepareBrowserStorage();

    // 以独立指针控制存储作用域，确保切换工作区前能先把旧工作区未落盘画布 flush 完成
    let activeStorageWorkspaceId = readInitialWorkspaceId();
    const baseStorage = createBrowserStorage();
    const scopedStorage = createWorkspaceScopedStorage(baseStorage, () => activeStorageWorkspaceId);

    initializeStorage(scopedStorage);
    initializeStorageInspection(createBrowserStorageInspection());
    initializeWorkspaceConfig(createBrowserWorkspaceConfig());
    await loadWorkspaceConfig();

    // 以下模块在导入时会读取已初始化的 storage，必须放在 initializeStorage 之后动态加载
    const { createBrowserNetwork } = await import("@workbench/services/network/browser");
    initializeNetwork(createBrowserNetwork());

    const [
        { createBrowserModels },
        { observeModels },
        configModule,
        { createBrowserPlugins },
        { syncPebozPromptLibrary },
    ] = await Promise.all([
        import("@workbench/services/api/models/browser"),
        import("@workbench/services/api/models/observe"),
        import("@workbench/stores/use-config-store"),
        import("@workbench/services/plugins/browser"),
        import("@/startup/peboz-prompts"),
    ]);

    await syncPebozPromptLibrary();
    initializeChannels(createPebozChannels());
    await configModule.loadChannelConfig();
    ensureDefaultEnterpriseModelsSelected(configModule);
    initializeModels(createPebozModels(createBrowserModels(), observeModels));
    initializePlugins(createBrowserPlugins());
    installPebozTaskBridge();

    // 串行化工作区存储切换：先 flush 旧工作区，再切换键前缀并重载画布/对话/资产库
    let switchQueue = Promise.resolve();
    const syncWorkspaceStorage = (nextWorkspaceId: string) => {
        switchQueue = switchQueue.then(async () => {
            if (!nextWorkspaceId || nextWorkspaceId === activeStorageWorkspaceId) return;
            const [{ useCanvasStore }, { useCreateSessionStore }, { useAssetStore }] =
                await Promise.all([
                    import("@workbench/stores/canvas/use-canvas-store"),
                    import("@workbench/stores/use-create-session-store"),
                    import("@workbench/stores/use-asset-store"),
                ]);
            await useCanvasStore.getState().flush().catch(() => undefined);
            activeStorageWorkspaceId = nextWorkspaceId;
            useAssetStore.setState({ assets: [], folders: [], hydrated: false, loadError: "" });
            await Promise.all([
                useCanvasStore.getState().load().catch(() => undefined),
                useCreateSessionStore.getState().refresh().catch(() => undefined),
                Promise.resolve(useAssetStore.persist.rehydrate()).catch(() => undefined),
            ]);
        });
    };

    // 监听登录会话、模型目录与活动工作区变更
    let lastModelSig = "";
    let lastWorkspaceId = activeStorageWorkspaceId;
    useEnterpriseStore.subscribe((state) => {
        const modelSig = `${state.session?.user.id ?? "anon"}::${state.models
            .map((m) => `${m.id}:${m.enabled}:${m.displayName}`)
            .join(",")}`;
        if (modelSig !== lastModelSig) {
            lastModelSig = modelSig;
            if (state.session) {
                void syncEnterpriseChannelsToWorkbench();
            }
        }
        if (state.activeWorkspaceId && state.activeWorkspaceId !== lastWorkspaceId) {
            lastWorkspaceId = state.activeWorkspaceId;
            syncWorkspaceStorage(state.activeWorkspaceId);
        }
    });
}
