import type { EnterpriseTask } from "../api/types";

/**
 * 宿主应用注入的跨页协作桥接接口：
 * 让 enterprise-ui 的任务中心无需直接依赖 workbench 内部 store，即可实现
 * 「作为参考继续（带入参考图+提示词直达创作页）」与「加入当前画布（直接落盘图像节点）」。
 */
export interface PebozTaskBridge {
    continueTaskInCreate(task: EnterpriseTask): Promise<string>;
    addTaskToCanvas(task: EnterpriseTask): Promise<{ route: string; projectTitle: string }>;
}

let activeBridge: PebozTaskBridge | null = null;

export function registerPebozTaskBridge(bridge: PebozTaskBridge): void {
    activeBridge = bridge;
}

export function getPebozTaskBridge(): PebozTaskBridge | null {
    return activeBridge;
}
