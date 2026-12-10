import React from "react";
import { ExternalLink, X } from "lucide-react";
import { formatHao } from "../api/money";
import type { EnterpriseTask } from "../api/types";
import { formatTaskStatusLabel, getTaskStatusToneClass } from "./page-helpers";

interface TaskDetailModalProps {
    task: EnterpriseTask | null;
    onClose: () => void;
    onContinueAsReference: (task: EnterpriseTask) => void;
}

export function TaskDetailModal({ task, onClose, onContinueAsReference }: TaskDetailModalProps) {
    if (!task) return null;

    return (
        <div
            role="dialog"
            aria-modal="true"
            aria-label="原任务详情"
            className="fixed inset-0 z-[1200] flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
            onClick={onClose}
        >
            <div
                className="w-full max-w-[560px] rounded-2xl border border-[var(--peboz-border)] bg-[var(--peboz-card)] p-6 text-[var(--peboz-ink)] shadow-2xl"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="flex items-start justify-between gap-3">
                    <div>
                        <h2 className="text-base font-semibold tracking-[-0.02em]">
                            {task.modelDisplayName}
                        </h2>
                        <p className="mt-0.5 font-mono text-[11px] text-[var(--peboz-muted)]">
                            {task.id} · {task.rawModelId}
                        </p>
                    </div>
                    <button
                        type="button"
                        aria-label="关闭详情"
                        onClick={onClose}
                        className="grid size-8 cursor-pointer place-items-center rounded-lg text-[var(--peboz-muted)] hover:bg-[var(--peboz-surface)] hover:text-[var(--peboz-ink)]"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                <div className="mt-4 space-y-3 text-xs">
                    <div className="rounded-lg border border-[var(--peboz-border)] bg-[var(--peboz-bg)] p-3">
                        <div className="text-[11px] text-[var(--peboz-muted)]">提示词</div>
                        <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-[var(--peboz-ink)]">
                            {task.prompt || "（无提示词）"}
                        </p>
                    </div>

                    <dl className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg border border-[var(--peboz-border)] p-3 peboz-nums">
                        <div className="flex justify-between">
                            <dt className="text-[var(--peboz-muted)]">状态</dt>
                            <dd className={getTaskStatusToneClass(task.status)}>
                                {formatTaskStatusLabel(task.status)}
                            </dd>
                        </div>
                        <div className="flex justify-between">
                            <dt className="text-[var(--peboz-muted)]">规格比例</dt>
                            <dd className="font-mono">
                                {task.aspectRatio} · {task.width}×{task.height}
                            </dd>
                        </div>
                        <div className="flex justify-between">
                            <dt className="text-[var(--peboz-muted)]">预估费用</dt>
                            <dd className="font-mono">{formatHao(task.estimatedM)}</dd>
                        </div>
                        <div className="flex justify-between">
                            <dt className="text-[var(--peboz-muted)]">预留冻结</dt>
                            <dd className="font-mono">{formatHao(task.reservedM)}</dd>
                        </div>
                        <div className="flex justify-between">
                            <dt className="text-[var(--peboz-muted)]">实扣费用</dt>
                            <dd className="font-mono font-medium">
                                {task.chargedM === null ? "未知" : formatHao(task.chargedM)}
                            </dd>
                        </div>
                        <div className="flex justify-between">
                            <dt className="text-[var(--peboz-muted)]">退回金额</dt>
                            <dd className="font-mono text-[var(--peboz-ok)]">
                                {formatHao(task.releasedM)}
                            </dd>
                        </div>
                        <div className="flex justify-between">
                            <dt className="text-[var(--peboz-muted)]">发起人</dt>
                            <dd>{task.userName}</dd>
                        </div>
                        <div className="flex justify-between">
                            <dt className="text-[var(--peboz-muted)]">上游单号</dt>
                            <dd className="font-mono text-[var(--peboz-muted)]">
                                {task.providerJobId ?? "—"}
                            </dd>
                        </div>
                    </dl>
                </div>

                <div className="mt-5 flex justify-end gap-2">
                    <button
                        type="button"
                        onClick={() => {
                            onClose();
                            onContinueAsReference(task);
                        }}
                        className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--peboz-border)] px-3.5 text-xs text-[var(--peboz-ink)] hover:bg-[var(--peboz-surface)]"
                    >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>作为参考继续</span>
                    </button>
                    <button
                        type="button"
                        onClick={onClose}
                        className="h-9 cursor-pointer rounded-lg bg-[var(--peboz-ink)] px-4 text-xs font-medium text-[var(--peboz-ink-fg)] hover:opacity-90"
                    >
                        完成
                    </button>
                </div>
            </div>
        </div>
    );
}
