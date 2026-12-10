import React, { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
    AlertTriangle,
    Download,
    Eye,
    Layers,
    RefreshCw,
    Search,
    Sparkles,
} from "lucide-react";
import { getEnterpriseClient } from "../api/client";
import { formatHao, parseYuanToHao } from "../api/money";
import type { EnterpriseTask, TaskStatus } from "../api/types";
import { getPebozTaskBridge } from "../shell/task-bridge";
import { useEnterpriseStore } from "../store/use-enterprise-store";
import {
    formatShortTime,
    formatTaskStatusLabel,
    getTaskStatusToneClass,
} from "./page-helpers";
import { TaskDetailModal } from "./task-detail-modal";
import { TaskReconcilePanel } from "./task-reconcile-panel";

type TaskFilter = "all" | "needs_reconcile" | "queued" | "succeeded" | "failed";

const STATUS_TABS: Array<{ id: TaskFilter; label: string }> = [
    { id: "all", label: "全部任务" },
    { id: "needs_reconcile", label: "待人工对账" },
    { id: "queued", label: "进行中" },
    { id: "succeeded", label: "已完成" },
    { id: "failed", label: "已失败" },
];

function matchStatusFilter(status: TaskStatus, filter: TaskFilter): boolean {
    if (filter === "all") return true;
    if (filter === "queued") return status === "queued" || status === "running";
    if (filter === "failed") return status === "failed" || status === "cancelled";
    return status === filter;
}

