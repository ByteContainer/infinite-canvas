import React, { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronsUpDown, LogOut, User, Wallet } from "lucide-react";
import { formatHao } from "../api/money";
import { useEnterpriseStore } from "../store/use-enterprise-store";
import { FloatingPopover } from "./floating-popover";

interface PebozSidebarFooterProps {
    collapsed?: boolean;
}

/**
 * 侧栏底部企业状态区（替代空白侧栏底栏）：
 * - 上层：工作区人民币余额与预留额度（点击展开月度限额明细）
 * - 下层：当前登录账号信息（点击展开账号菜单与退出登录）
 */
export function PebozSidebarFooter({ collapsed = false }: PebozSidebarFooterProps) {
    const session = useEnterpriseStore((s) => s.session);
    const wallet = useEnterpriseStore((s) => s.wallet);
    const workspaces = useEnterpriseStore((s) => s.workspaces);
    const activeWorkspaceId = useEnterpriseStore((s) => s.activeWorkspaceId);
    const logout = useEnterpriseStore((s) => s.logout);

    const [openMenu, setOpenMenu] = useState<"wallet" | "account" | null>(null);
    const walletRef = useRef<HTMLButtonElement>(null);
    const accountRef = useRef<HTMLButtonElement>(null);

    const user = session?.user;
    const activeWorkspace = workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0] ?? null;
    const userInitial = user?.displayName?.trim().slice(0, 1) || "P";

    const monthlyRatio =
        wallet && wallet.monthlyCapM && wallet.monthlyCapM > 0
            ? Math.min(100, Math.round((wallet.monthlySpentM / wallet.monthlyCapM) * 100))
            : null;

    if (collapsed) {
        return (
            <div
                data-testid="peboz-sidebar-footer"
                className="flex shrink-0 flex-col items-center gap-1.5 border-t border-[var(--peboz-border)] py-2.5"
            >
                <button
                    ref={walletRef}
                    type="button"
                    data-testid="peboz-wallet-button"
                    aria-label="查看工作区人民币余额"
                    title={wallet ? `可用 ${formatHao(wallet.availableM)}` : "工作区余额"}
                    onClick={() => setOpenMenu((cur) => (cur === "wallet" ? null : "wallet"))}
                    className="grid size-8 cursor-pointer place-items-center rounded-md text-[var(--peboz-muted)] transition-colors hover:bg-foreground/[0.06] hover:text-[var(--peboz-ink)]"
                >
                    <Wallet className="h-4 w-4" />
                </button>
                <button
                    ref={accountRef}
                    type="button"
                    data-testid="peboz-account-button"
                    aria-label="账户菜单"
                    title={user?.displayName ?? "账户菜单"}
                    onClick={() => setOpenMenu((cur) => (cur === "account" ? null : "account"))}
                    className="grid size-8 cursor-pointer place-items-center rounded-md transition-colors hover:bg-foreground/[0.06]"
                >
                    <span className="flex h-6 w-6 items-center justify-center rounded-full border border-[var(--peboz-border-strong)] bg-[var(--peboz-card)] text-[11px] font-semibold text-[var(--peboz-ink)]">
                        {userInitial}
                    </span>
                </button>

                <WalletPopover
                    open={openMenu === "wallet"}
                    anchorEl={walletRef.current}
                    placement="right-end"
                    workspaceName={activeWorkspace?.name ?? "当前工作区"}
                    monthlyRatio={monthlyRatio}
                    onClose={() => setOpenMenu(null)}
                />
                <AccountPopover
                    open={openMenu === "account"}
                    anchorEl={accountRef.current}
                    placement="right-end"
                    onClose={() => setOpenMenu(null)}
                    onLogout={() => {
                        setOpenMenu(null);
                        void logout();
                    }}
                />
            </div>
        );
    }

    return (
        <div
            data-testid="peboz-sidebar-footer"
            className="shrink-0 space-y-1 border-t border-[var(--peboz-border)] p-2"
        >
            {/* 人民币钱包摘要行 */}
            <button
                ref={walletRef}
                type="button"
                data-testid="peboz-wallet-button"
                aria-label="查看工作区人民币余额"
                aria-expanded={openMenu === "wallet"}
                onClick={() => setOpenMenu((cur) => (cur === "wallet" ? null : "wallet"))}
                className="w-full cursor-pointer rounded-lg border border-[var(--peboz-border)] bg-[var(--peboz-card)]/75 px-2.5 py-2 text-left transition-colors hover:border-[var(--peboz-border-strong)] hover:bg-[var(--peboz-card)]"
            >
                <div className="flex items-center justify-between gap-1.5 text-xs peboz-nums">
                    <span className="flex items-center gap-1.5 font-medium text-[var(--peboz-ink)]">
                        <Wallet className="h-3.5 w-3.5 text-[var(--peboz-muted)]" />
                        <span>可用 {wallet ? formatHao(wallet.availableM) : "¥0"}</span>
                    </span>
                    {wallet && wallet.reservedM > 0 && (
                        <span className="text-[11px] text-[var(--peboz-warn)]">
                            预留 {formatHao(wallet.reservedM)}
                        </span>
                    )}
                </div>
                {monthlyRatio !== null && wallet && (
                    <div className="mt-2 space-y-1">
                        <div className="h-1 w-full overflow-hidden rounded-full bg-[var(--peboz-surface)]">
                            <div
                                className="h-full rounded-full bg-[var(--peboz-ink)]/75 transition-all"
                                style={{ width: `${monthlyRatio}%` }}
                            />
                        </div>
                        <div className="flex items-center justify-between text-[10px] text-[var(--peboz-muted)] peboz-nums">
                            <span>本月已用 {formatHao(wallet.monthlySpentM)}</span>
                            <span>{monthlyRatio}%</span>
                        </div>
                    </div>
                )}
            </button>

            {/* 账号档案行 */}
            <button
                ref={accountRef}
                type="button"
                data-testid="peboz-account-button"
                aria-label="账户菜单"
                aria-expanded={openMenu === "account"}
                onClick={() => setOpenMenu((cur) => (cur === "account" ? null : "account"))}
                className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-foreground/[0.045]"
            >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[var(--peboz-border-strong)] bg-[var(--peboz-card)] text-xs font-semibold text-[var(--peboz-ink)]">
                    {userInitial}
                </span>
                <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-medium text-[var(--peboz-ink)]">
                        {user?.displayName ?? "未登录"}
                    </div>
                    <div className="truncate text-[11px] text-[var(--peboz-muted)]">
                        {user?.platformRole === "platform_admin" ? "平台管理员" : "企业成员"}
                    </div>
                </div>
                <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-[var(--peboz-muted)]" />
            </button>

            <WalletPopover
                open={openMenu === "wallet"}
                anchorEl={walletRef.current}
                placement="top-start"
                workspaceName={activeWorkspace?.name ?? "当前工作区"}
                monthlyRatio={monthlyRatio}
                onClose={() => setOpenMenu(null)}
            />
            <AccountPopover
                open={openMenu === "account"}
                anchorEl={accountRef.current}
                placement="top-start"
                onClose={() => setOpenMenu(null)}
                onLogout={() => {
                    setOpenMenu(null);
                    void logout();
                }}
            />
        </div>
    );
}

