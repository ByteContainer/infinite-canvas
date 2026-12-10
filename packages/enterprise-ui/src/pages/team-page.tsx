import React, { useCallback, useEffect, useState } from "react";
import { Check, Plus, Users } from "lucide-react";
import { getEnterpriseClient } from "../api/client";
import { formatHao, parseYuanToHao } from "../api/money";
import type { WorkspaceInvitation, WorkspaceMember, WorkspaceRole } from "../api/types";
import { useEnterpriseStore } from "../store/use-enterprise-store";
import { formatShortTime, formatWorkspaceRoleLabel } from "./page-helpers";
import { TeamInvitationsSection } from "./team-invitations-section";

export function TeamPage() {
    const session = useEnterpriseStore((s) => s.session);
    const workspaces = useEnterpriseStore((s) => s.workspaces);
    const activeWorkspaceId = useEnterpriseStore((s) => s.activeWorkspaceId);
    const wallet = useEnterpriseStore((s) => s.wallet);
    const selectWorkspace = useEnterpriseStore((s) => s.selectWorkspace);
    const createWorkspace = useEnterpriseStore((s) => s.createWorkspace);
    const refreshWorkspaceData = useEnterpriseStore((s) => s.refreshWorkspaceData);

    const activeWorkspace = workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0] ?? null;
    const canManage =
        session?.user.platformRole === "platform_admin" ||
        activeWorkspace?.role === "owner" ||
        activeWorkspace?.role === "admin";

    const [members, setMembers] = useState<WorkspaceMember[]>([]);
    const [invitations, setInvitations] = useState<WorkspaceInvitation[]>([]);
    const [loading, setLoading] = useState(true);
    const [feedback, setFeedback] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

    // 工作区月限额编辑
    const [wsCapInput, setWsCapInput] = useState("");
    const [wsCapBusy, setWsCapBusy] = useState(false);

    // 成员月限额草稿
    const [memberCapDrafts, setMemberCapDrafts] = useState<Record<string, string>>({});

    // 新建团队工作区
    const [createOpen, setCreateOpen] = useState(false);
    const [newWsName, setNewWsName] = useState("");
    const [newWsCap, setNewWsCap] = useState("500");
    const [createBusy, setCreateBusy] = useState(false);

    const loadTeamData = useCallback(async () => {
        if (!activeWorkspaceId) return;
        setLoading(true);
        try {
            const client = getEnterpriseClient();
            const [memberList, inviteList] = await Promise.all([
                client.listMembers(activeWorkspaceId),
                client.listInvitations(activeWorkspaceId),
            ]);
            setMembers(memberList);
            setInvitations(inviteList);
            const drafts: Record<string, string> = {};
            for (const m of memberList) {
                drafts[m.userId] = m.monthlyCapM !== null ? String(m.monthlyCapM / 10000) : "";
            }
            setMemberCapDrafts(drafts);
        } catch (err) {
            setFeedback({
                kind: "error",
                text: err instanceof Error ? err.message : "加载工作区成员失败",
            });
        } finally {
            setLoading(false);
        }
    }, [activeWorkspaceId]);

    useEffect(() => {
        void loadTeamData();
    }, [loadTeamData]);

    useEffect(() => {
        setWsCapInput(
            activeWorkspace?.monthlyCapM !== null && activeWorkspace?.monthlyCapM !== undefined
                ? String(activeWorkspace.monthlyCapM / 10000)
                : "",
        );
    }, [activeWorkspace?.id, activeWorkspace?.monthlyCapM]);

    const handleSaveWorkspaceCap = async (event: React.FormEvent) => {
        event.preventDefault();
        if (!activeWorkspaceId || !canManage) return;
        const trimmed = wsCapInput.trim();
        let monthlyCapM: number | null = null;
        if (trimmed) {
            const parsed = parseYuanToHao(trimmed);
            if (parsed === null || parsed < 0) {
                setFeedback({ kind: "error", text: "工作区月限额需为非负人民币数值，留空表示不限" });
                return;
            }
            monthlyCapM = parsed;
        }
        setWsCapBusy(true);
        setFeedback(null);
        try {
            await getEnterpriseClient().updateWorkspaceLimits(activeWorkspaceId, { monthlyCapM });
            await refreshWorkspaceData(activeWorkspaceId);
            setFeedback({
                kind: "ok",
                text:
                    monthlyCapM === null
                        ? "已取消工作区月度消费上限"
                        : `工作区月度消费上限已更新为 ${formatHao(monthlyCapM)}`,
            });
        } catch (err) {
            setFeedback({
                kind: "error",
                text: err instanceof Error ? err.message : "保存工作区限额失败",
            });
        } finally {
            setWsCapBusy(false);
        }
    };

    const handleRoleChange = async (member: WorkspaceMember, role: WorkspaceRole) => {
        if (!activeWorkspaceId || !canManage || member.role === "owner") return;
        setFeedback(null);
        try {
            await getEnterpriseClient().updateMember(activeWorkspaceId, member.userId, { role });
            await loadTeamData();
            setFeedback({
                kind: "ok",
                text: `已将 ${member.displayName} 的权限调整为「${formatWorkspaceRoleLabel(role)}」`,
            });
        } catch (err) {
            setFeedback({ kind: "error", text: err instanceof Error ? err.message : "更新角色失败" });
        }
    };

    const handleSaveMemberCap = async (member: WorkspaceMember) => {
        if (!activeWorkspaceId || !canManage) return;
        const raw = (memberCapDrafts[member.userId] ?? "").trim();
        let monthlyCapM: number | null = null;
        if (raw) {
            const parsed = parseYuanToHao(raw);
            if (parsed === null || parsed < 0) {
                setFeedback({ kind: "error", text: `成员 ${member.displayName} 的月限额格式不正确` });
                return;
            }
            monthlyCapM = parsed;
        }
        setFeedback(null);
        try {
            await getEnterpriseClient().updateMember(activeWorkspaceId, member.userId, { monthlyCapM });
            await refreshWorkspaceData(activeWorkspaceId);
            await loadTeamData();
            setFeedback({
                kind: "ok",
                text: `已更新 ${member.displayName} 的月度消费上限`,
            });
        } catch (err) {
            setFeedback({ kind: "error", text: err instanceof Error ? err.message : "保存成员限额失败" });
        }
    };

    const handleCreateInvite = async (input: {
        role: Exclude<WorkspaceRole, "owner">;
        maxUses: number;
        expiresInHours: number;
    }) => {
        if (!activeWorkspaceId || !canManage) return;
        setFeedback(null);
        try {
            await getEnterpriseClient().createInvitation(activeWorkspaceId, input);
            await loadTeamData();
            setFeedback({ kind: "ok", text: "已生成新的团队邀请链接" });
        } catch (err) {
            setFeedback({ kind: "error", text: err instanceof Error ? err.message : "生成邀请链接失败" });
        }
    };

    const handleRevokeInvite = async (inv: WorkspaceInvitation) => {
        if (!activeWorkspaceId || !canManage) return;
        setFeedback(null);
        try {
            await getEnterpriseClient().revokeInvitation(activeWorkspaceId, inv.id);
            await loadTeamData();
            setFeedback({ kind: "ok", text: "邀请链接已撤销，后续访问将立即失效" });
        } catch (err) {
            setFeedback({ kind: "error", text: err instanceof Error ? err.message : "撤销失败" });
        }
    };

    const handleCreateWorkspace = async (event: React.FormEvent) => {
        event.preventDefault();
        const trimmed = newWsName.trim();
        if (!trimmed) {
            setFeedback({ kind: "error", text: "请输入新工作区名称" });
            return;
        }
        let monthlyCapM: number | null = null;
        if (newWsCap.trim()) {
            const parsed = parseYuanToHao(newWsCap.trim());
            if (parsed === null || parsed < 0) {
                setFeedback({ kind: "error", text: "月度预算限额格式不正确" });
                return;
            }
            monthlyCapM = parsed;
        }
        setCreateBusy(true);
        setFeedback(null);
        try {
            const created = await createWorkspace({ name: trimmed, kind: "team", monthlyCapM });
            setNewWsName("");
            setCreateOpen(false);
            setFeedback({ kind: "ok", text: `已创建并切换至团队工作区「${created.name}」` });
        } catch (err) {
            setFeedback({ kind: "error", text: err instanceof Error ? err.message : "创建工作区失败" });
        } finally {
            setCreateBusy(false);
        }
    };

    return (
        <div className="h-full overflow-y-auto bg-[var(--peboz-bg)] px-6 py-7 text-[var(--peboz-ink)]">
            <div className="mx-auto max-w-[1160px] space-y-6">
                <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--peboz-border)] pb-5">
                    <div>
                        <h1 className="text-2xl font-semibold tracking-[-0.025em]">团队与工作区</h1>
                        <p className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-[var(--peboz-muted)]">
                            <span>{activeWorkspace?.name ?? "当前工作区"}</span>
                            <span aria-hidden="true">·</span>
                            <span>{activeWorkspace?.kind === "team" ? "团队工作区" : "个人工作区"}</span>
                            <span aria-hidden="true">·</span>
                            <span className="peboz-nums">{members.length} 位成员</span>
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={() => setCreateOpen((v) => !v)}
                        className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-[var(--peboz-ink)] px-3.5 text-xs font-medium text-[var(--peboz-ink-fg)] hover:opacity-90 whitespace-nowrap shrink-0"
                    >
                        <Plus className="h-3.5 w-3.5" />
                        <span>{createOpen ? "收起表单" : "新建团队工作区"}</span>
                    </button>
                </header>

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

                {/* 新建团队工作区 */}
                {createOpen && (
                    <form
                        onSubmit={(e) => void handleCreateWorkspace(e)}
                        className="rounded-xl border border-[var(--peboz-border-strong)] bg-[var(--peboz-card)] p-5"
                    >
                        <h2 className="text-sm font-semibold">新建团队工作区</h2>
                        <p className="mt-0.5 text-xs text-[var(--peboz-muted)]">
                            工作区拥有独立人民币钱包、资产隔离空间与成员角色权限。
                        </p>
                        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-12">
                            <label className="block sm:col-span-6">
                                <span className="text-xs text-[var(--peboz-muted)]">工作区名称</span>
                                <input
                                    type="text"
                                    value={newWsName}
                                    onChange={(e) => setNewWsName(e.target.value)}
                                    placeholder="例如：电商视觉一部"
                                    className="mt-1 h-9 w-full rounded-lg border border-[var(--peboz-border)] bg-[var(--peboz-bg)] px-3 text-sm outline-none focus:border-[var(--peboz-ink)]"
                                />
                            </label>
                            <label className="block sm:col-span-3">
                                <span className="text-xs text-[var(--peboz-muted)]">月度消费上限（¥，留空不限）</span>
                                <input
                                    type="text"
                                    inputMode="decimal"
                                    value={newWsCap}
                                    onChange={(e) => setNewWsCap(e.target.value)}
                                    placeholder="不限"
                                    className="mt-1 h-9 w-full rounded-lg border border-[var(--peboz-border)] bg-[var(--peboz-bg)] px-3 text-sm outline-none focus:border-[var(--peboz-ink)] peboz-nums"
                                />
                            </label>
                            <div className="flex items-end justify-end gap-2 sm:col-span-3">
                                <button
                                    type="button"
                                    onClick={() => setCreateOpen(false)}
                                    className="h-9 cursor-pointer rounded-lg border border-[var(--peboz-border)] px-3 text-xs text-[var(--peboz-muted)] hover:text-[var(--peboz-ink)]"
                                >
                                    取消
                                </button>
                                <button
                                    type="submit"
                                    disabled={createBusy}
                                    className="h-9 cursor-pointer rounded-lg bg-[var(--peboz-ink)] px-4 text-xs font-medium text-[var(--peboz-ink-fg)] hover:opacity-90 disabled:opacity-50"
                                >
                                    {createBusy ? "创建中…" : "确认创建"}
                                </button>
                            </div>
                        </div>
                    </form>
                )}

                {/* 工作区切换与月度限额 */}
                <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                    <div className="rounded-xl border border-[var(--peboz-border)] bg-[var(--peboz-card)] p-5 lg:col-span-5">
                        <div className="flex items-center justify-between">
                            <h2 className="text-sm font-semibold">我加入的工作区</h2>
                            <span className="text-xs text-[var(--peboz-muted)] peboz-nums">
                                共 {workspaces.length} 个
                            </span>
                        </div>
                        <div className="mt-3 space-y-1.5">
                            {workspaces.map((ws) => {
                                const active = ws.id === activeWorkspace?.id;
                                return (
                                    <button
                                        key={ws.id}
                                        type="button"
                                        onClick={() => void selectWorkspace(ws.id)}
                                        className={`flex w-full cursor-pointer items-center justify-between rounded-lg border px-3 py-2.5 text-left transition-colors ${
                                            active
                                                ? "border-[var(--peboz-ink)] bg-[var(--peboz-surface)]"
                                                : "border-[var(--peboz-border)] hover:border-[var(--peboz-border-strong)]"
                                        }`}
                                    >
                                        <div className="min-w-0">
                                            <div className="truncate text-xs font-medium text-[var(--peboz-ink)]">
                                                {ws.name}
                                            </div>
                                            <div className="mt-0.5 text-[11px] text-[var(--peboz-muted)]">
                                                {ws.kind === "team" ? "团队" : "个人"} · {formatWorkspaceRoleLabel(ws.role)} ·{" "}
                                                <span className="peboz-nums">{ws.memberCount} 人</span>
                                            </div>
                                        </div>
                                        {active && <Check className="h-4 w-4 shrink-0 text-[var(--peboz-ink)]" />}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <form
                        onSubmit={(e) => void handleSaveWorkspaceCap(e)}
                        className="flex flex-col justify-between rounded-xl border border-[var(--peboz-border)] bg-[var(--peboz-card)] p-5 lg:col-span-7"
                    >
                        <div>
                            <h2 className="text-sm font-semibold">工作区月度预算控制</h2>
                            <p className="mt-0.5 text-xs text-[var(--peboz-muted)]">
                                超出工作区月上限时，新的生图与生视频任务将在报价阶段被自动拦截。
                            </p>
                            <div className="mt-4 grid grid-cols-2 gap-4 border-y border-[var(--peboz-border)] py-3.5 text-xs peboz-nums">
                                <div>
                                    <div className="text-[var(--peboz-muted)]">当前可用余额</div>
                                    <div className="mt-1 text-lg font-semibold">
                                        {wallet ? formatHao(wallet.availableM) : "¥0"}
                                    </div>
                                </div>
                                <div>
                                    <div className="text-[var(--peboz-muted)]">本月已消费</div>
                                    <div className="mt-1 text-lg font-semibold">
                                        {wallet ? formatHao(wallet.monthlySpentM) : "¥0"}
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="mt-4 flex flex-wrap items-end gap-3">
                            <label className="min-w-[200px] flex-1">
                                <span className="text-xs text-[var(--peboz-muted)]">
                                    工作区月度上限（人民币 ¥，留空表示不限）
                                </span>
                                <input
                                    type="text"
                                    inputMode="decimal"
                                    disabled={!canManage}
                                    value={wsCapInput}
                                    onChange={(e) => setWsCapInput(e.target.value)}
                                    placeholder="不限"
                                    className="mt-1 h-9 w-full rounded-lg border border-[var(--peboz-border)] bg-[var(--peboz-bg)] px-3 text-sm outline-none focus:border-[var(--peboz-ink)] disabled:opacity-60 peboz-nums"
                                />
                            </label>
                            {canManage && (
                                <button
                                    type="submit"
                                    disabled={wsCapBusy}
                                    className="h-9 cursor-pointer rounded-lg bg-[var(--peboz-ink)] px-4 text-xs font-medium text-[var(--peboz-ink-fg)] hover:opacity-90 disabled:opacity-50"
                                >
                                    {wsCapBusy ? "保存中…" : "保存限额"}
                                </button>
                            )}
                        </div>
                    </form>
                </section>

                {/* 成员与个人月限额表 */}
                <section className="space-y-3" aria-label="工作区成员列表">
                    <div className="flex items-center justify-between">
                        <h2 className="flex items-center gap-2 text-sm font-semibold">
                            <Users className="h-4 w-4 text-[var(--peboz-muted)]" />
                            <span>成员与权限</span>
                        </h2>
                        <span className="text-xs text-[var(--peboz-muted)]">
                            角色决定管理权限，个人月限额可按成员单独控费
                        </span>
                    </div>

                    <div className="overflow-x-auto rounded-xl border border-[var(--peboz-border)] bg-[var(--peboz-card)]">
                        <table className="w-full min-w-[720px] border-collapse text-left text-xs">
                            <thead>
                                <tr className="border-b border-[var(--peboz-border)] text-[11px] text-[var(--peboz-muted)]">
                                    <th className="px-4 py-3 font-medium">成员</th>
                                    <th className="px-4 py-3 font-medium">角色</th>
                                    <th className="px-4 py-3 text-right font-medium">本月已用</th>
                                    <th className="px-4 py-3 font-medium">个人月限额（¥）</th>
                                    <th className="px-4 py-3 font-medium">加入时间</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--peboz-border)]">
                                {loading ? (
                                    <tr>
                                        <td colSpan={5} className="px-4 py-8 text-center text-[var(--peboz-muted)]">
                                            正在加载成员…
                                        </td>
                                    </tr>
                                ) : (
                                    members.map((member) => (
                                        <tr key={member.userId} className="hover:bg-[var(--peboz-surface)]/50">
                                            <td className="px-4 py-3">
                                                <div className="font-medium text-[var(--peboz-ink)]">{member.displayName}</div>
                                                <div className="font-mono text-[11px] text-[var(--peboz-muted)]">{member.email}</div>
                                            </td>
                                            <td className="px-4 py-3">
                                                {canManage && member.role !== "owner" ? (
                                                    <select
                                                        aria-label={`${member.displayName} 的角色`}
                                                        value={member.role}
                                                        onChange={(e) => void handleRoleChange(member, e.target.value as WorkspaceRole)}
                                                        className="h-8 rounded-md border border-[var(--peboz-border)] bg-[var(--peboz-bg)] px-2 text-xs text-[var(--peboz-ink)] outline-none focus:border-[var(--peboz-ink)]"
                                                    >
                                                        <option value="admin">管理员</option>
                                                        <option value="member">成员</option>
                                                        <option value="viewer">只读</option>
                                                    </select>
                                                ) : (
                                                    <span className="text-[var(--peboz-ink)]">{formatWorkspaceRoleLabel(member.role)}</span>
                                                )}
                                            </td>
                                            <td className="px-4 py-3 text-right font-mono peboz-nums">{formatHao(member.monthlySpentM)}</td>
                                            <td className="px-4 py-3">
                                                {canManage ? (
                                                    <div className="flex items-center gap-1.5">
                                                        <input
                                                            type="text"
                                                            inputMode="decimal"
                                                            aria-label={`${member.displayName} 的个人月限额`}
                                                            value={memberCapDrafts[member.userId] ?? ""}
                                                            onChange={(e) => setMemberCapDrafts((prev) => ({ ...prev, [member.userId]: e.target.value }))}
                                                            placeholder="不限"
                                                            className="h-8 w-24 rounded-md border border-[var(--peboz-border)] bg-[var(--peboz-bg)] px-2 text-xs outline-none focus:border-[var(--peboz-ink)] peboz-nums"
                                                        />
                                                        <button
                                                            type="button"
                                                            onClick={() => void handleSaveMemberCap(member)}
                                                            className="h-8 cursor-pointer rounded-md border border-[var(--peboz-border)] px-2.5 text-[11px] text-[var(--peboz-ink)] hover:bg-[var(--peboz-surface)]"
                                                        >
                                                            保存
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <span className="font-mono text-[var(--peboz-muted)] peboz-nums">
                                                        {member.monthlyCapM !== null ? formatHao(member.monthlyCapM) : "不限"}
                                                    </span>
                                                )}
                                            </td>
                                            <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-[var(--peboz-muted)] peboz-nums">
                                                {formatShortTime(member.joinedAt)}
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </section>

                <TeamInvitationsSection
                    invitations={invitations}
                    canManage={canManage}
                    onCreate={handleCreateInvite}
                    onRevoke={handleRevokeInvite}
                    onCopyError={(text) => setFeedback({ kind: "error", text })}
                />
            </div>
        </div>
    );
}