export function TasksPage() {
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const initialFilter = (searchParams.get("status") as TaskFilter) || "all";

    const session = useEnterpriseStore((s) => s.session);
    const workspaces = useEnterpriseStore((s) => s.workspaces);
    const activeWorkspaceId = useEnterpriseStore((s) => s.activeWorkspaceId);
    const tasks = useEnterpriseStore((s) => s.tasks);
    const refreshWorkspaceData = useEnterpriseStore((s) => s.refreshWorkspaceData);
    const simulateLocalTaskOutcome = useEnterpriseStore((s) => s.simulateLocalTaskOutcome);

    const activeWorkspace = workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0] ?? null;
    const canReconcile =
        session?.user.platformRole === "platform_admin" ||
        activeWorkspace?.role === "owner" ||
        activeWorkspace?.role === "admin";
    const isLocalMode = getEnterpriseClient().mode === "local";

    const [filter, setFilter] = useState<TaskFilter>(
        STATUS_TABS.some((t) => t.id === initialFilter) ? initialFilter : "all",
    );
    const [keyword, setKeyword] = useState("");
    const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
    const [reconcileTargetId, setReconcileTargetId] = useState<string | null>(null);
    const [reconcileYuan, setReconcileYuan] = useState("");
    const [reconcileNote, setReconcileNote] = useState("");
    const [busyTaskId, setBusyTaskId] = useState<string | null>(null);
    const [feedback, setFeedback] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

    const reconcileCount = useMemo(
        () => tasks.filter((t) => t.status === "needs_reconcile").length,
        [tasks],
    );
    const activeCount = useMemo(
        () => tasks.filter((t) => t.status === "queued" || t.status === "running").length,
        [tasks],
    );

    const filteredTasks = useMemo(() => {
        const q = keyword.trim().toLowerCase();
        return tasks.filter((task) => {
            if (!matchStatusFilter(task.status, filter)) return false;
            if (!q) return true;
            return (
                task.prompt.toLowerCase().includes(q) ||
                task.modelDisplayName.toLowerCase().includes(q) ||
                task.rawModelId.toLowerCase().includes(q) ||
                task.id.toLowerCase().includes(q) ||
                task.userName.toLowerCase().includes(q)
            );
        });
    }, [tasks, filter, keyword]);

    const selectedTask = tasks.find((t) => t.id === selectedTaskId) ?? null;

    const handleSelectFilter = (next: TaskFilter) => {
        setFilter(next);
        if (next === "all") setSearchParams({});
        else setSearchParams({ status: next });
    };

    const openReconcileForm = (task: EnterpriseTask) => {
        setReconcileTargetId(task.id);
        setReconcileYuan((task.estimatedM / 10000).toFixed(2));
        setReconcileNote("已核对上游厂商账单，按实扣结算");
        setFeedback(null);
    };

    const handleReconcile = async (task: EnterpriseTask, resolution: "settle" | "refund") => {
        setBusyTaskId(task.id);
        setFeedback(null);
        try {
            let actualChargedM: number | undefined;
            if (resolution === "settle") {
                const parsed = parseYuanToHao(reconcileYuan);
                if (parsed === null || parsed < 0) {
                    setFeedback({ kind: "error", text: "请输入合法的实扣人民币金额（支持 0）" });
                    setBusyTaskId(null);
                    return;
                }
                actualChargedM = parsed;
            }
            await getEnterpriseClient().reconcileTask(task.id, {
                resolution,
                actualChargedM,
                note: reconcileNote.trim() || undefined,
            });
            await refreshWorkspaceData();
            setReconcileTargetId(null);
            setFeedback({
                kind: "ok",
                text:
                    resolution === "settle"
                        ? `任务 ${task.id} 已人工结算，多余预留已退回工作区余额`
                        : `任务 ${task.id} 已全额退款至工作区可用余额`,
            });
        } catch (err) {
            setFeedback({
                kind: "error",
                text: err instanceof Error ? err.message : "对账操作失败",
            });
        } finally {
            setBusyTaskId(null);
        }
    };

    const handleDownload = (task: EnterpriseTask) => {
        const asset = task.resultAssets[0];
        if (!asset?.url) {
            setFeedback({ kind: "error", text: "该任务暂无可下载的成片原件" });
            return;
        }
        const link = document.createElement("a");
        link.href = asset.url;
        link.download = `${task.id}-${task.aspectRatio.replace(":", "x")}.png`;
        document.body.appendChild(link);
        link.click();
        link.remove();
    };

    const handleContinueAsReference = async (task: EnterpriseTask) => {
        const bridge = getPebozTaskBridge();
        if (!bridge) {
            navigate(`/create?prompt=${encodeURIComponent(task.prompt)}`);
            return;
        }
        setBusyTaskId(task.id);
        setFeedback(null);
        try {
            const route = await bridge.continueTaskInCreate(task);
            navigate(route);
        } catch (err) {
            setFeedback({
                kind: "error",
                text: err instanceof Error ? err.message : "载入参考素材失败，请稍后重试",
            });
        } finally {
            setBusyTaskId(null);
        }
    };

    const handleAddToCanvas = async (task: EnterpriseTask) => {
        const bridge = getPebozTaskBridge();
        if (!bridge) {
            navigate(`/canvas?sourceTask=${encodeURIComponent(task.id)}`);
            return;
        }
        setBusyTaskId(task.id);
        setFeedback(null);
        try {
            const { route } = await bridge.addTaskToCanvas(task);
            navigate(route);
        } catch (err) {
            setFeedback({
                kind: "error",
                text: err instanceof Error ? err.message : "加入画布失败，请稍后重试",
            });
        } finally {
            setBusyTaskId(null);
        }
    };

    return (
        <div className="h-full overflow-y-auto bg-[var(--peboz-bg)] px-6 py-7 text-[var(--peboz-ink)]">
            <div className="mx-auto max-w-[1160px] space-y-6">
                {/* 头部 */}
                <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--peboz-border)] pb-5">
                    <div>
                        <h1 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--peboz-ink)]">
                            任务中心
                        </h1>
                        <p className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-[var(--peboz-muted)] peboz-nums">
                            <span>{activeWorkspace?.name ?? "当前工作区"}</span>
                            <span aria-hidden="true">·</span>
                            <span>共 {tasks.length} 条任务</span>
                            <span aria-hidden="true">·</span>
                            <span>进行中 {activeCount} 条</span>
                            {reconcileCount > 0 && (
                                <>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-medium text-[var(--peboz-warn)]">
                                        待人工对账 {reconcileCount} 条
                                    </span>
                                </>
                            )}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={() => void refreshWorkspaceData()}
                        className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--peboz-border)] bg-[var(--peboz-card)] px-3 text-xs font-medium text-[var(--peboz-ink)] transition-colors hover:border-[var(--peboz-border-strong)] whitespace-nowrap shrink-0"
                    >
                        <RefreshCw className="h-3.5 w-3.5" />
                        <span>刷新状态</span>
                    </button>
                </header>

                {/* 筛选与搜索栏 */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div
                        role="tablist"
                        aria-label="任务状态筛选"
                        className="flex flex-wrap items-center gap-1 rounded-lg bg-[var(--peboz-surface)] p-1"
                    >
                        {STATUS_TABS.map((tab) => {
                            const active = filter === tab.id;
                            const countSuffix =
                                tab.id === "needs_reconcile" && reconcileCount > 0
                                    ? ` (${reconcileCount})`
                                    : "";
                            return (
                                <button
                                    key={tab.id}
                                    type="button"
                                    role="tab"
                                    aria-selected={active}
                                    onClick={() => handleSelectFilter(tab.id)}
                                    className={`cursor-pointer rounded-md px-2.5 py-1.5 text-xs transition-colors whitespace-nowrap shrink-0 ${
                                        active
                                            ? "bg-[var(--peboz-card)] font-medium text-[var(--peboz-ink)] shadow-xs"
                                            : "text-[var(--peboz-muted)] hover:text-[var(--peboz-ink)]"
                                    }`}
                                >
                                    {tab.label}
                                    {countSuffix}
                                </button>
                            );
                        })}
                    </div>
                    <div className="relative w-full sm:w-64">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--peboz-muted)]" />
                        <input
                            type="search"
                            value={keyword}
                            onChange={(e) => setKeyword(e.target.value)}
                            placeholder="搜索提示词、模型或任务号…"
                            aria-label="搜索任务"
                            className="h-9 w-full rounded-lg border border-[var(--peboz-border)] bg-[var(--peboz-card)] pl-8 pr-3 text-xs text-[var(--peboz-ink)] outline-none placeholder:text-[var(--peboz-muted)] focus:border-[var(--peboz-ink)]"
                        />
                    </div>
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

                {/* 任务列表 */}
                <section className="space-y-3" aria-label="生成任务列表">
                    {filteredTasks.length === 0 ? (
                        <div className="rounded-xl border border-[var(--peboz-border)] bg-[var(--peboz-card)] px-6 py-14 text-center">
                            <p className="text-sm font-medium text-[var(--peboz-ink)]">暂无匹配的生成任务</p>
                            <p className="mt-1 text-xs text-[var(--peboz-muted)]">
                                在首页、创作页或画布节点触发生成后，任务进度与人民币账务明细会自动同步到这里。
                            </p>
                            <button
                                type="button"
                                onClick={() => navigate("/create")}
                                className="mt-4 inline-flex h-9 cursor-pointer items-center rounded-lg bg-[var(--peboz-ink)] px-4 text-xs font-medium text-[var(--peboz-ink-fg)] hover:opacity-90"
                            >
                                前往创作页
                            </button>
                        </div>
                    ) : (
                        filteredTasks.map((task) => {
                            const isReconciling = reconcileTargetId === task.id;
                            const isBusy = busyTaskId === task.id;
                            return (
                                <article
                                    key={task.id}
                                    data-testid={`task-row-${task.id}`}
                                    className="rounded-xl border border-[var(--peboz-border)] bg-[var(--peboz-card)] p-4 transition-colors hover:border-[var(--peboz-border-strong)]"
                                >
                                    <div className="flex flex-wrap items-start justify-between gap-3">
                                        <div className="min-w-0 flex-1 space-y-1">
                                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                                                <span className="font-semibold text-[var(--peboz-ink)]">
                                                    {task.modelDisplayName}
                                                </span>
                                                <span className="font-mono text-[11px] text-[var(--peboz-muted)]">{task.rawModelId}</span>
                                                <span aria-hidden="true" className="text-[var(--peboz-muted)]">·</span>
                                                <span className="text-[var(--peboz-muted)]">{task.channelName}</span>
                                                <span aria-hidden="true" className="text-[var(--peboz-muted)]">·</span>
                                                <span className="font-mono text-[11px] text-[var(--peboz-muted)] peboz-nums">
                                                    {task.aspectRatio} ({task.width}×{task.height}) ×{task.quantity}
                                                </span>
                                            </div>
                                            <p className="line-clamp-2 text-sm text-[var(--peboz-ink)]">{task.prompt || "（无提示词）"}</p>
                                        </div>
                                        <div className="flex shrink-0 flex-col items-end gap-1 text-right">
                                            <span className={`text-xs ${getTaskStatusToneClass(task.status)}`}>
                                                {formatTaskStatusLabel(task.status)}
                                            </span>
                                            <span className="font-mono text-[11px] text-[var(--peboz-muted)] peboz-nums">
                                                {formatShortTime(task.createdAt)} · {task.userName}
                                            </span>
                                        </div>
                                    </div>

                                    {task.errorMessage && task.status !== "succeeded" && (
                                        <div className="mt-2.5 flex items-start gap-2 rounded-lg bg-[var(--peboz-surface)] px-3 py-2 text-xs text-[var(--peboz-warn)]">
                                            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                                            <span>{task.errorMessage}</span>
                                        </div>
                                    )}

                                    {/* 费用透明条 + 统一动作栏 */}
                                    <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--peboz-border)] pt-3">
                                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--peboz-muted)] peboz-nums">
                                            <span>预估 {formatHao(task.estimatedM)}</span>
                                            <span aria-hidden="true">·</span>
                                            <span>预留 {formatHao(task.reservedM)}</span>
                                            <span aria-hidden="true">·</span>
                                            <span className="font-medium text-[var(--peboz-ink)]">
                                                实扣 {task.chargedM === null ? "未知" : formatHao(task.chargedM)}
                                            </span>
                                            {task.releasedM > 0 && (
                                                <>
                                                    <span aria-hidden="true">·</span>
                                                    <span className="text-[var(--peboz-ok)]">
                                                        已退回 {formatHao(task.releasedM)}
                                                    </span>
                                                </>
                                            )}
                                        </div>

                                        <div className="flex flex-wrap items-center gap-1.5">
                                            <button
                                                type="button"
                                                onClick={() => setSelectedTaskId(task.id)}
                                                className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-md px-2.5 text-xs text-[var(--peboz-muted)] transition-colors hover:bg-[var(--peboz-surface)] hover:text-[var(--peboz-ink)]"
                                            >
                                                <Eye className="h-3.5 w-3.5" />
                                                <span>查看原任务</span>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => handleAddToCanvas(task)}
                                                className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-md px-2.5 text-xs text-[var(--peboz-muted)] transition-colors hover:bg-[var(--peboz-surface)] hover:text-[var(--peboz-ink)]"
                                            >
                                                <Layers className="h-3.5 w-3.5" />
                                                <span>加入当前画布</span>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => handleContinueAsReference(task)}
                                                className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-md px-2.5 text-xs text-[var(--peboz-muted)] transition-colors hover:bg-[var(--peboz-surface)] hover:text-[var(--peboz-ink)]"
                                            >
                                                <Sparkles className="h-3.5 w-3.5" />
                                                <span>作为参考继续</span>
                                            </button>
                                            <button
                                                type="button"
                                                disabled={!task.resultAssets.length}
                                                onClick={() => handleDownload(task)}
                                                className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-md px-2.5 text-xs text-[var(--peboz-muted)] transition-colors hover:bg-[var(--peboz-surface)] hover:text-[var(--peboz-ink)] disabled:cursor-not-allowed disabled:opacity-40"
                                            >
                                                <Download className="h-3.5 w-3.5" />
                                                <span>下载原件</span>
                                            </button>

                                            {task.status === "needs_reconcile" && canReconcile && (
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        isReconciling
                                                            ? setReconcileTargetId(null)
                                                            : openReconcileForm(task)
                                                    }
                                                    className="inline-flex h-8 cursor-pointer items-center rounded-md bg-[var(--peboz-ink)] px-3 text-xs font-medium text-[var(--peboz-ink-fg)] hover:opacity-90"
                                                >
                                                    {isReconciling ? "收起对账" : "人工对账"}
                                                </button>
                                            )}

                                            {isLocalMode && (task.status === "queued" || task.status === "running") && (
                                                <div className="ml-1 flex items-center gap-1 border-l border-[var(--peboz-border)] pl-2">
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            void simulateLocalTaskOutcome(task.id, {
                                                                status: "succeeded",
                                                                actualChargedM: task.estimatedM,
                                                            })
                                                        }
                                                        className="h-7 cursor-pointer rounded px-2 text-[11px] text-[var(--peboz-ok)] hover:bg-[var(--peboz-surface)]"
                                                    >
                                                        模拟完成
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            void simulateLocalTaskOutcome(task.id, {
                                                                status: "failed",
                                                                errorMessage: "上游推理服务返回 503，已自动全额退款",
                                                            })
                                                        }
                                                        className="h-7 cursor-pointer rounded px-2 text-[11px] text-[var(--peboz-danger)] hover:bg-[var(--peboz-surface)]"
                                                    >
                                                        模拟失败
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            void simulateLocalTaskOutcome(task.id, {
                                                                status: "needs_reconcile",
                                                                errorMessage: "供应商响应超时未返回计费回执，已保留冻结待核对",
                                                            })
                                                        }
                                                        className="h-7 cursor-pointer rounded px-2 text-[11px] text-[var(--peboz-warn)] hover:bg-[var(--peboz-surface)]"
                                                    >
                                                        转待对账
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    {/* 人工对账展开面板 */}
                                    {isReconciling && (
                                        <TaskReconcilePanel
                                            task={task}
                                            reconcileYuan={reconcileYuan}
                                            reconcileNote={reconcileNote}
                                            isBusy={isBusy}
                                            onChangeYuan={setReconcileYuan}
                                            onChangeNote={setReconcileNote}
                                            onRefund={() => void handleReconcile(task, "refund")}
                                            onSettle={() => void handleReconcile(task, "settle")}
                                        />
                                    )}
                                </article>
                            );
                        })
                    )}
                </section>
            </div>

            <TaskDetailModal
                task={selectedTask}
                onClose={() => setSelectedTaskId(null)}
                onContinueAsReference={handleContinueAsReference}
            />
        </div>
    );
}
