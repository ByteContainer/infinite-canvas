import React from "react";
import { Wallet } from "lucide-react";
import { formatHao } from "../api/money";
import { useEnterpriseStore } from "../store/use-enterprise-store";

/**
 * 画布全屏模式（左侧栏隐藏时）在顶部状态区静默展示当前工作区人民币可用余额，
 * 普通页面因左侧栏底部已展示余额，不重复显示。
 */
export function PebozCanvasBalanceHint() {
    const wallet = useEnterpriseStore((s) => s.wallet);
    if (!wallet) return null;

    return (
        <div
            data-testid="peboz-canvas-balance"
            className="inline-flex items-center gap-1.5 pr-1 text-xs text-[var(--peboz-muted)] peboz-nums"
        >
            <Wallet className="h-3.5 w-3.5" />
            <span>可用 {formatHao(wallet.availableM)}</span>
            {wallet.reservedM > 0 && (
                <span className="text-[var(--peboz-warn)]">· 预留 {formatHao(wallet.reservedM)}</span>
            )}
            <span className="ml-0.5 h-3.5 w-px bg-[var(--peboz-border-strong)]" aria-hidden="true" />
        </div>
    );
}
