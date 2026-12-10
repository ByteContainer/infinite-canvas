import React, { useCallback, useEffect, useState } from "react";
import { DownloadCloud, Plus, Power } from "lucide-react";
import { getEnterpriseClient } from "../api/client";
import { parseYuanToHao } from "../api/money";
import type {
    CatalogModelPreview,
    ChannelProviderType,
    EnterpriseModel,
    ModelChannel,
} from "../api/types";
import { useEnterpriseStore } from "../store/use-enterprise-store";
import { AdminModelPricingSection, type PriceRowDraft } from "./admin-model-pricing-section";
import { formatModalityLabel, formatProviderTypeLabel } from "./page-helpers";

export function AdminChannelsPanel() {
    const refreshWorkspaceData = useEnterpriseStore((s) => s.refreshWorkspaceData);

    const [channels, setChannels] = useState<ModelChannel[]>([]);
    const [models, setModels] = useState<EnterpriseModel[]>([]);
    const [loading, setLoading] = useState(true);
    const [feedback, setFeedback] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

    // 新增渠道表单
    const [createOpen, setCreateOpen] = useState(false);
    const [chName, setChName] = useState("");
    const [chType, setChType] = useState<ChannelProviderType>("openai_compat");
    const [chBaseUrl, setChBaseUrl] = useState("");
    const [chApiKey, setChApiKey] = useState("");
    const [createBusy, setCreateBusy] = useState(false);

    // 只读上游目录预览
    const [catalogChannel, setCatalogChannel] = useState<ModelChannel | null>(null);
    const [catalogItems, setCatalogItems] = useState<CatalogModelPreview[]>([]);
    const [catalogBusy, setCatalogBusy] = useState(false);
    const [selectedRawIds, setSelectedRawIds] = useState<Record<string, boolean>>({});
    const [displayNameDrafts, setDisplayNameDrafts] = useState<Record<string, string>>({});
    const [importBusy, setImportBusy] = useState(false);

    // 模型价格编辑草稿
    const [priceDrafts, setPriceDrafts] = useState<Record<string, PriceRowDraft[]>>({});
    const [savingModelId, setSavingModelId] = useState<string | null>(null);

    const loadAll = useCallback(async () => {
        setLoading(true);
        try {
            const client = getEnterpriseClient();
            const [chList, mList] = await Promise.all([
                client.listChannels(),
                client.listAvailableModels(),
            ]);
            setChannels(chList);
            setModels(mList);
            const nextDrafts: Record<string, PriceRowDraft[]> = {};
            for (const m of mList) {
                nextDrafts[m.id] = m.prices.map((p) => ({
                    specKey: p.specKey,
                    label: p.label,
                    yuan: String(p.unitPriceM / 10000),
                    reserveMult: String(p.reserveMult),
                }));
            }
            setPriceDrafts(nextDrafts);
        } catch (err) {
            setFeedback({ kind: "error", text: err instanceof Error ? err.message : "加载渠道与模型失败" });
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void loadAll();
    }, [loadAll]);

    const handleCreateChannel = async (event: React.FormEvent) => {
        event.preventDefault();
        if (!chName.trim() || !chBaseUrl.trim() || !chApiKey.trim()) {
            setFeedback({ kind: "error", text: "请完整填写渠道名称、服务地址和 API Key" });
            return;
        }
        setCreateBusy(true);
        setFeedback(null);
        try {
            await getEnterpriseClient().createChannel({
                name: chName.trim(),
                providerType: chType,
                baseUrl: chBaseUrl.trim(),
                apiKey: chApiKey.trim(),
            });
            setChName("");
            setChBaseUrl("");
            setChApiKey("");
            setCreateOpen(false);
            await loadAll();
            setFeedback({ kind: "ok", text: "模型渠道已创建，点击「拉取上游目录」即可预览并按需导入模型" });
        } catch (err) {
            setFeedback({ kind: "error", text: err instanceof Error ? err.message : "创建渠道失败" });
        } finally {
            setCreateBusy(false);
        }
    };

    const handleToggleChannel = async (channel: ModelChannel) => {
        setFeedback(null);
        try {
            await getEnterpriseClient().toggleChannel(channel.id, !channel.enabled);
            await loadAll();
            await refreshWorkspaceData();
            setFeedback({
                kind: "ok",
                text: `渠道「${channel.name}」已${channel.enabled ? "停用" : "启用"}`,
            });
        } catch (err) {
            setFeedback({ kind: "error", text: err instanceof Error ? err.message : "切换状态失败" });
        }
    };

    const handleFetchCatalog = async (channel: ModelChannel) => {
        setCatalogChannel(channel);
        setCatalogBusy(true);
        setCatalogItems([]);
        setSelectedRawIds({});
        setFeedback(null);
        try {
            const list = await getEnterpriseClient().fetchChannelCatalog(channel.id);
            setCatalogItems(list);
            const nameMap: Record<string, string> = {};
            for (const item of list) {
                nameMap[item.rawModelId] = item.suggestedDisplayName;
            }
            setDisplayNameDrafts(nameMap);
        } catch (err) {
            setFeedback({ kind: "error", text: err instanceof Error ? err.message : "拉取上游目录失败" });
        } finally {
            setCatalogBusy(false);
        }
    };

    const selectedCount = Object.values(selectedRawIds).filter(Boolean).length;

    const handleImportSelected = async () => {
        if (!catalogChannel || selectedCount === 0 || importBusy) return;
        const toImport = catalogItems
            .filter((item) => selectedRawIds[item.rawModelId] && !item.alreadyImported)
            .map((item) => ({
                rawModelId: item.rawModelId,
                displayName: (displayNameDrafts[item.rawModelId] || item.suggestedDisplayName).trim(),
                modality: item.modality,
            }));
        if (toImport.length === 0) return;

        setImportBusy(true);
        setFeedback(null);
        try {
            await getEnterpriseClient().importChannelModels(catalogChannel.id, toImport);
            await loadAll();
            await refreshWorkspaceData();
            // 刷新预览列表标记 alreadyImported
            const updatedCatalog = await getEnterpriseClient().fetchChannelCatalog(catalogChannel.id);
            setCatalogItems(updatedCatalog);
            setSelectedRawIds({});
            setFeedback({
                kind: "ok",
                text: `已导入 ${toImport.length} 个模型，工作台原生模型选择器已自动同步`,
            });
        } catch (err) {
            setFeedback({ kind: "error", text: err instanceof Error ? err.message : "导入模型失败" });
        } finally {
            setImportBusy(false);
        }
    };

    const handleSaveModelPrices = async (model: EnterpriseModel) => {
        const rows = priceDrafts[model.id] ?? [];
        const payload = [];
        for (const row of rows) {
            const unitPriceM = parseYuanToHao(row.yuan);
            const reserveMult = Number(row.reserveMult);
            if (unitPriceM === null || unitPriceM < 0) {
                setFeedback({ kind: "error", text: `${model.displayName} 的规格「${row.label}」单价格式不正确` });
                return;
            }
            if (!Number.isFinite(reserveMult) || reserveMult < 1 || reserveMult > 5) {
                setFeedback({ kind: "error", text: "预留倍率需在 1.0 至 5.0 之间" });
                return;
            }
            payload.push({
                specKey: row.specKey,
                label: row.label,
                unitPriceM,
                reserveMult,
            });
        }

        setSavingModelId(model.id);
        setFeedback(null);
        try {
            await getEnterpriseClient().updateModelPrices(model.id, payload);
            await loadAll();
            await refreshWorkspaceData();
            setFeedback({ kind: "ok", text: `已保存「${model.displayName}」人民币定价` });
        } catch (err) {
            setFeedback({ kind: "error", text: err instanceof Error ? err.message : "保存定价失败" });
        } finally {
            setSavingModelId(null);
        }
    };

    return (
        <div className="space-y-6">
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

            {/* 模型渠道列表 */}
            <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h2 className="text-sm font-semibold">上游模型渠道</h2>
                        <p className="mt-0.5 text-xs text-[var(--peboz-muted)]">
                            API Key 仅后端加密托管；拉取上游目录仅作只读预览，不会自动开放未勾选模型。
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={() => setCreateOpen((v) => !v)}
                        className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-[var(--peboz-ink)] px-3 text-xs font-medium text-[var(--peboz-ink-fg)] hover:opacity-90"
                    >
                        <Plus className="h-3.5 w-3.5" />
                        <span>{createOpen ? "收起表单" : "新增渠道"}</span>
                    </button>
                </div>

                {createOpen && (
                    <form
                        onSubmit={(e) => void handleCreateChannel(e)}
                        className="rounded-xl border border-[var(--peboz-border-strong)] bg-[var(--peboz-card)] p-4"
                    >
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                            <label className="block sm:col-span-3">
                                <span className="text-[11px] text-[var(--peboz-muted)]">渠道名称</span>
                                <input
                                    type="text"
                                    value={chName}
                                    onChange={(e) => setChName(e.target.value)}
                                    placeholder="例如：火山方舟华东"
                                    className="mt-1 h-8 w-full rounded-md border border-[var(--peboz-border)] bg-[var(--peboz-bg)] px-2.5 text-xs outline-none focus:border-[var(--peboz-ink)]"
                                />
                            </label>
                            <label className="block sm:col-span-2">
                                <span className="text-[11px] text-[var(--peboz-muted)]">协议类型</span>
                                <select
                                    value={chType}
                                    onChange={(e) => setChType(e.target.value as ChannelProviderType)}
                                    className="mt-1 h-8 w-full rounded-md border border-[var(--peboz-border)] bg-[var(--peboz-bg)] px-2 text-xs outline-none"
                                >
                                    <option value="openai_compat">OpenAI 兼容</option>
                                    <option value="volcengine_ark">火山方舟 Ark</option>
                                    <option value="minimax">MiniMax</option>
                                    <option value="custom">自定义协议</option>
                                </select>
                            </label>
                            <label className="block sm:col-span-4">
                                <span className="text-[11px] text-[var(--peboz-muted)]">Base URL</span>
                                <input
                                    type="url"
                                    value={chBaseUrl}
                                    onChange={(e) => setChBaseUrl(e.target.value)}
                                    placeholder="https://api.example.com/v1"
                                    className="mt-1 h-8 w-full rounded-md border border-[var(--peboz-border)] bg-[var(--peboz-bg)] px-2.5 font-mono text-xs outline-none focus:border-[var(--peboz-ink)]"
                                />
                            </label>
                            <label className="block sm:col-span-3">
                                <span className="text-[11px] text-[var(--peboz-muted)]">上游 API Key</span>
                                <input
                                    type="password"
                                    value={chApiKey}
                                    onChange={(e) => setChApiKey(e.target.value)}
                                    placeholder="sk-..."
                                    className="mt-1 h-8 w-full rounded-md border border-[var(--peboz-border)] bg-[var(--peboz-bg)] px-2.5 font-mono text-xs outline-none focus:border-[var(--peboz-ink)]"
                                />
                            </label>
                        </div>
                        <div className="mt-3 flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setCreateOpen(false)}
                                className="h-8 cursor-pointer rounded-md border border-[var(--peboz-border)] px-3 text-xs text-[var(--peboz-muted)]"
                            >
                                取消
                            </button>
                            <button
                                type="submit"
                                disabled={createBusy}
                                className="h-8 cursor-pointer rounded-md bg-[var(--peboz-ink)] px-3.5 text-xs font-medium text-[var(--peboz-ink-fg)] disabled:opacity-50"
                            >
                                {createBusy ? "保存中…" : "创建渠道"}
                            </button>
                        </div>
                    </form>
                )}

                <div className="divide-y divide-[var(--peboz-border)] rounded-xl border border-[var(--peboz-border)] bg-[var(--peboz-card)]">
                    {loading ? (
                        <div className="px-4 py-8 text-center text-xs text-[var(--peboz-muted)]">加载渠道中…</div>
                    ) : (
                        channels.map((ch) => (
                            <div
                                key={ch.id}
                                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 text-xs"
                            >
                                <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="font-semibold text-[var(--peboz-ink)]">{ch.name}</span>
                                        <span className="text-[var(--peboz-muted)]">
                                            {formatProviderTypeLabel(ch.providerType)}
                                        </span>
                                        <span aria-hidden="true" className="text-[var(--peboz-muted)]">
                                            ·
                                        </span>
                                        <span
                                            className={
                                                ch.enabled
                                                    ? "text-[var(--peboz-ok)]"
                                                    : "text-[var(--peboz-muted)]"
                                            }
                                        >
                                            {ch.enabled ? "已启用" : "已停用"}
                                        </span>
                                    </div>
                                    <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-[11px] text-[var(--peboz-muted)]">
                                        <span>{ch.baseUrl}</span>
                                        <span aria-hidden="true">·</span>
                                        <span>密钥 {ch.apiKeyMasked}</span>
                                        <span aria-hidden="true">·</span>
                                        <span className="peboz-nums">已导入 {ch.importedModelCount} 个模型</span>
                                    </div>
                                </div>
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() => void handleFetchCatalog(ch)}
                                        className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-[var(--peboz-border)] px-2.5 text-xs text-[var(--peboz-ink)] hover:bg-[var(--peboz-surface)]"
                                    >
                                        <DownloadCloud className="h-3.5 w-3.5" />
                                        <span>拉取上游目录</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => void handleToggleChannel(ch)}
                                        className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-md border border-[var(--peboz-border)] px-2.5 text-xs text-[var(--peboz-muted)] hover:text-[var(--peboz-ink)]"
                                    >
                                        <Power className="h-3.5 w-3.5" />
                                        <span>{ch.enabled ? "停用" : "启用"}</span>
                                    </button>
                                </div>
                            </div>
                        ))
                    )}
                </div>
            </section>

            {/* 只读目录预览 + 显式勾选导入 */}
            {catalogChannel && (
                <section className="rounded-xl border border-[var(--peboz-border-strong)] bg-[var(--peboz-card)] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--peboz-border)] pb-3">
                        <div>
                            <h3 className="text-sm font-semibold">
                                上游目录预览 · {catalogChannel.name}
                            </h3>
                            <p className="mt-0.5 text-xs text-[var(--peboz-muted)]">
                                此列表仅为实时只读预览，未勾选的模型不会落库或暴露给成员。
                            </p>
                        </div>
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={() => setCatalogChannel(null)}
                                className="h-8 cursor-pointer rounded-md border border-[var(--peboz-border)] px-3 text-xs text-[var(--peboz-muted)]"
                            >
                                关闭预览
                            </button>
                            <button
                                type="button"
                                disabled={selectedCount === 0 || importBusy}
                                onClick={() => void handleImportSelected()}
                                className="h-8 cursor-pointer rounded-md bg-[var(--peboz-ink)] px-3.5 text-xs font-medium text-[var(--peboz-ink-fg)] hover:opacity-90 disabled:opacity-40"
                            >
                                {importBusy ? "导入中…" : `导入选中模型 (${selectedCount})`}
                            </button>
                        </div>
                    </div>

                    {catalogBusy ? (
                        <div className="py-6 text-center text-xs text-[var(--peboz-muted)]">
                            正在向 {catalogChannel.name} 拉取上游模型目录…
                        </div>
                    ) : (
                        <div className="mt-3 divide-y divide-[var(--peboz-border)]">
                            {catalogItems.map((item) => {
                                const checked = Boolean(selectedRawIds[item.rawModelId]);
                                return (
                                    <div
                                        key={item.rawModelId}
                                        className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-xs"
                                    >
                                        <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5">
                                            <input
                                                type="checkbox"
                                                disabled={item.alreadyImported}
                                                checked={item.alreadyImported || checked}
                                                onChange={(e) =>
                                                    setSelectedRawIds((prev) => ({
                                                        ...prev,
                                                        [item.rawModelId]: e.target.checked,
                                                    }))
                                                }
                                                className="h-4 w-4 accent-[var(--peboz-ink)]"
                                            />
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-2">
                                                    <span className="font-mono text-[11px] text-[var(--peboz-ink)]">
                                                        {item.rawModelId}
                                                    </span>
                                                    <span className="text-[var(--peboz-muted)]">
                                                        · {formatModalityLabel(item.modality)}
                                                    </span>
                                                    {item.alreadyImported && (
                                                        <span className="text-[11px] text-[var(--peboz-ok)]">
                                                            · 已导入
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </label>
                                        <input
                                            type="text"
                                            disabled={item.alreadyImported}
                                            aria-label={`${item.rawModelId} 展示名称`}
                                            value={displayNameDrafts[item.rawModelId] ?? item.suggestedDisplayName}
                                            onChange={(e) =>
                                                setDisplayNameDrafts((prev) => ({
                                                    ...prev,
                                                    [item.rawModelId]: e.target.value,
                                                }))
                                            }
                                            className="h-8 w-52 rounded-md border border-[var(--peboz-border)] bg-[var(--peboz-bg)] px-2.5 text-xs outline-none focus:border-[var(--peboz-ink)] disabled:opacity-50"
                                        />
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </section>
            )}

            <AdminModelPricingSection
                models={models}
                priceDrafts={priceDrafts}
                savingModelId={savingModelId}
                onChangeDraft={(modelId, idx, patch) => {
                    setPriceDrafts((prev) => ({
                        ...prev,
                        [modelId]: prev[modelId].map((row, i) =>
                            i === idx ? { ...row, ...patch } : row,
                        ),
                    }));
                }}
                onSave={(model) => void handleSaveModelPrices(model)}
            />
        </div>
    );
}
