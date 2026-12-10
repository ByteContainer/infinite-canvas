import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Plus, RefreshCw, Search } from "lucide-react";
import { getEnterpriseClient } from "../api/client";
import { formatHao, formatHaoDelta, parseYuanToHao } from "../api/money";
import type { LedgerEntryType, WalletLedgerEntry } from "../api/types";
import { useEnterpriseStore } from "../store/use-enterprise-store";
import {
    formatLedgerTypeLabel,
    formatShortTime,
    formatWorkspaceRoleLabel,
    makeIdempotencyKey,
} from "./page-helpers";

type LedgerFilter = "all" | "credit" | "reserve" | "settle" | "release" | "adjust";

const FILTER_TABS: Array<{ id: LedgerFilter; label: string }> = [
    { id: "all", label: "全部流水" },
    { id: "credit", label: "充值与赠送" },
    { id: "reserve", label: "预留冻结" },
    { id: "settle", label: "实际结算" },
    { id: "release", label: "退回与退款" },
    { id: "adjust", label: "人工调账" },
];

function matchFilter(entryType: LedgerEntryType, filter: LedgerFilter): boolean {
    if (filter === "all") return true;
    if (filter === "credit") return entryType === "topup" || entryType === "trial_grant";
    if (filter === "reserve") return entryType === "reserve";
    if (filter === "settle") return entryType === "settle";
    if (filter === "release") return entryType === "release" || entryType === "refund";
    return entryType === "adjust";
}

