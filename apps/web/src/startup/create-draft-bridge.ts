import { createStrictModeDraftGuard } from "@peboz/enterprise-ui";
import {
    stageCreateDraft,
    takeCreateDraft,
    type PendingCreateDraft,
} from "@workbench/services/create/draft";

const draftGuard = createStrictModeDraftGuard<PendingCreateDraft>(1500);

/**
 * 写入上游 CreateDraft，并登记短时间窗副本以防 React.StrictMode 双挂载时参考图被首次卸载中止。
 */
export function stagePebozCreateDraft(draft: PendingCreateDraft): void {
    stageCreateDraft(draft);
    draftGuard.record(draft);
}

export function hasRecentPebozDraft(): boolean {
    return draftGuard.hasRecentDraft();
}

/**
 * 在 React.StrictMode 首次模拟卸载时同步补投草稿，供紧随其后的二次挂载立即消费；
 * 若为真实离开页面（非同步重挂载），微任务阶段自动清理未消费的补投副本避免串页。
 */
export function replayPebozCreateDraftIfStrictUnmount(): void {
    const replay = draftGuard.consumeForStrictReplay();
    if (!replay) return;
    stageCreateDraft(replay);
    queueMicrotask(() => {
        const leftover = takeCreateDraft();
        if (leftover && leftover !== replay) {
            stageCreateDraft(leftover);
        }
    });
}

