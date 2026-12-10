import React, { useState } from "react";
import { ShieldAlert } from "lucide-react";
import { useEnterpriseStore } from "../store/use-enterprise-store";
import { AdminAuditPanel } from "./admin-audit-panel";
import { AdminChannelsPanel } from "./admin-channels-panel";
import { AdminUsersPanel } from "./admin-users-panel";

type AdminTab = "channels" | "users" | "audit";

const ADMIN_TABS: Array<{ id: AdminTab; label: string }> = [
    { id: "channels", label: "渠道与模型定价" },
    { id: "users", label: "用户注册审批" },
    { id: "audit", label: "异常对账与审计" },
];

export function AdminPage() {
    const user = useEnterpriseStore((s) => s.session?.user);
    const [tab, setTab] = useState<AdminTab>("channels");

    if (user?.platformRole !== "platform_admin") {
        return (
            <div className="flex h-full items-center justify-center bg-[var(--peboz-bg)] p-6 text-[var(--peboz-ink)]">
                <div className="max-w-md rounded-xl border border-[var(--peboz-border)] bg-[var(--peboz-card)] p-6 text-center">
                    <ShieldAlert className="mx-auto h-7 w-7 text-[var(--peboz-muted)]" />
                    <h1 className="mt-3 text-base font-semibold">仅平台管理员可访问企业管理后台</h1>
                    <p className="mt-1.5 text-xs text-[var(--peboz-muted)]">
                        当前账号「{user?.displayName ?? "企业成员"}」为普通成员权限，如需配置上游模型渠道、审批成员或调整定价，请联系平台管理员。
                    </p>
                </div>
            </div>
        );
    }

    return (
        <div className="h-full overflow-y-auto bg-[var(--peboz-bg)] px-6 py-7 text-[var(--peboz-ink)]">
            <div className="mx-auto max-w-[1160px] space-y-6">
                <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--peboz-border)] pb-5">
                    <div>
                        <h1 className="text-2xl font-semibold tracking-[-0.025em]">企业管理后台</h1>
                        <p className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-[var(--peboz-muted)]">
                            <span>平台管理员：{user.displayName}</span>
                            <span aria-hidden="true">·</span>
                            <span>统一渠道托管、显式模型导入、成员审批与账务审计</span>
                        </p>
                    </div>

                    <div
                        role="tablist"
                        aria-label="企业管理后台模块"
                        className="flex flex-wrap items-center gap-1 rounded-lg bg-[var(--peboz-surface)] p-1"
                    >
                        {ADMIN_TABS.map((item) => {
                            const active = tab === item.id;
                            return (
                                <button
                                    key={item.id}
                                    type="button"
                                    role="tab"
                                    aria-selected={active}
                                    onClick={() => setTab(item.id)}
                                    className={`cursor-pointer rounded-md px-3 py-1.5 text-xs transition-colors whitespace-nowrap shrink-0 ${
                                        active
                                            ? "bg-[var(--peboz-card)] font-medium text-[var(--peboz-ink)] shadow-xs"
                                            : "text-[var(--peboz-muted)] hover:text-[var(--peboz-ink)]"
                                    }`}
                                >
                                    {item.label}
                                </button>
                            );
                        })}
                    </div>
                </header>

                {tab === "channels" && <AdminChannelsPanel />}
                {tab === "users" && <AdminUsersPanel />}
                {tab === "audit" && <AdminAuditPanel />}
            </div>
        </div>
    );
}