function WalletPopover({
    open,
    anchorEl,
    placement,
    workspaceName,
    monthlyRatio,
    onClose,
}: {
    open: boolean;
    anchorEl: HTMLElement | null;
    placement: "top-start" | "right-end";
    workspaceName: string;
    monthlyRatio: number | null;
    onClose: () => void;
}) {
    const wallet = useEnterpriseStore((s) => s.wallet);
    if (!wallet) return null;

    return (
        <FloatingPopover open={open} anchorEl={anchorEl} placement={placement} width={268} onClose={onClose}>
            <div className="p-2">
                <div className="text-[11px] text-[var(--peboz-muted)]">{workspaceName} · 人民币账户</div>
                <div className="mt-2 flex items-baseline justify-between">
                    <span className="text-xs text-[var(--peboz-muted)]">可用余额</span>
                    <span className="text-base font-semibold text-[var(--peboz-ink)] peboz-nums">
                        {formatHao(wallet.availableM)}
                    </span>
                </div>
                <div className="mt-1.5 flex items-baseline justify-between text-xs">
                    <span className="text-[var(--peboz-muted)]">任务预留冻结</span>
                    <span className="font-medium text-[var(--peboz-warn)] peboz-nums">
                        {formatHao(wallet.reservedM)}
                    </span>
                </div>

                <div className="mt-3 border-t border-[var(--peboz-border)] pt-2.5 text-[11px]">
                    <div className="flex items-center justify-between">
                        <span className="text-[var(--peboz-muted)]">工作区本月限额</span>
                        <span className="text-[var(--peboz-ink)] peboz-nums">
                            {formatHao(wallet.monthlySpentM)} /{" "}
                            {wallet.monthlyCapM !== null ? formatHao(wallet.monthlyCapM) : "不限"}
                        </span>
                    </div>
                    {monthlyRatio !== null && (
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--peboz-surface)]">
                            <div
                                className="h-full rounded-full bg-[var(--peboz-ink)] transition-all"
                                style={{ width: `${monthlyRatio}%` }}
                            />
                        </div>
                    )}
                    <div className="mt-2 flex items-center justify-between text-[var(--peboz-muted)]">
                        <span>个人本月限额</span>
                        <span className="peboz-nums">
                            {formatHao(wallet.memberMonthlySpentM)} /{" "}
                            {wallet.memberMonthlyCapM !== null
                                ? formatHao(wallet.memberMonthlyCapM)
                                : "不限"}
                        </span>
                    </div>
                </div>
                <div className="mt-3 border-t border-[var(--peboz-border)] pt-2">
                    <Link
                        to="/wallet"
                        onClick={onClose}
                        className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-xs font-medium text-[var(--peboz-ink)] transition-colors hover:bg-[var(--peboz-surface)]"
                    >
                        <span>查看完整钱包与账本</span>
                        <span aria-hidden="true">→</span>
                    </Link>
                </div>
            </div>
        </FloatingPopover>
    );
}

