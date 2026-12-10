import { describe, it, expect } from 'vitest';
import { adminLandingPath } from './adminLanding';

describe('adminLandingPath', () => {
    it('owner and unknown users land on Today', () => {
        expect(adminLandingPath({ role: 'admin' })).toBe('/admin/dashboard');
        expect(adminLandingPath(null)).toBe('/admin/dashboard');
    });
    it('manager with oversight permissions lands on Today', () => {
        expect(adminLandingPath({ role: 'manager', permissions: { addOrders: true, manageStaff: true } })).toBe('/admin/dashboard');
        expect(adminLandingPath({ role: 'manager', permissions: { addOrders: true, tables: true } })).toBe('/admin/dashboard');
    });
    it('counter-type manager lands on Orders, else Payments', () => {
        expect(adminLandingPath({ role: 'manager', permissions: { addOrders: true, viewPayments: true } })).toBe('/admin/orders');
        expect(adminLandingPath({ role: 'manager', permissions: { viewPayments: true } })).toBe('/admin/payments');
    });
    it('manager with no relevant permissions falls back to Today', () => {
        expect(adminLandingPath({ role: 'manager', permissions: {} })).toBe('/admin/dashboard');
        expect(adminLandingPath({ role: 'manager' })).toBe('/admin/dashboard');
    });
});
