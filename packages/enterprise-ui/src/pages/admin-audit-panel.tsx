import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, ArrowRight, Search } from "lucide-react";
import { getEnterpriseClient } from "../api/client";
import { formatHao } from "../api/money";
import type { AuditLogEntry } from "../api/types";
import { useEnterpriseStore } from "../store/use-enterprise-store";
import { formatAuditActionLabel, formatShortTime } from "./page-helpers";

export function AdminAuditPanel() {
    const tasks = useEnterpriseStore((s) => s.tasks);
    const [logs, setLogs] = useState<AuditLogEntry[]>([]);
    const [loading, setLoading] = useState(true);
    const [keyword, setKeyword] = useState("");

    const reconcileTasks = useMemo(
        () => tasks.filter((t) => t.status === "needs_reconcile"),
        [tasks],
    );

    const loadLogs = useCallback(async () => {
        setLoading(true);
        try {
            const list = await getEnterpriseClient().listAuditLogs(null);
            setLogs(list);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void loadLogs();
    }, [loadLogs]);

    const filteredLogs = useMemo(() => {
        const q = keyword.trim().toLowerCase();
        if (!q) return logs;
        return logs.filter(
            (log) =>
                log.action.toLowerCase().includes(q) ||
                formatAuditActionLabel(log.action).includes(q) ||
                (log.actorName?.toLowerCase().includes(q) ?? false) ||
                (log.targetId?.toLowerCase().includes(q) ?? false) ||
                JSON.stringify(log.metadata).toLowerCase().includes(q),
        );
    }, [logs, keyword]);

    return (
        <div className="space-y-6">
            {/* 待人工对账提醒队列 */}
            <section className="rounded-xl border border-[var(--peboz-border)] bg-[var(--peboz-card)] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                        <AlertTriangle
                            className={`h-4 w-4 ${
                                reconcileTasks.length > 0
                                    ? "text-[var(--peboz-warn)]"
                                    : "text-[var(--peboz-muted)]"
                            }`}
                        />
                        <h2 className="text-sm font-semibold">
                            当前工作区待人工对账（{reconcileTasks.length}）
                        </h2>
                    </div>
                    <Link
                        to="/tasks?status=needs_reconcile"
                        className="inline-flex items-center gap-1 text-xs font-medium text-[var(--peboz-ink)] hover:underline"
                    >
                        <span>前往任务中心处理</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                </div>

                {reconcileTasks.length === 0 ? (
                    <p className="mt-2 text-xs text-[var(--peboz-muted)]">
                        当前工作区没有需要人工核对的超时任务，资金预留状态正常。
                    </p>
                ) : (
                    <div className="mt-3 divide-y divide-[var(--peboz-border)] border-t border-[var(--peboz-border)]">
                        {reconcileTasks.map((task) => (
                            <div
                                key={task.id}
                                className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-xs"
                            >
                                <div className="min-w-0 flex-1">
                                    <div className="font-medium text-[var(--peboz-ink)]">
                                        {task.modelDisplayName}{" "}
                                        <span className="font-mono text-[11px] font-normal text-[var(--peboz-muted)]">
                                            {task.id}
                                        </span>
                                    </div>
                                    <div className="mt-0.5 truncate text-[11px] text-[var(--peboz-muted)]">
                                        {task.errorMessage || task.prompt}
                                    </div>
                                </div>
                                <div className="flex items-center gap-3 font-mono text-[11px] peboz-nums">
                                    <span className="text-[var(--peboz-warn)]">
                                        冻结预留 {formatHao(task.reservedM)}
                                    </span>
                                    <span className="text-[var(--peboz-muted)]">实扣 未知</span>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </section>

            {/* 不可篡改审计日志 */}
            <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h2 className="text-sm font-semibold">企业操作审计日志</h2>
                        <p className="mt-0.5 text-xs text-[var(--peboz-muted)]">
                            覆盖充值、人工对账、模型导入、定价调整、成员审批与工作区权限变更。
                        </p>
                    </div>
                    <div className="relative w-full sm:w-64">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--peboz-muted)]" />
                        <input
                            type="search"
                            value={keyword}
                            onChange={(e) => setKeyword(e.target.value)}
                            placeholder="筛选操作人、动作或目标…"
                            aria-label="筛选审计日志"
                            className="h-8 w-full rounded-lg border border-[var(--peboz-border)] bg-[var(--peboz-card)] pl-8 pr-3 text-xs outline-none focus:border-[var(--peboz-ink)]"
                        />
                    </div>
                </div>

                <div className="overflow-x-auto rounded-xl border border-[var(--peboz-border)] bg-[var(--peboz-card)]">
                    <table className="w-full min-w-[720px] border-collapse text-left text-xs">
                        <thead>
                            <tr className="border-b border-[var(--peboz-border)] text-[11px] text-[var(--peboz-muted)]">
                                <th className="px-4 py-3 font-medium">时间</th>
                                <th className="px-4 py-3 font-medium">操作人</th>
                                <th className="px-4 py-3 font-medium">审计动作</th>
                                <th className="px-4 py-3 font-medium">目标对象</th>
                                <th className="px-4 py-3 font-medium">变更参数</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--peboz-border)]">
                            {loading ? (
                                <tr>
                                    <td colSpan={5} className="px-4 py-8 text-center text-[var(--peboz-muted)]">
                                        正在加载审计日志…
                                    </td>
                                </tr>
                            ) : filteredLogs.length === 0 ? (
                                <tr>
                                    <td colSpan={5} className="px-4 py-10 text-center text-[var(--peboz-muted)]">
                                        暂无匹配的审计记录。
                                    </td>
                                </tr>
                            ) : (
                                filteredLogs.map((log) => (
                                    <tr key={log.id} className="hover:bg-[var(--peboz-surface)]/50">
                                        <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-[var(--peboz-muted)] peboz-nums">
                                            {formatShortTime(log.createdAt)}
                                        </td>
                                        <td className="whitespace-nowrap px-4 py-3 font-medium text-[var(--peboz-ink)]">
                                            {log.actorName ?? "系统"}
                                        </td>
                                        <td className="whitespace-nowrap px-4 py-3">
                                            <div>{formatAuditActionLabel(log.action)}</div>
                                            <div className="font-mono text-[10px] text-[var(--peboz-muted)]">
                                                {log.action}
                                            </div>
                                        </td>
                                        <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-[var(--peboz-muted)]">
                                            {log.targetType}
                                            {log.targetId ? ` / ${log.targetId}` : ""}
                                        </td>
                                        <td className="max-w-[320px] truncate px-4 py-3 font-mono text-[11px] text-[var(--peboz-muted)]">
                                            {JSON.stringify(log.metadata)}
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </section>
        </div>
    );
}
