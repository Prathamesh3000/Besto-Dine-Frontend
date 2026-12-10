import { describe, it, expect } from 'vitest';
import { buildAttentionItems, yesterdayYmd } from './needsAttentionItems';

const owner = { role: 'admin' };
const all = () => true;
const none = () => false;
const keys = (args) => buildAttentionItems(args).map((i) => i.key);

describe('buildAttentionItems', () => {
    it('is empty when nothing is wrong', () => {
        expect(keys({ user: owner, hasPermission: all, hasFeature: all, data: {} })).toEqual([]);
    });

    it('builds a row per problem, each with a target page', () => {
        const items = buildAttentionItems({
            user: owner, hasPermission: all, hasFeature: all,
            data: {
                liveOrders: [{ status: 'Overdue' }, { status: 'New' }],
                heldOrders: [{}, {}],
                customerRequests: [{ isOverdue: true }],
                reservations: [{ status: 'Pending' }, { status: 'Approved' }],
                inventorySummary: { outOfStock: 1, lowStock: 2 },
                refundsPending: 3,
                openClosingYesterday: true,
            },
        });
        expect(items.map((i) => i.key)).toEqual(['late', 'held', 'guests', 'bookings', 'stock', 'refunds', 'cash']);
        expect(items.every((i) => i.to.startsWith('/admin/'))).toBe(true);
        expect(items.find((i) => i.key === 'stock').title).toBe('1 out of stock, 2 running low');
    });

    it('hides rows for modules the user lacks', () => {
        const data = {
            liveOrders: [{ status: 'Delayed' }], heldOrders: [{}], customerRequests: [{}],
            reservations: [{ status: 'Pending' }], inventorySummary: { lowStock: 1 }, refundsPending: 1,
        };
        expect(keys({ user: { role: 'manager' }, hasPermission: none, hasFeature: none, data })).toEqual([]);
    });

    it('shows a trial row only in the last 7 days or when read-only', () => {
        const trial = (daysLeft) => ({ role: 'admin', tenant: { trialState: 'active', daysLeft } });
        expect(keys({ user: trial(20), hasPermission: all, hasFeature: all })).toEqual([]);
        expect(keys({ user: trial(5), hasPermission: all, hasFeature: all })).toEqual(['trial']);
    });
});

describe('yesterdayYmd', () => {
    it('crosses month boundaries', () => {
        expect(yesterdayYmd(new Date(2026, 11, 1, 10))).toBe('2026-11-30');
        expect(yesterdayYmd(new Date(2026, 0, 1, 10))).toBe('2025-12-31');
    });
});
