import React, { useEffect } from "react";
import { useEnterpriseStore } from "../store/use-enterprise-store";
import { AuthGateScreen } from "./auth-gate-screen";
import { QuoteConfirmDialog } from "./quote-confirm-dialog";

interface EnterpriseShellProps {
    children: React.ReactNode;
}

/**
 * PEBOZ Studio 企业壳层：
 * - 负责会话引导与未登录门禁
 * - 登录后直接透传原生工作台布局，并挂载全局“生成前报价确认弹窗”
 */
export function EnterpriseShell({ children }: EnterpriseShellProps) {
    const hydrated = useEnterpriseStore((s) => s.hydrated);
    const session = useEnterpriseStore((s) => s.session);
    const bootstrap = useEnterpriseStore((s) => s.bootstrap);

    useEffect(() => {
        void bootstrap();
    }, [bootstrap]);

    if (!hydrated) {
        return (
            <div className="flex h-dvh items-center justify-center bg-[var(--peboz-bg)] text-[var(--peboz-ink)]">
                <div className="flex items-center gap-2.5 text-sm font-medium tracking-[-0.02em]">
                    <span className="inline-flex size-5 items-center justify-center rounded-[5px] bg-[var(--peboz-ink)] text-[10px] font-bold text-[var(--peboz-ink-fg)]">
                        P
                    </span>
                    <span>PEBOZ Studio</span>
                </div>
            </div>
        );
    }

    if (!session) {
        return <AuthGateScreen />;
    }

    return (
        <>
            {children}
            <QuoteConfirmDialog />
        </>
    );
}
