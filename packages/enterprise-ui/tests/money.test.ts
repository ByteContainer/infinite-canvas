import test from "node:test";
import assert from "node:assert/strict";
import {
    calculateQuoteMath,
    formatHao,
    formatHaoDelta,
    HAO_PER_YUAN,
    parseYuanToHao,
} from "../src/api/money";

test("formatHao follows PEBOZ V1 display contract for zero, null, yuan, fen and hao", () => {
    assert.equal(formatHao(0), "¥0");
    assert.equal(formatHao(null), "未知");
    assert.equal(formatHao(undefined), "未知");
    assert.equal(formatHao(Number.NaN), "未知");
    assert.equal(formatHao(HAO_PER_YUAN), "¥1.00");
    assert.equal(formatHao(12_500), "¥1.25");
    assert.equal(formatHao(2_500), "¥0.25");
    assert.equal(formatHao(60), "¥0.006");
    assert.equal(formatHao(1), "¥0.0001");
    assert.equal(formatHao(-2_000), "-¥0.20");
});

test("formatHaoDelta prefixes positive numbers with + and keeps zero as ¥0", () => {
    assert.equal(formatHaoDelta(0), "¥0");
    assert.equal(formatHaoDelta(5_000), "+¥0.50");
    assert.equal(formatHaoDelta(-5_000), "-¥0.50");
});

test("parseYuanToHao converts valid yuan strings into exact integer hao", () => {
    assert.equal(parseYuanToHao("1"), 10_000);
    assert.equal(parseYuanToHao("0.25"), 2_500);
    assert.equal(parseYuanToHao("¥0.006"), 60);
    assert.equal(parseYuanToHao("128.5001"), 1_285_001);
    assert.equal(parseYuanToHao("0"), 0);
    assert.equal(parseYuanToHao("1.12345"), null);
    assert.equal(parseYuanToHao("abc"), null);
});

test("calculateQuoteMath computes reserve ceiling and enforces balance and monthly caps", () => {
    const ok = calculateQuoteMath({
        unitPriceM: 2_500,
        reserveMult: 1.2,
        quantity: 2,
        availableM: 100_000,
        workspaceMonthlyCapM: 500_000,
        workspaceMonthlySpentM: 100_000,
        memberMonthlyCapM: 200_000,
        memberMonthlySpentM: 50_000,
    });
    assert.equal(ok.estimatedM, 5_000);
    assert.equal(ok.reservedM, 6_000);
    assert.equal(ok.sufficient, true);
    assert.equal(ok.limitWarning, null);

    const lowBalance = calculateQuoteMath({
        unitPriceM: 10_000,
        reserveMult: 1.5,
        quantity: 2,
        availableM: 20_000,
        workspaceMonthlyCapM: null,
        workspaceMonthlySpentM: 0,
        memberMonthlyCapM: null,
        memberMonthlySpentM: 0,
    });
    assert.equal(lowBalance.reservedM, 30_000);
    assert.equal(lowBalance.sufficient, false);
    assert.match(lowBalance.limitWarning ?? "", /可用余额不足/);

    const memberCapHit = calculateQuoteMath({
        unitPriceM: 10_000,
        reserveMult: 1.2,
        quantity: 1,
        availableM: 500_000,
        workspaceMonthlyCapM: 1_000_000,
        workspaceMonthlySpentM: 0,
        memberMonthlyCapM: 100_000,
        memberMonthlySpentM: 95_000,
    });
    assert.equal(memberCapHit.sufficient, false);
    assert.match(memberCapHit.limitWarning ?? "", /个人月度消费限额/);
});
