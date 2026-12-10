import React, { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Check, ChevronDown, Plus } from "lucide-react";
import { formatHao } from "../api/money";
import { useEnterpriseStore } from "../store/use-enterprise-store";
import { FloatingPopover } from "./floating-popover";

interface PebozSidebarBrandProps {
    collapsed?: boolean;
}

/**
 * 原生侧栏顶栏品牌 + 工作区切换器：
 * 直接替代上游侧栏顶部的「▲ 无限画布」，融入主侧栏而不增加额外顶栏。
 */
export function PebozSidebarBrand({ collapsed = false }: PebozSidebarBrandProps) {
    const workspaces = useEnterpriseStore((s) => s.workspaces);
    const activeWorkspaceId = useEnterpriseStore((s) => s.activeWorkspaceId);
    const selectWorkspace = useEnterpriseStore((s) => s.selectWorkspace);
    const createWorkspace = useEnterpriseStore((s) => s.createWorkspace);

    const [open, setOpen] = useState(false);
    const [creating, setCreating] = useState(false);
    const [newName, setNewName] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);

    const activeWorkspace = workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0] ?? null;

    const handleCreate = async (e: React.FormEvent) => {
        e.preventDefault();
        const trimmed = newName.trim();
        if (!trimmed) {
            setError("请输入工作区名称");
            return;
        }
        setBusy(true);
        setError(null);
        try {
            await createWorkspace({ name: trimmed, kind: "team", monthlyCapM: null });
            setNewName("");
            setCreating(false);
            setOpen(false);
        } catch (err) {
            setError(err instanceof Error ? err.message : "创建工作区失败");
        } finally {
            setBusy(false);
        }
    };

    if (collapsed) {
        return (
            <Link
                to="/"
                aria-label="PEBOZ Studio"
                className="inline-flex size-8 items-center justify-center rounded-md text-[var(--peboz-ink)]"
            >
                <span className="inline-flex size-5 items-center justify-center rounded-[5px] bg-[var(--peboz-ink)] text-[10px] font-bold tracking-tight text-[var(--peboz-ink-fg)]">
                    P
                </span>
            </Link>
        );
    }

    return (
        <div data-testid="peboz-sidebar-brand" className="flex min-w-0 items-center gap-2">
            <Link
                to="/"
                aria-label="返回 PEBOZ Studio 首页"
                className="inline-flex size-6 shrink-0 items-center justify-center rounded-[5px] bg-[var(--peboz-ink)] text-[11px] font-bold tracking-tight text-[var(--peboz-ink-fg)] transition-opacity hover:opacity-90"
            >
                P
            </Link>

            <div className="min-w-0 flex-1">
                <Link
                    to="/"
                    className="block truncate text-[13px] leading-tight font-semibold tracking-[-0.02em] text-[var(--peboz-ink)]"
                >
                    PEBOZ Studio
                </Link>
                <button
                    ref={triggerRef}
                    type="button"
                    data-testid="peboz-workspace-trigger"
                    aria-label="切换工作区"
                    aria-expanded={open}
                    onClick={() => setOpen((v) => !v)}
                    className="mt-0.5 flex max-w-full cursor-pointer items-center gap-1 rounded text-left text-[11px] leading-tight text-[var(--peboz-muted)] transition-colors hover:text-[var(--peboz-ink)]"
                >
                    <span className="truncate">{activeWorkspace?.name ?? "未选择工作区"}</span>
                    <ChevronDown className="h-3 w-3 shrink-0 opacity-75" />
                </button>
            </div>

            <FloatingPopover
                open={open}
                anchorEl={triggerRef.current}
                placement="bottom-start"
                width={268}
                onClose={() => {
                    setOpen(false);
                    setCreating(false);
                    setError(null);
                }}
            >
                <div role="menu" aria-label="工作区列表">
                    <div className="px-2 py-1 text-[11px] font-medium text-[var(--peboz-muted)]">
                        切换工作区
                    </div>
                    <div className="mt-0.5 space-y-0.5">
                        {workspaces.map((ws) => {
                            const selected = ws.id === activeWorkspace?.id;
                            return (
                                <button
                                    key={ws.id}
                                    type="button"
                                    role="menuitemradio"
                                    aria-checked={selected}
                                    onClick={() => {
                                        void selectWorkspace(ws.id);
                                        setOpen(false);
                                    }}
                                    className={`flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-2 text-left transition-colors ${
                                        selected
                                            ? "bg-[var(--peboz-surface)] text-[var(--peboz-ink)]"
                                            : "text-[var(--peboz-ink)] hover:bg-[var(--peboz-surface)]/70"
                                    }`}
                                >
                                    <div className="min-w-0 pr-2">
                                        <div className="truncate font-medium">{ws.name}</div>
                                        <div className="mt-0.5 text-[11px] text-[var(--peboz-muted)] peboz-nums">
                                            {ws.kind === "team" ? "团队工作区" : "个人工作区"} ·{" "}
                                            {ws.memberCount} 人 · 本月 {formatHao(ws.monthlySpentM)}
                                        </div>
                                    </div>
                                    {selected && <Check className="h-3.5 w-3.5 shrink-0 text-[var(--peboz-ink)]" />}
                                </button>
                            );
                        })}
                    </div>

                    <div className="mt-2 border-t border-[var(--peboz-border)] pt-2">
                        {creating ? (
                            <form onSubmit={handleCreate} className="space-y-2 px-1">
                                <input
                                    type="text"
                                    value={newName}
                                    onChange={(e) => setNewName(e.target.value)}
                                    placeholder="输入新团队工作区名称"
                                    autoFocus
                                    className="w-full rounded-md border border-[var(--peboz-border-strong)] bg-[var(--peboz-bg)] px-2.5 py-1.5 text-xs text-[var(--peboz-ink)] outline-none focus:border-[var(--peboz-ink)]"
                                />
                                {error && (
                                    <div className="text-[11px] text-[var(--peboz-danger)]">{error}</div>
                                )}
                                <div className="flex justify-end gap-1.5">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setCreating(false);
                                            setError(null);
                                        }}
                                        className="rounded-md px-2 py-1 text-[11px] text-[var(--peboz-muted)] hover:bg-[var(--peboz-surface)]"
                                    >
                                        取消
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={busy}
                                        className="rounded-md bg-[var(--peboz-ink)] px-2.5 py-1 text-[11px] font-medium text-[var(--peboz-ink-fg)] disabled:opacity-50"
                                    >
                                        {busy ? "创建中..." : "创建并切换"}
                                    </button>
                                </div>
                            </form>
                        ) : (
                            <button
                                type="button"
                                onClick={() => setCreating(true)}
                                className="flex w-full cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs text-[var(--peboz-muted)] transition-colors hover:bg-[var(--peboz-surface)] hover:text-[var(--peboz-ink)]"
                            >
                                <Plus className="h-3.5 w-3.5" />
                                <span>新建团队工作区</span>
                            </button>
                        )}
                    </div>
                </div>
            </FloatingPopover>
        </div>
    );
}
