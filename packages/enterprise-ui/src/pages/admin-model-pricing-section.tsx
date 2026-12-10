import React from "react";
import { Save } from "lucide-react";
import { formatHao, parseYuanToHao } from "../api/money";
import type { EnterpriseModel } from "../api/types";
import { formatModalityLabel } from "./page-helpers";

export interface PriceRowDraft {
    specKey: string;
    label: string;
    yuan: string;
    reserveMult: string;
}

interface AdminModelPricingSectionProps {
    models: EnterpriseModel[];
    priceDrafts: Record<string, PriceRowDraft[]>;
    savingModelId: string | null;
    onChangeDraft: (modelId: string, index: number, patch: Partial<PriceRowDraft>) => void;
    onSave: (model: EnterpriseModel) => void;
}

export function AdminModelPricingSection({
    models,
    priceDrafts,
    savingModelId,
    onChangeDraft,
    onSave,
}: AdminModelPricingSectionProps) {
    return (
        <section className="space-y-3">
            <div>
                <h2 className="text-sm font-semibold">已导入模型与人民币定价</h2>
                <p className="mt-0.5 text-xs text-[var(--peboz-muted)]">
                    单价按人民币（元）填写并自动换算为「毫」整数；生成时按「单价 × 预留倍率」冻结，结算多退。
                </p>
            </div>

            <div className="space-y-3">
                {models.map((model) => {
                    const rows = priceDrafts[model.id] ?? [];
                    return (
                        <div
                            key={model.id}
                            className="rounded-xl border border-[var(--peboz-border)] bg-[var(--peboz-card)] p-4"
                        >
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--peboz-border)] pb-3">
                                <div className="flex flex-wrap items-center gap-2 text-xs">
                                    <span className="text-sm font-semibold text-[var(--peboz-ink)]">
                                        {model.displayName}
                                    </span>
                                    <span className="font-mono text-[11px] text-[var(--peboz-muted)]">
                                        {model.rawModelId}
                                    </span>
                                    <span aria-hidden="true" className="text-[var(--peboz-muted)]">
                                        ·
                                    </span>
                                    <span className="text-[var(--peboz-muted)]">
                                        {model.channelName} · {formatModalityLabel(model.modality)}
                                    </span>
                                </div>
                                <button
                                    type="button"
                                    disabled={savingModelId === model.id}
                                    onClick={() => onSave(model)}
                                    className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-[var(--peboz-border-strong)] px-3 text-xs font-medium text-[var(--peboz-ink)] hover:bg-[var(--peboz-surface)] disabled:opacity-50"
                                >
                                    <Save className="h-3.5 w-3.5" />
                                    <span>{savingModelId === model.id ? "保存中…" : "保存定价"}</span>
                                </button>
                            </div>

                            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                                {rows.map((row, idx) => {
                                    const previewHao = parseYuanToHao(row.yuan);
                                    return (
                                        <div
                                            key={row.specKey}
                                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[var(--peboz-bg)] px-3 py-2 text-xs"
                                        >
                                            <div className="min-w-0">
                                                <div className="font-medium text-[var(--peboz-ink)]">
                                                    {row.label}
                                                </div>
                                                <div className="font-mono text-[11px] text-[var(--peboz-muted)] peboz-nums">
                                                    {row.specKey} ·{" "}
                                                    {previewHao !== null ? formatHao(previewHao) : "格式有误"}
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <label className="flex items-center gap-1 text-[11px] text-[var(--peboz-muted)]">
                                                    <span>¥</span>
                                                    <input
                                                        type="text"
                                                        inputMode="decimal"
                                                        aria-label={`${model.displayName} ${row.label} 单价`}
                                                        value={row.yuan}
                                                        onChange={(e) =>
                                                            onChangeDraft(model.id, idx, { yuan: e.target.value })
                                                        }
                                                        className="h-7 w-16 rounded border border-[var(--peboz-border)] bg-[var(--peboz-card)] px-2 text-xs text-[var(--peboz-ink)] outline-none focus:border-[var(--peboz-ink)] peboz-nums"
                                                    />
                                                </label>
                                                <label className="flex items-center gap-1 text-[11px] text-[var(--peboz-muted)]">
                                                    <span>倍率</span>
                                                    <input
                                                        type="text"
                                                        inputMode="decimal"
                                                        aria-label={`${model.displayName} ${row.label} 预留倍率`}
                                                        value={row.reserveMult}
                                                        onChange={(e) =>
                                                            onChangeDraft(model.id, idx, {
                                                                reserveMult: e.target.value,
                                                            })
                                                        }
                                                        className="h-7 w-14 rounded border border-[var(--peboz-border)] bg-[var(--peboz-card)] px-2 text-xs text-[var(--peboz-ink)] outline-none focus:border-[var(--peboz-ink)] peboz-nums"
                                                    />
                                                </label>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    );
                })}
            </div>
        </section>
    );
}
