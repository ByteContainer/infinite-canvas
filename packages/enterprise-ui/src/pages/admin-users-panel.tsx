import React, { useCallback, useEffect, useMemo, useState } from "react";
import { getEnterpriseClient } from "../api/client";
import type { EnterpriseUser, UserStatus } from "../api/types";
import { useEnterpriseStore } from "../store/use-enterprise-store";
import { formatShortTime, formatUserStatusLabel } from "./page-helpers";

type UserFilter = "all" | "pending" | "active" | "disabled";

export function AdminUsersPanel() {
    const currentUserId = useEnterpriseStore((s) => s.session?.user.id);
    const [users, setUsers] = useState<EnterpriseUser[]>([]);
    const [loading, setLoading] = useState(true);
    const [filter, setFilter] = useState<UserFilter>("all");
    const [busyId, setBusyId] = useState<string | null>(null);
    const [feedback, setFeedback] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

    const loadUsers = useCallback(async () => {
        setLoading(true);
        try {
            const list = await getEnterpriseClient().listUsers();
            setUsers(list);
        } catch (err) {
            setFeedback({ kind: "error", text: err instanceof Error ? err.message : "加载用户列表失败" });
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void loadUsers();
    }, [loadUsers]);

    const pendingCount = useMemo(
        () => users.filter((u) => u.status === "pending").length,
        [users],
    );

    const filteredUsers = useMemo(
        () => (filter === "all" ? users : users.filter((u) => u.status === filter)),
        [users, filter],
    );

    const handleUpdateStatus = async (user: EnterpriseUser, status: UserStatus) => {
        setBusyId(user.id);
        setFeedback(null);
        try {
            await getEnterpriseClient().updateUserStatus(user.id, status);
            await loadUsers();
            setFeedback({
                kind: "ok",
                text: `已将 ${user.displayName} 的账号状态更新为「${formatUserStatusLabel(status)}」`,
            });
        } catch (err) {
            setFeedback({ kind: "error", text: err instanceof Error ? err.message : "更新用户状态失败" });
        } finally {
            setBusyId(null);
        }
    };

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div
                    role="tablist"
                    aria-label="用户状态筛选"
                    className="flex items-center gap-1 rounded-lg bg-[var(--peboz-surface)] p-1"
                >
                    {(
                        [
                            { id: "all", label: "全部账号" },
                            { id: "pending", label: pendingCount > 0 ? `待审批 (${pendingCount})` : "待审批" },
                            { id: "active", label: "正常" },
                            { id: "disabled", label: "已停用" },
                        ] as const
                    ).map((tab) => (
                        <button
                            key={tab.id}
                            type="button"
                            role="tab"
                            aria-selected={filter === tab.id}
                            onClick={() => setFilter(tab.id)}
                            className={`cursor-pointer rounded-md px-2.5 py-1.5 text-xs transition-colors whitespace-nowrap shrink-0 ${
                                filter === tab.id
                                    ? "bg-[var(--peboz-card)] font-medium text-[var(--peboz-ink)] shadow-xs"
                                    : "text-[var(--peboz-muted)] hover:text-[var(--peboz-ink)]"
                            }`}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>
                <span className="text-xs text-[var(--peboz-muted)]">
                    新注册成员默认进入待审批状态，审批通过后自动创建个人工作区
                </span>
            </div>

            {feedback && (
                <div
                    className={`rounded-lg border px-4 py-2.5 text-xs ${
                        feedback.kind === "ok"
                            ? "border-[var(--peboz-ok)]/30 bg-[var(--peboz-ok)]/5 text-[var(--peboz-ok)]"
                            : "border-[var(--peboz-danger)]/30 bg-[var(--peboz-danger)]/5 text-[var(--peboz-danger)]"
                    }`}
                >
                    {feedback.text}
                </div>
            )}

            <div className="overflow-x-auto rounded-xl border border-[var(--peboz-border)] bg-[var(--peboz-card)]">
                <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                    <thead>
                        <tr className="border-b border-[var(--peboz-border)] text-[11px] text-[var(--peboz-muted)]">
                            <th className="px-4 py-3 font-medium">成员</th>
                            <th className="px-4 py-3 font-medium">平台角色</th>
                            <th className="px-4 py-3 font-medium">账号状态</th>
                            <th className="px-4 py-3 font-medium">申请时间</th>
                            <th className="px-4 py-3 text-right font-medium">审批与控制</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--peboz-border)]">
                        {loading ? (
                            <tr>
                                <td colSpan={5} className="px-4 py-8 text-center text-[var(--peboz-muted)]">
                                    正在加载账号列表…
                                </td>
                            </tr>
                        ) : filteredUsers.length === 0 ? (
                            <tr>
                                <td colSpan={5} className="px-4 py-10 text-center text-[var(--peboz-muted)]">
                                    当前状态下暂无账号。
                                </td>
                            </tr>
                        ) : (
                            filteredUsers.map((user) => {
                                const isSelf = user.id === currentUserId;
                                const isBusy = busyId === user.id;
                                return (
                                    <tr key={user.id} className="hover:bg-[var(--peboz-surface)]/50">
                                        <td className="px-4 py-3">
                                            <div className="font-medium text-[var(--peboz-ink)]">
                                                {user.displayName}
                                                {isSelf && (
                                                    <span className="ml-1.5 text-[11px] font-normal text-[var(--peboz-muted)]">
                                                        (当前账号)
                                                    </span>
                                                )}
                                            </div>
                                            <div className="font-mono text-[11px] text-[var(--peboz-muted)]">
                                                {user.email}
                                            </div>
                                        </td>
                                        <td className="px-4 py-3 text-[var(--peboz-muted)]">
                                            {user.platformRole === "platform_admin" ? "平台管理员" : "企业成员"}
                                        </td>
                                        <td className="px-4 py-3">
                                            <span
                                                className={
                                                    user.status === "active"
                                                        ? "text-[var(--peboz-ok)]"
                                                        : user.status === "pending"
                                                          ? "font-medium text-[var(--peboz-warn)]"
                                                          : "text-[var(--peboz-danger)]"
                                                }
                                            >
                                                {formatUserStatusLabel(user.status)}
                                            </span>
                                        </td>
                                        <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-[var(--peboz-muted)] peboz-nums">
                                            {formatShortTime(user.createdAt)}
                                        </td>
                                        <td className="whitespace-nowrap px-4 py-3 text-right">
                                            <div className="inline-flex items-center gap-2">
                                                {user.status === "pending" && (
                                                    <button
                                                        type="button"
                                                        disabled={isBusy}
                                                        onClick={() => void handleUpdateStatus(user, "active")}
                                                        className="h-7 cursor-pointer rounded-md bg-[var(--peboz-ink)] px-3 text-[11px] font-medium text-[var(--peboz-ink-fg)] hover:opacity-90 disabled:opacity-50"
                                                    >
                                                        审批通过
                                                    </button>
                                                )}
                                                {user.status === "active" && !isSelf && (
                                                    <button
                                                        type="button"
                                                        disabled={isBusy}
                                                        onClick={() => void handleUpdateStatus(user, "disabled")}
                                                        className="h-7 cursor-pointer rounded-md border border-[var(--peboz-border)] px-2.5 text-[11px] text-[var(--peboz-danger)] hover:bg-[var(--peboz-danger)]/8 disabled:opacity-50"
                                                    >
                                                        停用账号
                                                    </button>
                                                )}
                                                {user.status === "disabled" && (
                                                    <button
                                                        type="button"
                                                        disabled={isBusy}
                                                        onClick={() => void handleUpdateStatus(user, "active")}
                                                        className="h-7 cursor-pointer rounded-md border border-[var(--peboz-border-strong)] px-2.5 text-[11px] text-[var(--peboz-ink)] hover:bg-[var(--peboz-surface)] disabled:opacity-50"
                                                    >
                                                        重新启用
                                                    </button>
                                                )}
                                                {isSelf && (
                                                    <span className="text-[11px] text-[var(--peboz-muted)]">—</span>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
