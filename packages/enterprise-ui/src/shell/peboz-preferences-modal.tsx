import React, { useEffect } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import {
    ArrowUpRight,
    ListChecks,
    LogOut,
    Moon,
    Shield,
    SlidersHorizontal,
    Sun,
    Users,
    Wallet,
    X,
} from "lucide-react";
import { useEnterpriseStore } from "../store/use-enterprise-store";

export interface PebozPreferencesModalProps {
    open: boolean;
    onClose: () => void;
    theme: "light" | "dark";
    onChangeTheme: (mode: "light" | "dark") => void;
    onOpenAdvancedConfig?: () => void;
}

export function PebozPreferencesModal({
    open,
    onClose,
    theme,
    onChangeTheme,
    onOpenAdvancedConfig,
}: PebozPreferencesModalProps) {
    const navigate = useNavigate();
    const session = useEnterpriseStore((s) => s.session);
    const workspaces = useEnterpriseStore((s) => s.workspaces);
    const activeWorkspaceId = useEnterpriseStore((s) => s.activeWorkspaceId);
    const models = useEnterpriseStore((s) => s.models);
    const logout = useEnterpriseStore((s) => s.logout);

    const activeWorkspace = workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0] ?? null;
    const isAdmin = session?.user.platformRole === "platform_admin";
    const enabledModelCount = models.filter((m) => m.enabled).length;

    useEffect(() => {
        if (!open) return;
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") onClose();
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [open, onClose]);

    if (!open || typeof document === "undefined") return null;

    const go = (path: string) => {
        onClose();
        navigate(path);
    };

    return createPortal(
        <div
            role="dialog"
            aria-modal="true"
            aria-label="工作台偏好设置"
            data-testid="peboz-preferences-modal"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
            onClick={onClose}
        >
            <div
                className="w-full max-w-[460px] rounded-xl border border-[var(--peboz-border)] bg-[var(--peboz-card)] text-[var(--peboz-ink)] shadow-[var(--peboz-elevated-shadow)]"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="flex items-center justify-between border-b border-[var(--peboz-border)] px-5 py-4">
                    <div className="flex items-center gap-2">
                        <SlidersHorizontal className="h-4 w-4 text-[var(--peboz-ink)]" />
                        <h2 className="text-sm font-semibold tracking-[-0.015em]">工作台偏好设置</h2>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="关闭偏好设置"
                        className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-[var(--peboz-muted)] transition-colors hover:bg-[var(--peboz-surface)] hover:text-[var(--peboz-ink)]"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                <div className="space-y-5 px-5 py-5">
                    {/* 界面主题 */}
                    <section className="space-y-2">
                        <div className="text-xs font-medium text-[var(--peboz-ink)]">界面外观</div>
                        <div className="grid grid-cols-2 gap-2">
                            <button
                                type="button"
                                onClick={() => onChangeTheme("light")}
                                className={`flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg border text-xs font-medium transition-colors ${
                                    theme === "light"
                                        ? "border-[var(--peboz-ink)] bg-[var(--peboz-ink)] text-[var(--peboz-ink-fg)]"
                                        : "border-[var(--peboz-border)] bg-[var(--peboz-bg)] text-[var(--peboz-ink)] hover:border-[var(--peboz-border-strong)]"
                                }`}
                            >
                                <Sun className="h-3.5 w-3.5" />
                                <span>浅色纸白</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => onChangeTheme("dark")}
                                className={`flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg border text-xs font-medium transition-colors ${
                                    theme === "dark"
                                        ? "border-[var(--peboz-ink)] bg-[var(--peboz-ink)] text-[var(--peboz-ink-fg)]"
                                        : "border-[var(--peboz-border)] bg-[var(--peboz-bg)] text-[var(--peboz-ink)] hover:border-[var(--peboz-border-strong)]"
                                }`}
                            >
                                <Moon className="h-3.5 w-3.5" />
                                <span>深色炭黑</span>
                            </button>
                        </div>
                    </section>

                    {/* 企业托管说明 */}
                    <section className="rounded-lg border border-[var(--peboz-border)] bg-[var(--peboz-surface)] p-3.5">
                        <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-[var(--peboz-ink)]">企业统一模型托管</span>
                            <span className="font-mono text-[11px] text-[var(--peboz-muted)] peboz-nums">
                                {enabledModelCount} 个可用模型
                            </span>
                        </div>
                        <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--peboz-muted)]">
                            当前工作区「{activeWorkspace?.name ?? "默认工作区"}」的图像与视频模型渠道、密钥及人民币单价均由企业管理员在后台统一维护，成员无需自行配置个人 API Key。
                        </p>
                    </section>

                    {/* 快捷入口 */}
                    <section className="space-y-1.5">
                        <div className="text-xs font-medium text-[var(--peboz-ink)]">工作区快捷入口</div>
                        <div className="divide-y divide-[var(--peboz-border)] rounded-lg border border-[var(--peboz-border)] bg-[var(--peboz-bg)]">
                            <button
                                type="button"
                                onClick={() => go("/wallet")}
                                className="flex w-full cursor-pointer items-center justify-between px-3.5 py-2.5 text-left text-xs text-[var(--peboz-ink)] transition-colors hover:bg-[var(--peboz-surface)]"
                            >
                                <span className="flex items-center gap-2">
                                    <Wallet className="h-3.5 w-3.5 text-[var(--peboz-muted)]" />
                                    <span>钱包余额与人民币流水</span>
                                </span>
                                <ArrowUpRight className="h-3.5 w-3.5 text-[var(--peboz-muted)]" />
                            </button>
                            <button
                                type="button"
                                onClick={() => go("/tasks")}
                                className="flex w-full cursor-pointer items-center justify-between px-3.5 py-2.5 text-left text-xs text-[var(--peboz-ink)] transition-colors hover:bg-[var(--peboz-surface)]"
                            >
                                <span className="flex items-center gap-2">
                                    <ListChecks className="h-3.5 w-3.5 text-[var(--peboz-muted)]" />
                                    <span>任务中心与成片回看</span>
                                </span>
                                <ArrowUpRight className="h-3.5 w-3.5 text-[var(--peboz-muted)]" />
                            </button>
                            <button
                                type="button"
                                onClick={() => go("/team")}
                                className="flex w-full cursor-pointer items-center justify-between px-3.5 py-2.5 text-left text-xs text-[var(--peboz-ink)] transition-colors hover:bg-[var(--peboz-surface)]"
                            >
                                <span className="flex items-center gap-2">
                                    <Users className="h-3.5 w-3.5 text-[var(--peboz-muted)]" />
                                    <span>团队成员、限额与邀请链接</span>
                                </span>
                                <ArrowUpRight className="h-3.5 w-3.5 text-[var(--peboz-muted)]" />
                            </button>
                            {isAdmin && (
                                <button
                                    type="button"
                                    onClick={() => go("/admin")}
                                    className="flex w-full cursor-pointer items-center justify-between px-3.5 py-2.5 text-left text-xs font-medium text-[var(--peboz-ink)] transition-colors hover:bg-[var(--peboz-surface)]"
                                >
                                    <span className="flex items-center gap-2">
                                        <Shield className="h-3.5 w-3.5 text-[var(--peboz-ink)]" />
                                        <span>管理后台（渠道、定价、审批与审计）</span>
                                    </span>
                                    <ArrowUpRight className="h-3.5 w-3.5 text-[var(--peboz-muted)]" />
                                </button>
                            )}
                        </div>
                    </section>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--peboz-border)] px-5 py-3">
                    {isAdmin && onOpenAdvancedConfig ? (
                        <button
                            type="button"
                            onClick={() => {
                                onClose();
                                onOpenAdvancedConfig();
                            }}
                            className="cursor-pointer text-[11px] text-[var(--peboz-muted)] underline-offset-4 transition-colors hover:text-[var(--peboz-ink)] hover:underline"
                        >
                            打开底层插件与本地存储维护
                        </button>
                    ) : (
                        <span className="truncate text-[11px] text-[var(--peboz-muted)]">
                            {session?.user.displayName} · {session?.user.email}
                        </span>
                    )}
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => {
                                onClose();
                                void logout();
                            }}
                            className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-md px-2.5 text-xs text-[var(--peboz-muted)] transition-colors hover:bg-[var(--peboz-surface)] hover:text-[var(--peboz-danger)]"
                        >
                            <LogOut className="h-3.5 w-3.5" />
                            <span>退出登录</span>
                        </button>
                        <button
                            type="button"
                            onClick={onClose}
                            className="h-8 cursor-pointer rounded-md border border-[var(--peboz-border-strong)] px-3 text-xs font-medium text-[var(--peboz-ink)] transition-colors hover:bg-[var(--peboz-surface)]"
                        >
                            完成
                        </button>
                    </div>
                </div>
            </div>
        </div>,
        document.body,
    );
}