function AccountPopover({
    open,
    anchorEl,
    placement,
    onClose,
    onLogout,
}: {
    open: boolean;
    anchorEl: HTMLElement | null;
    placement: "top-start" | "right-end";
    onClose: () => void;
    onLogout: () => void;
}) {
    const user = useEnterpriseStore((s) => s.session?.user);
    if (!user) return null;

    return (
        <FloatingPopover open={open} anchorEl={anchorEl} placement={placement} width={224} onClose={onClose}>
            <div className="border-b border-[var(--peboz-border)] px-2.5 py-2">
                <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--peboz-ink)]">
                    <User className="h-3.5 w-3.5 text-[var(--peboz-muted)]" />
                    <span>{user.displayName}</span>
                </div>
                <div className="mt-0.5 truncate font-mono text-[11px] text-[var(--peboz-muted)]">
                    {user.email}
                </div>
                <div className="mt-1 text-[11px] text-[var(--peboz-muted)]">
                    {user.platformRole === "platform_admin" ? "平台管理员" : "企业成员"}
                </div>
            </div>
            <button
                type="button"
                onClick={onLogout}
                className="mt-1 flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-[var(--peboz-danger)] transition-colors hover:bg-[var(--peboz-danger)]/8"
            >
                <LogOut className="h-3.5 w-3.5" />
                <span>退出登录</span>
            </button>
        </FloatingPopover>
    );
}
