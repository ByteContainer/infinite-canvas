/**
 * PEBOZ Studio V1 人民币「毫」精度金额运算与格式化工具。
 * 基准：10000 毫 = ¥1.00，100 毫 = ¥0.01，1 毫 = ¥0.0001。
 * 展示契约：零金额显示 "¥0"，NULL/undefined（无回执）显示 "未知"。
 */

export const HAO_PER_YUAN = 10_000;
export const HAO_PER_FEN = 100;

export function formatHao(amountM: number | null | undefined): string {
    if (amountM === null || amountM === undefined || !Number.isFinite(amountM)) {
        return "未知";
    }
    const rounded = Math.round(amountM);
    if (rounded === 0) return "¥0";

    const negative = rounded < 0;
    const abs = Math.abs(rounded);
    const yuan = Math.floor(abs / HAO_PER_YUAN);
    const frac = abs % HAO_PER_YUAN;

    if (frac === 0) {
        return `${negative ? "-" : ""}¥${yuan}.00`;
    }

    const fracStr = String(frac).padStart(4, "0");
    // 至少保留 2 位小数；若后 2 位非零（厘/毫级单价，如 ¥0.006），去掉末尾多余的 0。
    const trimmed = fracStr.endsWith("00")
        ? fracStr.slice(0, 2)
        : fracStr.replace(/0+$/, "");

    return `${negative ? "-" : ""}¥${yuan}.${trimmed}`;
}

export function formatHaoDelta(deltaM: number): string {
    const rounded = Math.round(deltaM);
    if (rounded === 0) return "¥0";
    if (rounded > 0) return `+${formatHao(rounded)}`;
    return formatHao(rounded);
}

/**
 * 将用户输入的人民币元字符串/数值转为整数毫，非法输入返回 null。
 */
export function parseYuanToHao(input: string | number): number | null {
    const raw = typeof input === "number" ? String(input) : input.trim().replace(/^¥/, "");
    if (!raw || !/^-?\d+(\.\d{1,4})?$/.test(raw)) return null;
    const negative = raw.startsWith("-");
    const unsigned = negative ? raw.slice(1) : raw;
    const [wholePart, fracPart = ""] = unsigned.split(".");
    const whole = Number.parseInt(wholePart, 10);
    const frac = Number.parseInt(fracPart.padEnd(4, "0"), 10);
    const total = whole * HAO_PER_YUAN + frac;
    if (!Number.isSafeInteger(total)) return null;
    return negative ? -total : total;
}

export interface QuoteMathInput {
    unitPriceM: number;
    reserveMult: number;
    quantity: number;
    availableM: number;
    workspaceMonthlyCapM: number | null;
    workspaceMonthlySpentM: number;
    memberMonthlyCapM: number | null;
    memberMonthlySpentM: number;
}

export interface QuoteMathResult {
    estimatedM: number;
    reservedM: number;
    sufficient: boolean;
    limitWarning: string | null;
}

/**
 * 统一报价与预留上限计算：
 * - estimatedM = unitPriceM * quantity
 * - reservedM  = ceil(estimatedM * max(1, reserveMult))
 * - 依次校验可用余额、工作区月度限额与成员月度限额
 */
export function calculateQuoteMath(input: QuoteMathInput): QuoteMathResult {
    const qty = Math.max(1, Math.floor(input.quantity));
    const unit = Math.max(0, Math.round(input.unitPriceM));
    const mult = Math.max(1, input.reserveMult);

    const estimatedM = unit * qty;
    const reservedM = Math.ceil(estimatedM * mult);

    if (input.availableM < reservedM) {
        return {
            estimatedM,
            reservedM,
            sufficient: false,
            limitWarning: `工作区可用余额不足，本次需预留 ${formatHao(reservedM)}，当前可用 ${formatHao(input.availableM)}`,
        };
    }

    if (
        input.workspaceMonthlyCapM !== null &&
        input.workspaceMonthlySpentM + reservedM > input.workspaceMonthlyCapM
    ) {
        return {
            estimatedM,
            reservedM,
            sufficient: false,
            limitWarning: `超出工作区月度消费上限（${formatHao(input.workspaceMonthlyCapM)}）`,
        };
    }

    if (
        input.memberMonthlyCapM !== null &&
        input.memberMonthlySpentM + reservedM > input.memberMonthlyCapM
    ) {
        return {
            estimatedM,
            reservedM,
            sufficient: false,
            limitWarning: `超出个人月度消费限额（${formatHao(input.memberMonthlyCapM)}）`,
        };
    }

    return {
        estimatedM,
        reservedM,
        sufficient: true,
        limitWarning: null,
    };
}
