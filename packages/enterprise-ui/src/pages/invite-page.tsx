import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { AlertCircle, ArrowRight, CheckCircle2, ShieldCheck, Users } from "lucide-react";
import { getEnterpriseClient } from "../api/client";
import type { InvitationPreview } from "../api/types";
import { useEnterpriseStore } from "../store/use-enterprise-store";
import { formatShortTime, formatWorkspaceRoleLabel } from "./page-helpers";

export function InvitePage() {
    const { token = "" } = useParams<{ token: string }>();
    const navigate = useNavigate();
    const session = useEnterpriseStore((s) => s.session);
    const bootstrap = useEnterpriseStore((s) => s.bootstrap);
    const selectWorkspace = useEnterpriseStore((s) => s.selectWorkspace);

    const [preview, setPreview] = useState<InvitationPreview | null>(null);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [joinedName, setJoinedName] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        setError(null);
        setJoinedName(null);
        getEnterpriseClient()
            .getInvitationByToken(token)
            .then((data) => {
                if (!cancelled) setPreview(data);
            })
            .catch((err) => {
                if (!cancelled) {
                    setPreview(null);
                    setError(err instanceof Error ? err.message : "邀请链接无效或已过期");
                }
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, [token]);

    const handleAccept = async () => {
        if (!preview) return;
        setBusy(true);
        setError(null);
        try {
            const result = await getEnterpriseClient().acceptInvitation(preview.token);
            await bootstrap();
            await selectWorkspace(result.workspace.id);
            setJoinedName(result.workspace.name);
            window.setTimeout(() => {
                navigate("/team", { replace: true });
            }, 350);
        } catch (err) {
            setError(err instanceof Error ? err.message : "接受邀请失败，请稍后重试");
        } finally {
            setBusy(false);
        }
    };

    const handleEnterExisting = async () => {
        if (!preview) return;
        setBusy(true);
        try {
            await selectWorkspace(preview.workspaceId);
            navigate("/", { replace: true });
        } finally {
            setBusy(false);
        }
    };

    const statusDescription =
        preview?.status === "revoked"
            ? "该邀请链接已被工作区管理员撤销，无法继续使用。"
            : preview?.status === "expired"
              ? "该邀请链接已超过有效期，请联系管理员重新生成。"
              : preview?.status === "exhausted"
                ? "该邀请链接已达到最大使用次数上限。"
                : null;

    return (
        <div className="flex h-full overflow-y-auto bg-[var(--peboz-bg)] px-6 py-12 text-[var(--peboz-ink)]">
            <div className="mx-auto my-auto w-full max-w-[460px]">
                <div
                    data-testid="peboz-invite-card"
                    className="rounded-xl border border-[var(--peboz-border)] bg-[var(--peboz-card)] p-7 shadow-[var(--peboz-elevated-shadow)]"
                >
                    <div className="flex items-center gap-2 text-xs text-[var(--peboz-muted)]">
                        <Users className="h-3.5 w-3.5" />
                        <span>工作区协作邀请</span>
                    </div>

                    {loading ? (
                        <div className="py-10 text-center text-xs text-[var(--peboz-muted)]">
                            正在核验邀请链接…
                        </div>
                    ) : !preview ? (
                        <div className="mt-5 space-y-5">
                            <div className="flex items-start gap-3 rounded-lg border border-[var(--peboz-danger)]/25 bg-[var(--peboz-danger)]/5 p-4 text-xs text-[var(--peboz-danger)]">
                                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                                <div className="space-y-1">
                                    <div className="font-medium">无法识别此邀请链接</div>
                                    <p className="text-[var(--peboz-muted)]">{error}</p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => navigate("/", { replace: true })}
                                className="flex h-9 w-full cursor-pointer items-center justify-center rounded-lg border border-[var(--peboz-border-strong)] bg-[var(--peboz-bg)] text-xs font-medium text-[var(--peboz-ink)] transition-colors hover:bg-[var(--peboz-surface)]"
                            >
                                返回工作台首页
                            </button>
                        </div>
                    ) : (
                        <div className="mt-4 space-y-6">
                            <div>
                                <h1 className="text-xl font-semibold tracking-[-0.025em] text-[var(--peboz-ink)]">
                                    加入「{preview.workspaceName}」
                                </h1>
                                <p className="mt-1.5 text-xs leading-relaxed text-[var(--peboz-muted)]">
                                    {preview.inviterName} 邀请你以{" "}
                                    <span className="font-medium text-[var(--peboz-ink)]">
                                        {formatWorkspaceRoleLabel(preview.role)}
                                    </span>{" "}
                                    身份加入该{preview.workspaceKind === "team" ? "团队" : "个人"}工作区，共享企业托管模型与人民币预算池。
                                </p>
                            </div>

                            <div className="space-y-2 rounded-lg border border-[var(--peboz-border)] bg-[var(--peboz-surface)] p-4 text-xs">
                                <div className="flex items-center justify-between">
                                    <span className="text-[var(--peboz-muted)]">当前登录账号</span>
                                    <span className="font-medium text-[var(--peboz-ink)]">
                                        {session?.user.displayName} · {session?.user.email}
                                    </span>
                                </div>
                                <div className="flex items-center justify-between">
                                    <span className="text-[var(--peboz-muted)]">分配角色</span>
                                    <span className="font-medium text-[var(--peboz-ink)]">
                                        {formatWorkspaceRoleLabel(preview.role)}
                                    </span>
                                </div>
                                <div className="flex items-center justify-between">
                                    <span className="text-[var(--peboz-muted)]">有效期至</span>
                                    <span className="font-mono text-[11px] text-[var(--peboz-ink)] peboz-nums">
                                        {formatShortTime(preview.expiresAt)}
                                    </span>
                                </div>
                                <div className="flex items-center justify-between">
                                    <span className="text-[var(--peboz-muted)]">已使用次数</span>
                                    <span className="font-mono text-[11px] text-[var(--peboz-ink)] peboz-nums">
                                        {preview.usedCount} / {preview.maxUses}
                                    </span>
                                </div>
                            </div>

                            {joinedName && (
                                <div className="flex items-center gap-2 rounded-lg border border-[var(--peboz-ok)]/30 bg-[var(--peboz-ok)]/5 px-3.5 py-2.5 text-xs text-[var(--peboz-ok)]">
                                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                                    <span>已加入「{joinedName}」，正在进入工作区…</span>
                                </div>
                            )}

                            {error && (
                                <div
                                    role="alert"
                                    className="rounded-lg border border-[var(--peboz-danger)]/30 bg-[var(--peboz-danger)]/5 px-3.5 py-2.5 text-xs text-[var(--peboz-danger)]"
                                >
                                    {error}
                                </div>
                            )}

                            {preview.alreadyMember ? (
                                <div className="space-y-3">
                                    <div className="flex items-center gap-2 text-xs text-[var(--peboz-ok)]">
                                        <ShieldCheck className="h-4 w-4 shrink-0" />
                                        <span>你已是该工作区成员，可直接切换进入。</span>
                                    </div>
                                    <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() => void handleEnterExisting()}
                                        className="flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[var(--peboz-ink)] text-xs font-medium text-[var(--peboz-ink-fg)] transition-opacity hover:opacity-90 disabled:opacity-50"
                                    >
                                        <span>切换到「{preview.workspaceName}」</span>
                                        <ArrowRight className="h-3.5 w-3.5" />
                                    </button>
                                </div>
                            ) : statusDescription ? (
                                <div className="space-y-3">
                                    <div className="flex items-start gap-2 rounded-lg bg-[var(--peboz-surface)] px-3.5 py-2.5 text-xs text-[var(--peboz-warn)]">
                                        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                                        <span>{statusDescription}</span>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => navigate("/", { replace: true })}
                                        className="flex h-9 w-full cursor-pointer items-center justify-center rounded-lg border border-[var(--peboz-border-strong)] bg-[var(--peboz-bg)] text-xs font-medium text-[var(--peboz-ink)] hover:bg-[var(--peboz-surface)]"
                                    >
                                        返回工作台首页
                                    </button>
                                </div>
                            ) : (
                                <div className="flex items-center gap-2.5">
                                    <button
                                        type="button"
                                        onClick={() => navigate("/", { replace: true })}
                                        className="h-10 flex-1 cursor-pointer rounded-lg border border-[var(--peboz-border-strong)] bg-[var(--peboz-bg)] text-xs font-medium text-[var(--peboz-ink)] transition-colors hover:bg-[var(--peboz-surface)]"
                                    >
                                        暂不加入
                                    </button>
                                    <button
                                        type="button"
                                        disabled={busy || Boolean(joinedName)}
                                        onClick={() => void handleAccept()}
                                        className="flex h-10 flex-[2] cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[var(--peboz-ink)] text-xs font-medium text-[var(--peboz-ink-fg)] transition-opacity hover:opacity-90 disabled:opacity-50"
                                    >
                                        <span>{busy ? "正在加入…" : "接受邀请并加入工作区"}</span>
                                        <ArrowRight className="h-3.5 w-3.5" />
                                    </button>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
