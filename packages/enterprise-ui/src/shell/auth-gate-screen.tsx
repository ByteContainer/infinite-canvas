import React, { useEffect, useState } from "react";
import { ArrowRight, CheckCircle2, KeyRound, Lock, ShieldCheck, UserPlus, Users } from "lucide-react";
import { getEnterpriseClient } from "../api/client";
import type { InvitationPreview } from "../api/types";
import { formatWorkspaceRoleLabel } from "../pages/page-helpers";
import { useEnterpriseStore } from "../store/use-enterprise-store";

type AuthTab = "login" | "register" | "setup";

export function AuthGateScreen() {
    const initialized = useEnterpriseStore((s) => s.initialized);
    const bootstrap = useEnterpriseStore((s) => s.bootstrap);
    const client = getEnterpriseClient();

    const [tab, setTab] = useState<AuthTab>(initialized ? "login" : "setup");
    const [email, setEmail] = useState("admin@peboz.studio");
    const [password, setPassword] = useState("peboz-demo-2026");
    const [displayName, setDisplayName] = useState("");
    const [setupCode, setSetupCode] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [pendingSubmission, setPendingSubmission] = useState<{
        email: string;
        displayName: string;
        message: string;
    } | null>(null);
    const [invitePreview, setInvitePreview] = useState<InvitationPreview | null>(null);

    useEffect(() => {
        if (!initialized) {
            setTab("setup");
        }
    }, [initialized]);

    useEffect(() => {
        if (typeof window === "undefined") return;
        const match = window.location.pathname.match(/^\/invite\/([^/]+)/);
        if (!match) {
            setInvitePreview(null);
            return;
        }
        const token = decodeURIComponent(match[1]);
        let cancelled = false;
        client
            .getInvitationByToken(token)
            .then((preview) => {
                if (!cancelled) setInvitePreview(preview);
            })
            .catch(() => {
                if (!cancelled) setInvitePreview(null);
            });
        return () => {
            cancelled = true;
        };
    }, [client]);

    const switchTab = (next: AuthTab) => {
        setTab(next);
        setError(null);
        setPendingSubmission(null);
        if (next === "login" && !email) {
            setEmail("admin@peboz.studio");
        }
        if (next === "register") {
            setEmail("");
            setPassword("");
            setDisplayName("");
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        setBusy(true);
        try {
            if (tab === "login") {
                if (!email.trim() || !password.trim()) {
                    throw new Error("请输入企业邮箱与密码");
                }
                await client.login({ email: email.trim(), password });
                await bootstrap();
            } else if (tab === "register") {
                if (!displayName.trim() || !email.trim() || password.length < 6) {
                    throw new Error("请填写姓名、有效邮箱，且密码不少于 6 位");
                }
                const res = await client.register({
                    email: email.trim(),
                    displayName: displayName.trim(),
                    password,
                });
                setPendingSubmission({
                    email: res.user.email,
                    displayName: res.user.displayName,
                    message: res.message,
                });
            } else {
                if (!setupCode.trim() || !email.trim() || !displayName.trim() || password.length < 6) {
                    throw new Error("请完整填写初始化口令、管理员姓名、邮箱与密码（至少 6 位）");
                }
                await client.setupInitialAdmin({
                    setupCode: setupCode.trim(),
                    email: email.trim(),
                    displayName: displayName.trim(),
                    password,
                });
                await bootstrap();
            }
        } catch (err) {
            setError(err instanceof Error ? err.message : "操作失败，请稍后重试");
        } finally {
            setBusy(false);
        }
    };

    const fillDemoAccount = (demoEmail: string) => {
        setTab("login");
        setPendingSubmission(null);
        setError(null);
        setEmail(demoEmail);
        setPassword("peboz-demo-2026");
    };

    return (
        <div className="flex min-h-dvh flex-col bg-[var(--peboz-bg)] text-[var(--peboz-ink)]">
            <header className="flex h-12 items-center justify-between border-b border-[var(--peboz-border)] px-6">
                <div className="flex items-center gap-2.5">
                    <span className="inline-block h-2.5 w-2.5 rounded-[2px] bg-[var(--peboz-ink)]" />
                    <span className="text-sm font-semibold tracking-[-0.02em]">PEBOZ Studio</span>
                    <span className="text-xs text-[var(--peboz-muted)]">· 企业视觉生产平台</span>
                </div>
                <span className="text-xs text-[var(--peboz-muted)]">
                    {client.mode === "local" ? "本地联调模式" : "企业服务已连接"}
                </span>
            </header>

            <main className="flex flex-1 items-center justify-center px-4 py-10">
                <div className="w-full max-w-[420px] rounded-xl border border-[var(--peboz-border)] bg-[var(--peboz-card)] p-7 shadow-[var(--peboz-elevated-shadow)]">
                    {invitePreview && (
                        <div
                            data-testid="peboz-auth-invite-banner"
                            className="mb-5 flex items-start gap-2.5 rounded-lg border border-[var(--peboz-border)] bg-[var(--peboz-surface)] px-3.5 py-3 text-xs"
                        >
                            <Users className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--peboz-ink)]" />
                            <div className="space-y-0.5">
                                <div className="font-medium text-[var(--peboz-ink)]">
                                    受邀加入「{invitePreview.workspaceName}」
                                </div>
                                <p className="text-[11px] leading-relaxed text-[var(--peboz-muted)]">
                                    {invitePreview.inviterName} 邀请你担任
                                    {formatWorkspaceRoleLabel(invitePreview.role)}
                                    ，完成登录后将自动返回确认加入页。
                                </p>
                            </div>
                        </div>
                    )}

                    <div className="mb-6">
                        <h1 className="text-xl font-semibold tracking-[-0.025em] text-[var(--peboz-ink)]">
                            {tab === "login"
                                ? "登录企业工作台"
                                : tab === "register"
                                  ? "申请企业账号"
                                  : "首次部署管理员初始化"}
                        </h1>
                        <p className="mt-1.5 text-xs leading-relaxed text-[var(--peboz-muted)]">
                            {tab === "login"
                                ? "统一入口管理团队工作区、人民币预留结算与无限画布创作。"
                                : tab === "register"
                                  ? "提交后将进入待审批状态，需由平台管理员审核启用后方可登录。"
                                  : "凭部署初始化口令创建首位平台管理员账号与默认工作区。"}
                        </p>
                    </div>

                    <div
                        role="tablist"
                        aria-label="认证模式切换"
                        className="mb-6 grid grid-cols-3 gap-1 rounded-lg border border-[var(--peboz-border)] bg-[var(--peboz-surface)] p-1"
                    >
                        {(
                            [
                                { id: "login", label: "账号登录" },
                                { id: "register", label: "申请注册" },
                                { id: "setup", label: "首次初始化" },
                            ] as const
                        ).map((item) => {
                            const active = tab === item.id;
                            return (
                                <button
                                    key={item.id}
                                    type="button"
                                    role="tab"
                                    aria-selected={active}
                                    onClick={() => switchTab(item.id)}
                                    className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
                                        active
                                            ? "bg-[var(--peboz-card)] text-[var(--peboz-ink)] shadow-xs"
                                            : "text-[var(--peboz-muted)] hover:text-[var(--peboz-ink)]"
                                    }`}
                                >
                                    {item.label}
                                </button>
                            );
                        })}
                    </div>

                    {pendingSubmission ? (
                        <div
                            data-testid="peboz-pending-approval"
                            className="space-y-4 rounded-lg border border-[var(--peboz-border)] bg-[var(--peboz-surface)] p-5"
                        >
                            <div className="flex items-start gap-3">
                                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--peboz-warn)]" />
                                <div className="space-y-1">
                                    <div className="text-sm font-medium text-[var(--peboz-ink)]">
                                        申请已提交 · 等待管理员审批
                                    </div>
                                    <p className="text-xs leading-relaxed text-[var(--peboz-muted)]">
                                        {pendingSubmission.message}
                                    </p>
                                </div>
                            </div>
                            <div className="space-y-1.5 border-t border-[var(--peboz-border)] pt-3 text-xs">
                                <div className="flex justify-between">
                                    <span className="text-[var(--peboz-muted)]">申请人</span>
                                    <span className="font-medium text-[var(--peboz-ink)]">
                                        {pendingSubmission.displayName}
                                    </span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-[var(--peboz-muted)]">企业邮箱</span>
                                    <span className="font-mono text-[var(--peboz-ink)]">
                                        {pendingSubmission.email}
                                    </span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-[var(--peboz-muted)]">当前状态</span>
                                    <span className="font-medium text-[var(--peboz-warn)]">待审批</span>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => switchTab("login")}
                                className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[var(--peboz-ink)] px-4 py-2 text-xs font-medium text-[var(--peboz-ink-fg)] transition-opacity hover:opacity-90"
                            >
                                返回账号登录
                            </button>
                        </div>
                    ) : (
                        <form onSubmit={handleSubmit} className="space-y-4">
                            {tab === "setup" && (
                                <div className="space-y-1.5">
                                    <label
                                        htmlFor="peboz-setup-code"
                                        className="block text-xs font-medium text-[var(--peboz-ink)]"
                                    >
                                        初始化口令
                                    </label>
                                    <div className="relative">
                                        <KeyRound className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--peboz-muted)]" />
                                        <input
                                            id="peboz-setup-code"
                                            type="text"
                                            value={setupCode}
                                            onChange={(e) => setSetupCode(e.target.value)}
                                            placeholder="输入部署时生成的 SETUP_CODE"
                                            className="w-full rounded-lg border border-[var(--peboz-border-strong)] bg-[var(--peboz-bg)] py-2 pr-3 pl-9 font-mono text-xs text-[var(--peboz-ink)] outline-none transition-colors focus:border-[var(--peboz-ink)]"
                                        />
                                    </div>
                                </div>
                            )}

                            {(tab === "register" || tab === "setup") && (
                                <div className="space-y-1.5">
                                    <label
                                        htmlFor="peboz-display-name"
                                        className="block text-xs font-medium text-[var(--peboz-ink)]"
                                    >
                                        姓名
                                    </label>
                                    <input
                                        id="peboz-display-name"
                                        type="text"
                                        value={displayName}
                                        onChange={(e) => setDisplayName(e.target.value)}
                                        placeholder="例如：周明远"
                                        className="w-full rounded-lg border border-[var(--peboz-border-strong)] bg-[var(--peboz-bg)] px-3 py-2 text-xs text-[var(--peboz-ink)] outline-none transition-colors focus:border-[var(--peboz-ink)]"
                                    />
                                </div>
                            )}

                            <div className="space-y-1.5">
                                <label
                                    htmlFor="peboz-email"
                                    className="block text-xs font-medium text-[var(--peboz-ink)]"
                                >
                                    企业邮箱
                                </label>
                                <input
                                    id="peboz-email"
                                    type="email"
                                    autoComplete="email"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    placeholder="name@company.com"
                                    className="w-full rounded-lg border border-[var(--peboz-border-strong)] bg-[var(--peboz-bg)] px-3 py-2 text-xs text-[var(--peboz-ink)] outline-none transition-colors focus:border-[var(--peboz-ink)]"
                                />
                            </div>

                            <div className="space-y-1.5">
                                <label
                                    htmlFor="peboz-password"
                                    className="block text-xs font-medium text-[var(--peboz-ink)]"
                                >
                                    密码
                                </label>
                                <div className="relative">
                                    <Lock className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--peboz-muted)]" />
                                    <input
                                        id="peboz-password"
                                        type="password"
                                        autoComplete={tab === "login" ? "current-password" : "new-password"}
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                        placeholder="请输入密码"
                                        className="w-full rounded-lg border border-[var(--peboz-border-strong)] bg-[var(--peboz-bg)] py-2 pr-3 pl-9 text-xs text-[var(--peboz-ink)] outline-none transition-colors focus:border-[var(--peboz-ink)]"
                                    />
                                </div>
                            </div>

                            {error && (
                                <div
                                    role="alert"
                                    className="rounded-lg border border-[var(--peboz-danger)]/30 bg-[var(--peboz-danger)]/6 px-3 py-2 text-xs text-[var(--peboz-danger)]"
                                >
                                    {error}
                                </div>
                            )}

                            <button
                                type="submit"
                                disabled={busy}
                                className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[var(--peboz-ink)] px-4 py-2.5 text-xs font-medium text-[var(--peboz-ink-fg)] transition-opacity hover:opacity-90 disabled:opacity-50"
                            >
                                {tab === "login" ? (
                                    <>
                                        <span>{busy ? "正在登录..." : "登录工作台"}</span>
                                        <ArrowRight className="h-3.5 w-3.5" />
                                    </>
                                ) : tab === "register" ? (
                                    <>
                                        <UserPlus className="h-3.5 w-3.5" />
                                        <span>{busy ? "正在提交..." : "提交注册申请"}</span>
                                    </>
                                ) : (
                                    <>
                                        <ShieldCheck className="h-3.5 w-3.5" />
                                        <span>{busy ? "正在初始化..." : "创建初始管理员"}</span>
                                    </>
                                )}
                            </button>
                        </form>
                    )}

                    {client.mode === "local" && tab === "login" && (
                        <div className="mt-6 border-t border-[var(--peboz-border)] pt-4">
                            <div className="mb-2 text-[11px] text-[var(--peboz-muted)]">
                                本地联调快速填充账号
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                                <button
                                    type="button"
                                    onClick={() => fillDemoAccount("admin@peboz.studio")}
                                    className="rounded-md border border-[var(--peboz-border)] bg-[var(--peboz-surface)] px-2.5 py-1 text-[11px] text-[var(--peboz-ink)] transition-colors hover:bg-[var(--peboz-surface-hover)]"
                                >
                                    林致远 · 管理员
                                </button>
                                <button
                                    type="button"
                                    onClick={() => fillDemoAccount("shen.yi@peboz.studio")}
                                    className="rounded-md border border-[var(--peboz-border)] bg-[var(--peboz-surface)] px-2.5 py-1 text-[11px] text-[var(--peboz-ink)] transition-colors hover:bg-[var(--peboz-surface-hover)]"
                                >
                                    沈亦然 · 成员
                                </button>
                                <button
                                    type="button"
                                    onClick={() => fillDemoAccount("chen.mo@peboz.studio")}
                                    className="rounded-md border border-[var(--peboz-border)] bg-[var(--peboz-surface)] px-2.5 py-1 text-[11px] text-[var(--peboz-muted)] transition-colors hover:text-[var(--peboz-ink)]"
                                >
                                    陈默 · 待审批
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </main>
        </div>
    );
}
