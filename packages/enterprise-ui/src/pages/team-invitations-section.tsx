import React, { useState } from "react";
import { Check, Copy, Link2, Trash2 } from "lucide-react";
import type { WorkspaceInvitation, WorkspaceRole } from "../api/types";
import { formatShortTime, formatWorkspaceRoleLabel } from "./page-helpers";

interface TeamInvitationsSectionProps {
    invitations: WorkspaceInvitation[];
    canManage: boolean;
    onCreate: (input: {
        role: Exclude<WorkspaceRole, "owner">;
        maxUses: number;
        expiresInHours: number;
    }) => Promise<void>;
    onRevoke: (inv: WorkspaceInvitation) => Promise<void>;
    onCopyError: (message: string) => void;
}

export function TeamInvitationsSection({
    invitations,
    canManage,
    onCreate,
    onRevoke,
    onCopyError,
}: TeamInvitationsSectionProps) {
    const [inviteRole, setInviteRole] = useState<Exclude<WorkspaceRole, "owner">>("member");
    const [inviteMaxUses, setInviteMaxUses] = useState("5");
    const [inviteHours, setInviteHours] = useState("72");
    const [inviteBusy, setInviteBusy] = useState(false);
    const [copiedId, setCopiedId] = useState<string | null>(null);

    const handleSubmit = async (event: React.FormEvent) => {
        event.preventDefault();
        if (!canManage || inviteBusy) return;
        setInviteBusy(true);
        try {
            await onCreate({
                role: inviteRole,
                maxUses: Math.max(1, Number(inviteMaxUses) || 5),
                expiresInHours: Math.max(1, Number(inviteHours) || 72),
            });
        } finally {
            setInviteBusy(false);
        }
    };

    const handleCopy = async (inv: WorkspaceInvitation) => {
        try {
            await navigator.clipboard.writeText(inv.inviteUrl);
            setCopiedId(inv.id);
            setTimeout(() => setCopiedId((cur) => (cur === inv.id ? null : cur)), 1800);
        } catch {
            onCopyError("浏览器限制自动复制，请手动选择链接复制");
        }
    };

    return (
        <section className="space-y-3" aria-label="邀请链接管理">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
                <Link2 className="h-4 w-4 text-[var(--peboz-muted)]" />
                <span>邀请链接</span>
            </h2>

            {canManage && (
                <form
                    onSubmit={(e) => void handleSubmit(e)}
                    className="flex flex-wrap items-end gap-3 rounded-xl border border-[var(--peboz-border)] bg-[var(--peboz-card)] p-4"
                >
                    <label className="w-32">
                        <span className="text-[11px] text-[var(--peboz-muted)]">默认角色</span>
                        <select
                            value={inviteRole}
                            onChange={(e) =>
                                setInviteRole(e.target.value as Exclude<WorkspaceRole, "owner">)
                            }
                            className="mt-1 h-8 w-full rounded-md border border-[var(--peboz-border)] bg-[var(--peboz-bg)] px-2 text-xs outline-none"
                        >
                            <option value="member">成员</option>
                            <option value="admin">管理员</option>
                            <option value="viewer">只读</option>
                        </select>
                    </label>
                    <label className="w-28">
                        <span className="text-[11px] text-[var(--peboz-muted)]">最大使用次数</span>
                        <input
                            type="number"
                            min={1}
                            max={100}
                            value={inviteMaxUses}
                            onChange={(e) => setInviteMaxUses(e.target.value)}
                            className="mt-1 h-8 w-full rounded-md border border-[var(--peboz-border)] bg-[var(--peboz-bg)] px-2 text-xs outline-none peboz-nums"
                        />
                    </label>
                    <label className="w-28">
                        <span className="text-[11px] text-[var(--peboz-muted)]">有效期（小时）</span>
                        <input
                            type="number"
                            min={1}
                            max={720}
                            value={inviteHours}
                            onChange={(e) => setInviteHours(e.target.value)}
                            className="mt-1 h-8 w-full rounded-md border border-[var(--peboz-border)] bg-[var(--peboz-bg)] px-2 text-xs outline-none peboz-nums"
                        />
                    </label>
                    <button
                        type="submit"
                        disabled={inviteBusy}
                        className="h-8 cursor-pointer rounded-md bg-[var(--peboz-ink)] px-3.5 text-xs font-medium text-[var(--peboz-ink-fg)] hover:opacity-90 disabled:opacity-50"
                    >
                        {inviteBusy ? "生成中…" : "生成邀请链接"}
                    </button>
                </form>
            )}

            <div className="divide-y divide-[var(--peboz-border)] rounded-xl border border-[var(--peboz-border)] bg-[var(--peboz-card)]">
                {invitations.length === 0 ? (
                    <div className="px-4 py-8 text-center text-xs text-[var(--peboz-muted)]">
                        暂无邀请链接。生成链接后可发给已审批的企业成员加入本工作区。
                    </div>
                ) : (
                    invitations.map((inv) => {
                        const revoked = Boolean(inv.revokedAt);
                        return (
                            <div
                                key={inv.id}
                                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
                            >
                                <div className="min-w-0 flex-1">
                                    <div className="truncate font-mono text-[11px] text-[var(--peboz-ink)]">
                                        {inv.inviteUrl}
                                    </div>
                                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[var(--peboz-muted)] peboz-nums">
                                        <span>角色：{formatWorkspaceRoleLabel(inv.role)}</span>
                                        <span aria-hidden="true">·</span>
                                        <span>
                                            已用 {inv.usedCount} / {inv.maxUses}
                                        </span>
                                        <span aria-hidden="true">·</span>
                                        <span>有效期至 {formatShortTime(inv.expiresAt)}</span>
                                        {revoked && (
                                            <>
                                                <span aria-hidden="true">·</span>
                                                <span className="text-[var(--peboz-danger)]">已撤销</span>
                                            </>
                                        )}
                                    </div>
                                </div>
                                <div className="flex items-center gap-1.5">
                                    {!revoked && (
                                        <button
                                            type="button"
                                            onClick={() => void handleCopy(inv)}
                                            className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-md border border-[var(--peboz-border)] px-2.5 text-xs text-[var(--peboz-ink)] hover:bg-[var(--peboz-surface)]"
                                        >
                                            {copiedId === inv.id ? (
                                                <>
                                                    <Check className="h-3.5 w-3.5 text-[var(--peboz-ok)]" />
                                                    <span>已复制</span>
                                                </>
                                            ) : (
                                                <>
                                                    <Copy className="h-3.5 w-3.5" />
                                                    <span>复制链接</span>
                                                </>
                                            )}
                                        </button>
                                    )}
                                    {canManage && !revoked && (
                                        <button
                                            type="button"
                                            onClick={() => void onRevoke(inv)}
                                            className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-md px-2.5 text-xs text-[var(--peboz-danger)] hover:bg-[var(--peboz-danger)]/8"
                                        >
                                            <Trash2 className="h-3.5 w-3.5" />
                                            <span>撤销</span>
                                        </button>
                                    )}
                                </div>
                            </div>
                        );
                    })
                )}
            </div>
        </section>
    );
}
