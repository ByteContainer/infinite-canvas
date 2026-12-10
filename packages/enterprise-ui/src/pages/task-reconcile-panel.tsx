import React from "react";
import { formatHao } from "../api/money";
import type { EnterpriseTask } from "../api/types";

export interface TaskReconcilePanelProps {
    task: EnterpriseTask;
    reconcileYuan: string;
    reconcileNote: string;
    isBusy: boolean;
    onChangeYuan: (value: string) => void;
    onChangeNote: (value: string) => void;
    onRefund: () => void;
    onSettle: () => void;
}

export function TaskReconcilePanel({
    task,
    reconcileYuan,
    reconcileNote,
    isBusy,
    onChangeYuan,
    onChangeNote,
    onRefund,
    onSettle,
}: TaskReconcilePanelProps) {
    return (
        <div className="mt-3 rounded-lg border border-[var(--peboz-border-strong)] bg-[var(--peboz-bg)] p-3.5">
            <div className="text-xs font-medium text-[var(--peboz-ink)]">
                人工对账处理 · 冻结预留 {formatHao(task.reservedM)}
            </div>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-12">
                <label className="block sm:col-span-3">
                    <span className="text-[11px] text-[var(--peboz-muted)]">
                        实扣金额（人民币 ¥，支持 0）
                    </span>
                    <input
                        type="text"
                        inputMode="decimal"
                        value={reconcileYuan}
                        onChange={(e) => onChangeYuan(e.target.value)}
                        className="mt-1 h-8 w-full rounded-md border border-[var(--peboz-border)] bg-[var(--peboz-card)] px-2.5 text-xs text-[var(--peboz-ink)] outline-none focus:border-[var(--peboz-ink)] peboz-nums"
                    />
                </label>
                <label className="block sm:col-span-5">
                    <span className="text-[11px] text-[var(--peboz-muted)]">对账说明</span>
                    <input
                        type="text"
                        value={reconcileNote}
                        onChange={(e) => onChangeNote(e.target.value)}
                        className="mt-1 h-8 w-full rounded-md border border-[var(--peboz-border)] bg-[var(--peboz-card)] px-2.5 text-xs text-[var(--peboz-ink)] outline-none focus:border-[var(--peboz-ink)]"
                    />
                </label>
                <div className="flex items-end justify-end gap-2 sm:col-span-4">
                    <button
                        type="button"
                        disabled={isBusy}
                        onClick={onRefund}
                        className="h-8 cursor-pointer rounded-md border border-[var(--peboz-border-strong)] px-3 text-xs text-[var(--peboz-ink)] hover:bg-[var(--peboz-surface)] disabled:opacity-50"
                    >
                        全额退款
                    </button>
                    <button
                        type="button"
                        disabled={isBusy}
                        onClick={onSettle}
                        className="h-8 cursor-pointer rounded-md bg-[var(--peboz-ink)] px-3 text-xs font-medium text-[var(--peboz-ink-fg)] hover:opacity-90 disabled:opacity-50"
                    >
                        {isBusy ? "处理中…" : "按实扣结算"}
                    </button>
                </div>
            </div>
        </div>
    );
}
