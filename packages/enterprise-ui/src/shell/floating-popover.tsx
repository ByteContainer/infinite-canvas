import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

interface FloatingPopoverProps {
    open: boolean;
    anchorEl: HTMLElement | null;
    placement?: "bottom-start" | "top-start" | "right-end";
    width?: number;
    onClose: () => void;
    children: React.ReactNode;
}

/**
 * Portal 悬浮浮层：挂载到 document.body，彻底避免被侧栏 overflow-hidden 裁切，
 * 并自动根据视口边缘微调位置。
 */
export function FloatingPopover({
    open,
    anchorEl,
    placement = "top-start",
    width = 272,
    onClose,
    children,
}: FloatingPopoverProps) {
    const panelRef = useRef<HTMLDivElement>(null);
    const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

    useLayoutEffect(() => {
        if (!open || !anchorEl) {
            setPos(null);
            return;
        }
        const update = () => {
            const rect = anchorEl.getBoundingClientRect();
            const panelHeight = panelRef.current?.offsetHeight ?? 220;
            const margin = 8;
            let left = rect.left;
            let top = rect.bottom + 6;

            if (placement === "top-start") {
                top = Math.max(margin, rect.top - panelHeight - 6);
                left = rect.left;
            } else if (placement === "right-end") {
                left = rect.right + 8;
                top = Math.max(margin, Math.min(window.innerHeight - panelHeight - margin, rect.bottom - panelHeight));
            } else {
                top = Math.min(window.innerHeight - panelHeight - margin, rect.bottom + 6);
                left = rect.left;
            }

            left = Math.max(margin, Math.min(window.innerWidth - width - margin, left));
            setPos({ top, left });
        };

        update();
        const raf = window.requestAnimationFrame(update);
        window.addEventListener("resize", update);
        return () => {
            window.cancelAnimationFrame(raf);
            window.removeEventListener("resize", update);
        };
    }, [open, anchorEl, placement, width]);

    useEffect(() => {
        if (!open) return;
        const onMouseDown = (event: MouseEvent) => {
            const target = event.target as Node;
            if (panelRef.current?.contains(target) || anchorEl?.contains(target)) return;
            onClose();
        };
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") onClose();
        };
        window.addEventListener("mousedown", onMouseDown);
        window.addEventListener("keydown", onKeyDown);
        return () => {
            window.removeEventListener("mousedown", onMouseDown);
            window.removeEventListener("keydown", onKeyDown);
        };
    }, [open, anchorEl, onClose]);

    if (!open || !anchorEl || typeof document === "undefined") return null;

    return createPortal(
        <div
            ref={panelRef}
            style={{
                position: "fixed",
                top: pos ? `${pos.top}px` : "-9999px",
                left: pos ? `${pos.left}px` : "-9999px",
                width: `${width}px`,
                visibility: pos ? "visible" : "hidden",
            }}
            className="z-[1050] rounded-xl border border-[var(--peboz-border-strong)] bg-[var(--peboz-card)] p-2 text-xs text-[var(--peboz-ink)] shadow-[var(--peboz-elevated-shadow)] backdrop-blur-md"
        >
            {children}
        </div>,
        document.body,
    );
}
