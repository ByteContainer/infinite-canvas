import React, { useEffect } from "react";
import { AlertTriangle, X } from "lucide-react";
import { formatHao } from "../api/money";
import { useEnterpriseStore } from "../store/use-enterprise-store";

/**
 * 原生生成前报价确认弹窗：
 * 由 PEBOZ ModelAdapter 在用户点击首页、创作页或画布节点「生成」时自动拉起。
 * 点击「取消」不扣款、不清空原页面提示词与参考图；点击「确认生成」扣预留并放行执行。
 */
export function QuoteConfirmDialog() {
    const pendingQuote = useEnterpriseStore((s) => s.pendingQuote);
    const submitBusy = useEnterpriseStore((s) => s.submitBusy);
    const quoteError = useEnterpriseStore((s) => s.quoteError);
    const cancelQuote = useEnterpriseStore((s) => s.cancelQuote);
    const confirmGenerate = useEnterpriseStore((s) => s.confirmGenerate);

    const open = Boolean(pendingQuote);
    const quote = pendingQuote?.quote ?? null;

    useEffect(() => {
        if (!open) return;
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape" && !submitBusy) {
                cancelQuote();
            }
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [open, submitBusy, cancelQuote]);

    if (!open || !quote) return null;

    const remainingAfterReserveM = Math.max(0, quote.availableM - quote.reservedM);

    return (
        <div
            className="fixed inset-0 z-[1200] flex items-center justify-center bg-black/35 p-4 backdrop-blur-[2px]"
            onMouseDown={(e) => {
                if (e.target === e.currentTarget && !submitBusy) {
                    cancelQuote();
                }
            }}
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="peboz-quote-title"
                data-testid="peboz-quote-dialog"
                className="w-full max-w-[440px] rounded-xl border border-[var(--peboz-border-strong)] bg-[var(--peboz-card)] p-5 text-[var(--peboz-ink)] shadow-[var(--peboz-elevated-shadow)]"
            >
                <div className="flex items-start justify-between gap-3">
                    <div>
                        <h2 id="peboz-quote-title" className="text-sm font-semibold tracking-[-0.01em]">
                            确认本次生成费用
                        </h2>
                        <p className="mt-0.5 text-[11px] text-[var(--peboz-muted)]">
                            确认后按预留上限冻结工作区额度，完成后按实际用量结算并退还差额。
                        </p>
                    </div>
                    <button
                        type="button"
                        aria-label="关闭报价弹窗"
                        disabled={submitBusy}
                        onClick={cancelQuote}
                        className="cursor-pointer rounded-md p-1 text-[var(--peboz-muted)] transition-colors hover:bg-[var(--peboz-surface)] hover:text-[var(--peboz-ink)]"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                {/* 模型与规格摘要 */}
                <div className="mt-4 space-y-2 rounded-lg border border-[var(--peboz-border)] bg-[var(--peboz-surface)]/55 p-3 text-xs">
                    <div className="flex items-baseline justify-between gap-2">
                        <span className="text-[var(--peboz-muted)]">生成模型</span>
                        <span className="font-medium text-[var(--peboz-ink)]">{quote.displayName}</span>
                    </div>
                    <div className="flex items-baseline justify-between gap-2">
                        <span className="text-[var(--peboz-muted)]">底层模型 ID</span>
                        <span className="font-mono text-[11px] text-[var(--peboz-muted)]">
                            {quote.rawModelId}
                        </span>
                    </div>
                    <div className="flex items-baseline justify-between gap-2">
                        <span className="text-[var(--peboz-muted)]">所属渠道</span>
                        <span className="text-[var(--peboz-ink)]">{quote.channelName}</span>
                    </div>
                    <div className="flex items-baseline justify-between gap-2">
                        <span className="text-[var(--peboz-muted)]">规格与输出</span>
                        <span className="peboz-nums text-[var(--peboz-ink)]">
                            {quote.aspectRatio} · {quote.width} × {quote.height} px · ×{quote.quantity}
                        </span>
                    </div>
                </div>

                {/* 金额明细 */}
                <div className="mt-4 space-y-2.5 border-t border-[var(--peboz-border)] pt-3.5 text-xs">
                    <div className="flex items-baseline justify-between">
                        <span className="text-[var(--peboz-muted)]">预估费用</span>
                        <span
                            data-testid="peboz-quote-estimated"
                            className="text-sm font-semibold text-[var(--peboz-ink)] peboz-nums"
                        >
                            {formatHao(quote.estimatedM)}
                        </span>
                    </div>
                    <div className="flex items-baseline justify-between">
                        <span className="text-[var(--peboz-muted)]">
                            预留上限（×{quote.reserveMult}）
                        </span>
                        <span
                            data-testid="peboz-quote-reserved"
                            className="font-medium text-[var(--peboz-warn)] peboz-nums"
                        >
                            {formatHao(quote.reservedM)}
                        </span>
                    </div>
                    <div className="flex items-baseline justify-between">
                        <span className="text-[var(--peboz-muted)]">工作区当前可用余额</span>
                        <span
                            data-testid="peboz-quote-available"
                            className="font-medium text-[var(--peboz-ink)] peboz-nums"
                        >
                            {formatHao(quote.availableM)}
                        </span>
                    </div>
                    <div className="flex items-baseline justify-between text-[11px] text-[var(--peboz-muted)]">
                        <span>预留后预计可用</span>
                        <span className="peboz-nums">{formatHao(remainingAfterReserveM)}</span>
                    </div>
                </div>

                {(quote.limitWarning || quoteError) && (
                    <div
                        role="alert"
                        className="mt-3.5 flex items-start gap-2 rounded-lg border border-[var(--peboz-danger)]/30 bg-[var(--peboz-danger)]/6 px-3 py-2 text-xs text-[var(--peboz-danger)]"
                    >
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>{quoteError ?? quote.limitWarning}</span>
                    </div>
                )}

                <div className="mt-5 flex items-center justify-end gap-2">
                    <button
                        type="button"
                        data-testid="peboz-quote-cancel"
                        disabled={submitBusy}
                        onClick={cancelQuote}
                        className="cursor-pointer rounded-lg border border-[var(--peboz-border-strong)] bg-[var(--peboz-card)] px-4 py-2 text-xs font-medium text-[var(--peboz-ink)] transition-colors hover:bg-[var(--peboz-surface)] disabled:opacity-50"
                    >
                        取消
                    </button>
                    <button
                        type="button"
                        data-testid="peboz-quote-confirm"
                        disabled={!quote.sufficient || submitBusy}
                        onClick={() => void confirmGenerate()}
                        className="cursor-pointer rounded-lg bg-[var(--peboz-ink)] px-4 py-2 text-xs font-medium text-[var(--peboz-ink-fg)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                        {submitBusy ? "正在扣预留..." : "确认生成"}
                    </button>
                </div>
            </div>
        </div>
    );
}