export function WalletPage() {
    const session = useEnterpriseStore((s) => s.session);
    const workspaces = useEnterpriseStore((s) => s.workspaces);
    const activeWorkspaceId = useEnterpriseStore((s) => s.activeWorkspaceId);
    const wallet = useEnterpriseStore((s) => s.wallet);
    const refreshWorkspaceData = useEnterpriseStore((s) => s.refreshWorkspaceData);

    const activeWorkspace = workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0] ?? null;
    const isAdmin = session?.user.platformRole === "platform_admin";

    const [entries, setEntries] = useState<WalletLedgerEntry[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [filter, setFilter] = useState<LedgerFilter>("all");
    const [keyword, setKeyword] = useState("");

    // 管理员人工充值表单
    const [topupOpen, setTopupOpen] = useState(false);
    const [topupYuan, setTopupYuan] = useState("200");
    const [topupNote, setTopupNote] = useState("企业人民币预算充值");
    const [topupKey, setTopupKey] = useState(() => makeIdempotencyKey("topup"));
    const [topupBusy, setTopupBusy] = useState(false);
    const [topupFeedback, setTopupFeedback] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

    const loadLedger = useCallback(async () => {
        if (!activeWorkspaceId) return;
        setLoading(true);
        setError(null);
        try {
            const list = await getEnterpriseClient().listWalletLedger(activeWorkspaceId);
            setEntries(list);
        } catch (err) {
            setError(err instanceof Error ? err.message : "加载人民币流水失败");
        } finally {
            setLoading(false);
        }
    }, [activeWorkspaceId]);

    useEffect(() => {
        void loadLedger();
    }, [loadLedger, wallet?.updatedAt]);

    const filteredEntries = useMemo(() => {
        const q = keyword.trim().toLowerCase();
        return entries.filter((entry) => {
            if (!matchFilter(entry.entryType, filter)) return false;
            if (!q) return true;
            return (
                entry.note.toLowerCase().includes(q) ||
                (entry.taskId?.toLowerCase().includes(q) ?? false) ||
                (entry.userName?.toLowerCase().includes(q) ?? false) ||
                formatLedgerTypeLabel(entry.entryType).includes(q)
            );
        });
    }, [entries, filter, keyword]);

    const handleTopup = async (event: React.FormEvent) => {
        event.preventDefault();
        if (!activeWorkspaceId || topupBusy) return;
        const amountM = parseYuanToHao(topupYuan);
        if (amountM === null || amountM <= 0) {
            setTopupFeedback({ kind: "error", text: "请输入大于 0 的人民币金额（最多 4 位小数）" });
            return;
        }
        if (!topupNote.trim()) {
            setTopupFeedback({ kind: "error", text: "请填写充值备注以便审计对账" });
            return;
        }

        setTopupBusy(true);
        setTopupFeedback(null);
        try {
            await getEnterpriseClient().topupWallet(activeWorkspaceId, {
                amountM,
                note: topupNote.trim(),
                idempotencyKey: topupKey.trim() || makeIdempotencyKey("topup"),
            });
            await refreshWorkspaceData(activeWorkspaceId);
            await loadLedger();
            setTopupFeedback({
                kind: "ok",
                text: `已为「${activeWorkspace?.name ?? "当前工作区"}」充值 ${formatHao(amountM)}`,
            });
            setTopupKey(makeIdempotencyKey("topup"));
        } catch (err) {
            setTopupFeedback({
                kind: "error",
                text: err instanceof Error ? err.message : "充值失败，请重试",
            });
        } finally {
            setTopupBusy(false);
        }
    };

    const monthlyRatio =
        wallet && wallet.monthlyCapM && wallet.monthlyCapM > 0
            ? Math.min(100, Math.round((wallet.monthlySpentM / wallet.monthlyCapM) * 100))
            : null;

    const memberRatio =
        wallet && wallet.memberMonthlyCapM && wallet.memberMonthlyCapM > 0
            ? Math.min(100, Math.round((wallet.memberMonthlySpentM / wallet.memberMonthlyCapM) * 100))
            : null;

    return (
        <div className="h-full overflow-y-auto bg-[var(--peboz-bg)] px-6 py-7 text-[var(--peboz-ink)]">
            <div className="mx-auto max-w-[1160px] space-y-6">
                {/* 页面标题区 */}
                <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--peboz-border)] pb-5">
                    <div>
                        <h1 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--peboz-ink)]">
                            钱包与账本
                        </h1>
                        <p className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-[var(--peboz-muted)]">
                            <span>{activeWorkspace?.name ?? "当前工作区"}</span>
                            <span aria-hidden="true">·</span>
                            <span>{activeWorkspace ? formatWorkspaceRoleLabel(activeWorkspace.role) : "成员"}</span>
                            <span aria-hidden="true">·</span>
                            <span>人民币「毫」整数记账（不可篡改流水）</span>
                        </p>
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => {
                                void refreshWorkspaceData();
                                void loadLedger();
                            }}
                            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--peboz-border)] bg-[var(--peboz-card)] px-3 text-xs font-medium text-[var(--peboz-ink)] transition-colors hover:border-[var(--peboz-border-strong)] whitespace-nowrap shrink-0"
                        >
                            <RefreshCw className="h-3.5 w-3.5" />
                            <span>刷新账本</span>
                        </button>
                        {isAdmin && (
                            <button
                                type="button"
                                onClick={() => {
                                    setTopupOpen((v) => !v);
                                    setTopupFeedback(null);
                                }}
                                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-[var(--peboz-ink)] px-3.5 text-xs font-medium text-[var(--peboz-ink-fg)] transition-opacity hover:opacity-90 whitespace-nowrap shrink-0"
                            >
                                <Plus className="h-3.5 w-3.5" />
                                <span>{topupOpen ? "收起充值" : "人民币充值"}</span>
                            </button>
                        )}
                    </div>
                </header>

                {/* 4 列 KPI 概览条（单层级，无卡片套卡片） */}
                <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-label="工作区余额概览">
                    <div className="rounded-xl border border-[var(--peboz-border)] bg-[var(--peboz-card)] px-4 py-4">
                        <div className="text-xs text-[var(--peboz-muted)]">可用余额</div>
                        <div
                            data-testid="wallet-available-amount"
                            className="mt-2 text-2xl font-semibold tracking-[-0.02em] text-[var(--peboz-ink)] peboz-nums"
                        >
                            {wallet ? formatHao(wallet.availableM) : "¥0"}
                        </div>
                        <div className="mt-2 text-[11px] text-[var(--peboz-muted)]">
                            可直接用于图片与视频生成
                        </div>
                    </div>

                    <div className="rounded-xl border border-[var(--peboz-border)] bg-[var(--peboz-card)] px-4 py-4">
                        <div className="text-xs text-[var(--peboz-muted)]">任务预留冻结</div>
                        <div
                            data-testid="wallet-reserved-amount"
                            className={`mt-2 text-2xl font-semibold tracking-[-0.02em] peboz-nums ${
                                wallet && wallet.reservedM > 0
                                    ? "text-[var(--peboz-warn)]"
                                    : "text-[var(--peboz-ink)]"
                            }`}
                        >
                            {wallet ? formatHao(wallet.reservedM) : "¥0"}
                        </div>
                        <div className="mt-2 text-[11px] text-[var(--peboz-muted)]">
                            任务结算后多余预留自动退回可用
                        </div>
                    </div>

                    <div className="rounded-xl border border-[var(--peboz-border)] bg-[var(--peboz-card)] px-4 py-4">
                        <div className="flex items-center justify-between text-xs text-[var(--peboz-muted)]">
                            <span>工作区本月已用</span>
                            {monthlyRatio !== null && <span className="peboz-nums">{monthlyRatio}%</span>}
                        </div>
                        <div className="mt-2 text-2xl font-semibold tracking-[-0.02em] text-[var(--peboz-ink)] peboz-nums">
                            {wallet ? formatHao(wallet.monthlySpentM) : "¥0"}
                        </div>
                        <div className="mt-2 space-y-1.5">
                            {monthlyRatio !== null && (
                                <div className="h-1 w-full overflow-hidden rounded-full bg-[var(--peboz-surface)]">
                                    <div
                                        className="h-full rounded-full bg-[var(--peboz-ink)] transition-all"
                                        style={{ width: `${monthlyRatio}%` }}
                                    />
                                </div>
                            )}
                            <div className="text-[11px] text-[var(--peboz-muted)] peboz-nums">
                                月限额：{wallet?.monthlyCapM !== null && wallet?.monthlyCapM !== undefined ? formatHao(wallet.monthlyCapM) : "不限"}
                            </div>
                        </div>
                    </div>

                    <div className="rounded-xl border border-[var(--peboz-border)] bg-[var(--peboz-card)] px-4 py-4">
                        <div className="flex items-center justify-between text-xs text-[var(--peboz-muted)]">
                            <span>个人本月已用</span>
                            {memberRatio !== null && <span className="peboz-nums">{memberRatio}%</span>}
                        </div>
                        <div className="mt-2 text-2xl font-semibold tracking-[-0.02em] text-[var(--peboz-ink)] peboz-nums">
                            {wallet ? formatHao(wallet.memberMonthlySpentM) : "¥0"}
                        </div>
                        <div className="mt-2 space-y-1.5">
                            {memberRatio !== null && (
                                <div className="h-1 w-full overflow-hidden rounded-full bg-[var(--peboz-surface)]">
                                    <div
                                        className="h-full rounded-full bg-[var(--peboz-ink)] transition-all"
                                        style={{ width: `${memberRatio}%` }}
                                    />
                                </div>
                            )}
                            <div className="text-[11px] text-[var(--peboz-muted)] peboz-nums">
                                个人月限额：
                                {wallet?.memberMonthlyCapM !== null && wallet?.memberMonthlyCapM !== undefined
                                    ? formatHao(wallet.memberMonthlyCapM)
                                    : "不限"}
                            </div>
                        </div>
                    </div>
                </section>

                {/* 管理员人工充值区（带幂等键） */}
                {isAdmin && topupOpen && (
                    <form
                        onSubmit={(e) => void handleTopup(e)}
                        className="rounded-xl border border-[var(--peboz-border-strong)] bg-[var(--peboz-card)] p-5"
                    >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                                <h2 className="text-sm font-semibold text-[var(--peboz-ink)]">
                                    为「{activeWorkspace?.name}」入账人民币
                                </h2>
                                <p className="mt-0.5 text-xs text-[var(--peboz-muted)]">
                                    充值受幂等键保护，重复提交同一幂等键不会重复入账，且同步写入审计日志。
                                </p>
                            </div>
                        </div>
                        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-12">
                            <label className="block sm:col-span-3">
                                <span className="text-xs text-[var(--peboz-muted)]">充值金额（人民币 ¥）</span>
                                <input
                                    type="text"
                                    inputMode="decimal"
                                    value={topupYuan}
                                    onChange={(e) => setTopupYuan(e.target.value)}
                                    placeholder="例如 500"
                                    className="mt-1 h-9 w-full rounded-lg border border-[var(--peboz-border)] bg-[var(--peboz-bg)] px-3 text-sm text-[var(--peboz-ink)] outline-none focus:border-[var(--peboz-ink)] peboz-nums"
                                />
                            </label>
                            <label className="block sm:col-span-5">
                                <span className="text-xs text-[var(--peboz-muted)]">入账备注</span>
                                <input
                                    type="text"
                                    value={topupNote}
                                    onChange={(e) => setTopupNote(e.target.value)}
                                    placeholder="财务对公打款 / 月度预算拨付"
                                    className="mt-1 h-9 w-full rounded-lg border border-[var(--peboz-border)] bg-[var(--peboz-bg)] px-3 text-sm text-[var(--peboz-ink)] outline-none focus:border-[var(--peboz-ink)]"
                                />
                            </label>
                            <label className="block sm:col-span-4">
                                <span className="text-xs text-[var(--peboz-muted)]">幂等键（防重复入账）</span>
                                <input
                                    type="text"
                                    value={topupKey}
                                    onChange={(e) => setTopupKey(e.target.value)}
                                    className="mt-1 h-9 w-full rounded-lg border border-[var(--peboz-border)] bg-[var(--peboz-bg)] px-3 font-mono text-xs text-[var(--peboz-muted)] outline-none focus:border-[var(--peboz-ink)]"
                                />
                            </label>
                        </div>
                        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                            <div className="text-xs">
                                {topupFeedback && (
                                    <span
                                        className={
                                            topupFeedback.kind === "ok"
                                                ? "text-[var(--peboz-ok)]"
                                                : "text-[var(--peboz-danger)]"
                                        }
                                    >
                                        {topupFeedback.text}
                                    </span>
                                )}
                            </div>
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => setTopupOpen(false)}
                                    className="h-9 cursor-pointer rounded-lg border border-[var(--peboz-border)] px-3.5 text-xs text-[var(--peboz-muted)] hover:text-[var(--peboz-ink)]"
                                >
                                    取消
                                </button>
                                <button
                                    type="submit"
                                    disabled={topupBusy}
                                    className="h-9 cursor-pointer rounded-lg bg-[var(--peboz-ink)] px-4 text-xs font-medium text-[var(--peboz-ink-fg)] hover:opacity-90 disabled:opacity-50"
                                >
                                    {topupBusy ? "入账中…" : "确认充值入账"}
                                </button>
                            </div>
                        </div>
                    </form>
                )}

                {/* 不可篡改资金流水表 */}
                <section className="space-y-3" aria-label="资金流水记录">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div
                            role="tablist"
                            aria-label="流水类型筛选"
                            className="flex flex-wrap items-center gap-1 rounded-lg bg-[var(--peboz-surface)] p-1"
                        >
                            {FILTER_TABS.map((tab) => {
                                const active = filter === tab.id;
                                return (
                                    <button
                                        key={tab.id}
                                        type="button"
                                        role="tab"
                                        aria-selected={active}
                                        onClick={() => setFilter(tab.id)}
                                        className={`cursor-pointer rounded-md px-2.5 py-1.5 text-xs transition-colors whitespace-nowrap shrink-0 ${
                                            active
                                                ? "bg-[var(--peboz-card)] font-medium text-[var(--peboz-ink)] shadow-xs"
                                                : "text-[var(--peboz-muted)] hover:text-[var(--peboz-ink)]"
                                        }`}
                                    >
                                        {tab.label}
                                    </button>
                                );
                            })}
                        </div>
                        <div className="relative w-full sm:w-64">
                            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--peboz-muted)]" />
                            <input
                                type="search"
                                value={keyword}
                                onChange={(e) => setKeyword(e.target.value)}
                                placeholder="搜索备注、任务编号或操作人…"
                                aria-label="搜索资金流水"
                                className="h-9 w-full rounded-lg border border-[var(--peboz-border)] bg-[var(--peboz-card)] pl-8 pr-3 text-xs text-[var(--peboz-ink)] outline-none placeholder:text-[var(--peboz-muted)] focus:border-[var(--peboz-ink)]"
                            />
                        </div>
                    </div>

                    {error && (
                        <div className="rounded-lg border border-[var(--peboz-danger)]/30 bg-[var(--peboz-danger)]/5 px-4 py-3 text-xs text-[var(--peboz-danger)]">
                            {error}
                        </div>
                    )}

                    <div className="overflow-x-auto rounded-xl border border-[var(--peboz-border)] bg-[var(--peboz-card)]">
                        <table className="w-full min-w-[760px] border-collapse text-left text-xs">
                            <thead>
                                <tr className="border-b border-[var(--peboz-border)] text-[11px] font-medium text-[var(--peboz-muted)]">
                                    <th className="px-4 py-3 font-medium">时间</th>
                                    <th className="px-4 py-3 font-medium">类型</th>
                                    <th className="px-4 py-3 font-medium">说明与关联单据</th>
                                    <th className="px-4 py-3 text-right font-medium">可用变动</th>
                                    <th className="px-4 py-3 text-right font-medium">预留变动</th>
                                    <th className="px-4 py-3 text-right font-medium">可用结余</th>
                                    <th className="px-4 py-3 font-medium">操作人</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--peboz-border)]">
                                {loading ? (
                                    Array.from({ length: 4 }).map((_, idx) => (
                                        <tr key={idx}>
                                            <td colSpan={7} className="px-4 py-3.5">
                                                <div className="h-4 w-full animate-pulse rounded bg-[var(--peboz-surface)]" />
                                            </td>
                                        </tr>
                                    ))
                                ) : filteredEntries.length === 0 ? (
                                    <tr>
                                        <td colSpan={7} className="px-4 py-12 text-center text-xs text-[var(--peboz-muted)]">
                                            当前筛选条件下暂无资金流水记录。
                                        </td>
                                    </tr>
                                ) : (
                                    filteredEntries.map((entry) => {
                                        const availPositive = entry.deltaAvailM > 0;
                                        const availNegative = entry.deltaAvailM < 0;
                                        return (
                                            <tr
                                                key={entry.id}
                                                className="transition-colors hover:bg-[var(--peboz-surface)]/60"
                                            >
                                                <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-[var(--peboz-muted)] peboz-nums">
                                                    {formatShortTime(entry.createdAt)}
                                                </td>
                                                <td className="whitespace-nowrap px-4 py-3 font-medium text-[var(--peboz-ink)]">
                                                    <span className="inline-flex items-center gap-1">
                                                        {availPositive ? (
                                                            <ArrowDownLeft className="h-3 w-3 text-[var(--peboz-ok)]" />
                                                        ) : availNegative ? (
                                                            <ArrowUpRight className="h-3 w-3 text-[var(--peboz-muted)]" />
                                                        ) : null}
                                                        <span>{formatLedgerTypeLabel(entry.entryType)}</span>
                                                    </span>
                                                </td>
                                                <td className="max-w-[320px] px-4 py-3 text-[var(--peboz-ink)]">
                                                    <div className="truncate">{entry.note}</div>
                                                    {entry.taskId && (
                                                        <div className="mt-0.5 font-mono text-[11px] text-[var(--peboz-muted)]">
                                                            任务 {entry.taskId}
                                                        </div>
                                                    )}
                                                </td>
                                                <td
                                                    className={`whitespace-nowrap px-4 py-3 text-right font-mono font-medium peboz-nums ${
                                                        availPositive
                                                            ? "text-[var(--peboz-ok)]"
                                                            : availNegative
                                                              ? "text-[var(--peboz-ink)]"
                                                              : "text-[var(--peboz-muted)]"
                                                    }`}
                                                >
                                                    {formatHaoDelta(entry.deltaAvailM)}
                                                </td>
                                                <td
                                                    className={`whitespace-nowrap px-4 py-3 text-right font-mono peboz-nums ${
                                                        entry.deltaResvM > 0
                                                            ? "text-[var(--peboz-warn)]"
                                                            : "text-[var(--peboz-muted)]"
                                                    }`}
                                                >
                                                    {formatHaoDelta(entry.deltaResvM)}
                                                </td>
                                                <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-[var(--peboz-ink)] peboz-nums">
                                                    {formatHao(entry.balanceAfterM)}
                                                </td>
                                                <td className="whitespace-nowrap px-4 py-3 text-[var(--peboz-muted)]">
                                                    {entry.userName ?? "系统"}
                                                </td>
                                            </tr>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>
                    </div>
                </section>
            </div>
        </div>
    );
}
