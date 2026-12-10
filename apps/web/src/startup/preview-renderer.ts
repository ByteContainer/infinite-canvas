/**
 * 本地联调模式单色成片预览渲染器（严格保持目标宽高比），
 * 供企业 ModelAdapter 与 Task -> Create / Canvas 跨页直达共用。
 */

export function renderLocalPreviewPng(params: {
    width: number;
    height: number;
    modelName: string;
    aspectRatio: string;
    prompt: string;
    taskId: string;
}): string {
    const safeW = Math.max(1, params.width || 1024);
    const safeH = Math.max(1, params.height || 1024);
    const scale = Math.min(1, 1024 / Math.max(safeW, safeH));
    const w = Math.max(320, Math.round(safeW * scale));
    const h = Math.max(320, Math.round(safeH * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return "";

    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, "#f7f7f8");
    grad.addColorStop(1, "#e8e8ec");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = "rgba(17, 17, 17, 0.05)";
    ctx.lineWidth = 1;
    const step = 48;
    for (let x = step; x < w; x += step) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
    }
    for (let y = step; y < h; y += step) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
    }

    const pad = Math.round(Math.min(w, h) * 0.09);
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "rgba(17, 17, 17, 0.10)";
    ctx.fillRect(pad, pad, w - pad * 2, h - pad * 2);
    ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);

    ctx.fillStyle = "#111111";
    ctx.font = '600 18px "SF Pro Display","PingFang SC",sans-serif';
    ctx.fillText("PEBOZ STUDIO · PREVIEW", pad + 28, pad + 44);

    ctx.fillStyle = "#666669";
    ctx.font = '400 14px "SF Mono",ui-monospace,monospace';
    ctx.fillText(
        `${params.modelName}  ·  ${params.aspectRatio}  ·  ${safeW}×${safeH} px`,
        pad + 28,
        pad + 72,
    );

    ctx.fillStyle = "#111111";
    ctx.font = '500 22px "SF Pro Display","PingFang SC",sans-serif';
    const maxLineW = w - pad * 2 - 56;
    const text = params.prompt.trim() || "PEBOZ Studio Visual Output";
    const lines: string[] = [];
    let current = "";
    for (const ch of text) {
        const test = current + ch;
        if (ctx.measureText(test).width > maxLineW && current) {
            lines.push(current);
            current = ch;
            if (lines.length >= 4) break;
        } else {
            current = test;
        }
    }
    if (current && lines.length < 4) lines.push(current);
    lines.forEach((line, idx) => {
        ctx.fillText(line, pad + 28, Math.round(h * 0.48) + idx * 34);
    });

    ctx.fillStyle = "#8a8a90";
    ctx.font = '400 12px "SF Mono",ui-monospace,monospace';
    ctx.fillText(`TASK ${params.taskId}`, pad + 28, h - pad - 24);

    return canvas.toDataURL("image/png");
}

export async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
    const response = await fetch(dataUrl);
    return response.blob();
}
