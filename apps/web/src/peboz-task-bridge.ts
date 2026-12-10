import { CanvasNodeType, type CanvasNodeData } from "@infinite-canvas/shared/canvas/schema/canvas";
import {
    registerPebozTaskBridge,
    useEnterpriseStore,
    type EnterpriseTask,
} from "@peboz/enterprise-ui";
import { imageBlobDimensions, saveImageBlob } from "@workbench/services/image-storage";
import { stagePebozCreateDraft } from "@/startup/create-draft-bridge";
import { dataUrlToBlob, renderLocalPreviewPng } from "@/startup/preview-renderer";

function makeNodeId(prefix: string): string {
    const raw =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
            ? crypto.randomUUID().replace(/-/g, "").slice(0, 14)
            : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    return `${prefix}_${raw}`;
}

async function resolveTaskImageBlob(task: EnterpriseTask): Promise<Blob> {
    const assetUrl = task.resultAssets[0]?.url;
    if (assetUrl && (assetUrl.startsWith("data:image/") || assetUrl.startsWith("blob:"))) {
        try {
            return await dataUrlToBlob(assetUrl);
        } catch {
            // 回落至等比例本地预览图
        }
    }
    const previewDataUrl = renderLocalPreviewPng({
        width: task.width || 1600,
        height: task.height || 1200,
        modelName: task.modelDisplayName,
        aspectRatio: task.aspectRatio || "4:3",
        prompt: task.prompt,
        taskId: task.id,
    });
    return dataUrlToBlob(previewDataUrl);
}

/**
 * 安装 PEBOZ 任务中心到原生工作台（创作页 / 无限画布）的深度协作桥接：
 * - 「作为参考继续」：将成片封装为 File 写入上游 CreateDraft，带入提示词与模态直达 /create
 * - 「加入当前画布」：将成片落盘至图片原件库与资产库，在当前工作区最新画布中追加等比例图像节点并跳转
 */
export function installPebozTaskBridge(): void {
    registerPebozTaskBridge({
        async continueTaskInCreate(task: EnterpriseTask): Promise<string> {
            const blob = await resolveTaskImageBlob(task);
            const file = new File([blob], `${task.id}.png`, {
                type: blob.type || "image/png",
            });
            const createType = task.specKey.startsWith("video:") ? "video" : "image";
            stagePebozCreateDraft({ type: createType, files: [file] });
            const params = new URLSearchParams();
            if (task.prompt.trim()) params.set("prompt", task.prompt.trim());
            params.set("type", createType);
            return `/create?${params.toString()}`;
        },

        async addTaskToCanvas(task: EnterpriseTask): Promise<{ route: string; projectTitle: string }> {
            const blob = await resolveTaskImageBlob(task);
            const storageKey = await saveImageBlob(blob);
            const dims = await imageBlobDimensions(blob).catch(() => ({
                width: task.width || 1600,
                height: task.height || 1200,
            }));

            const [{ useCanvasStore }, { registerMediaAsset }] = await Promise.all([
                import("@workbench/stores/canvas/use-canvas-store"),
                import("@workbench/stores/use-asset-store"),
            ]);

            await registerMediaAsset({
                kind: "image",
                storageKey,
                width: dims.width,
                height: dims.height,
                bytes: blob.size,
                mimeType: blob.type || "image/png",
                title: task.prompt.trim().slice(0, 32) || task.modelDisplayName,
                source: "peboz-task",
            }).catch(() => null);

            const canvasStore = useCanvasStore.getState();
            if (!canvasStore.hydrated) {
                await canvasStore.load();
            }

            const fresh = useCanvasStore.getState();
            const enterpriseState = useEnterpriseStore.getState();
            const activeWorkspace = enterpriseState.workspaces.find(
                (w) => w.id === enterpriseState.activeWorkspaceId,
            );

            let project = fresh.projects[0] ?? null;
            if (!project) {
                const defaultTitle = activeWorkspace ? `${activeWorkspace.name} · 画布` : "PEBOZ 创作画布";
                const newId = fresh.createProject(defaultTitle);
                project = useCanvasStore.getState().openProject(newId);
            }
            if (!project) {
                throw new Error("无法打开当前工作区画布");
            }

            const ratio = dims.height > 0 && dims.width > 0 ? dims.height / dims.width : 0.75;
            const nodeWidth = 360;
            const nodeHeight = Math.max(120, Math.round(nodeWidth * ratio));

            const maxRight = project.nodes.reduce(
                (acc, node) => Math.max(acc, node.position.x + node.width),
                80,
            );
            const posX = project.nodes.length > 0 ? maxRight + 56 : 140;
            const posY = project.nodes.length > 0 ? project.nodes[0].position.y : 120;

            const imageSlotId = makeNodeId("img");
            const newNode: CanvasNodeData = {
                id: makeNodeId("node"),
                type: CanvasNodeType.Image,
                title: task.prompt.trim().slice(0, 24) || task.modelDisplayName,
                position: { x: posX, y: posY },
                width: nodeWidth,
                height: nodeHeight,
                metadata: {
                    content: "",
                    storageKey,
                    naturalWidth: dims.width,
                    naturalHeight: dims.height,
                    bytes: blob.size,
                    mimeType: blob.type || "image/png",
                    status: "success",
                    prompt: task.prompt,
                    model: task.modelDisplayName,
                    images: [
                        {
                            id: imageSlotId,
                            status: "success",
                            content: "",
                            storageKey,
                            naturalWidth: dims.width,
                            naturalHeight: dims.height,
                            bytes: blob.size,
                            mimeType: blob.type || "image/png",
                        },
                    ],
                    primaryImageId: imageSlotId,
                },
            };

            useCanvasStore.getState().updateProject(project.id, {
                nodes: [...project.nodes, newNode],
            });
            await useCanvasStore.getState().flush(project.id);

            return {
                route: `/canvas/${project.id}`,
                projectTitle: project.title,
            };
        },
    });
}
