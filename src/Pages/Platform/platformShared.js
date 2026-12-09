/**
 * Helpers shared by the BestoDine platform pages (Pages/Platform/*):
 * the marketing home at `/`, hotel self-signup at /register-restaurant
 * and the /request-demo page.
 */
import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { publicAPI } from '../../utils/api';
import { FEATURE_LABELS } from '../../utils/featureLabels';
import {
    CYCLE_KEYS, DEFAULT_GST_RATE, availableCyclesAcross, cycleSuffix, formatINR, maxSavingsFor, rowForCycle,
} from '../../utils/billingCycles';

export const PLATFORM_TITLE = 'BestoDine: Restaurant POS & QR Ordering System for Hotels';
// Kept under ~155 characters so search results do not truncate it.
export const PLATFORM_DESCRIPTION =
    'Restaurant POS for hotels and restaurants: QR table ordering, kitchen display, waiter app, hall bookings, GST billing and tips. Free for 7 days.';

/**
 * Set document.title + <meta name="description"> while a page is mounted,
 * restoring the previous values on unmount so the SPA's other pages keep
 * whatever they had.
 */
export function usePageMeta(title, description) {
    useEffect(() => {
        const prevTitle = document.title;
        let meta = document.querySelector('meta[name="description"]');
        const created = !meta;
        if (!meta) {
            meta = document.createElement('meta');
            meta.setAttribute('name', 'description');
            document.head.appendChild(meta);
        }
        const prevDesc = meta.getAttribute('content');
        document.title = title;
        if (description) meta.setAttribute('content', description);
        return () => {
            document.title = prevTitle;
            if (created) meta.remove();
            else if (prevDesc !== null) meta.setAttribute('content', prevDesc);
        };
    }, [title, description]);
}

/** Canonical public origin for absolute URLs in share tags and structured data. */
export const SITE_ORIGIN = 'https://bestodine.com'

/** Official BestoDine social profiles (footer links and Organization `sameAs`). */
export const SOCIAL_LINKS = [
    { name: 'Instagram', url: 'https://www.instagram.com/bestodine/' },
    { name: 'Facebook', url: 'https://www.facebook.com/profile.php?id=61587808109152' },
    { name: 'LinkedIn', url: 'https://www.linkedin.com/showcase/112057175/' },
];

/**
 * Search + share tags for a public page, set while it is mounted and restored on unmount:
 * <link rel="canonical">, Open Graph / Twitter title, description, url and image, and one
 * JSON-LD block (`jsonLd`: an object or array of schema.org objects). `path` is the page's
 * path ("/"); URLs are absolute because crawlers and share cards require it.
 */
export function useSeoHead({ path = '/', title, description, image = '/og-image.png', jsonLd = null }) {
    const jsonKey = jsonLd ? JSON.stringify(jsonLd) : '';
    useEffect(() => {
        const url = `${SITE_ORIGIN}${path}`;
        const abs = /^https?:/.test(image) ? image : `${SITE_ORIGIN}${image}`;
        const undo = [];
        const upsert = (selector, create, attrs) => {
            let el = document.head.querySelector(selector);
            const made = !el;
            if (!el) { el = create(); document.head.appendChild(el); }
            const prev = {};
            for (const [k, v] of Object.entries(attrs)) { prev[k] = el.getAttribute(k); el.setAttribute(k, v); }
            undo.push(() => {
                if (made) el.remove();
                else for (const [k, v] of Object.entries(prev)) (v === null ? el.removeAttribute(k) : el.setAttribute(k, v));
            });
        };
        const meta = (attr, key, content) => upsert(
            `meta[${attr}="${key}"]`,
            () => { const m = document.createElement('meta'); m.setAttribute(attr, key); return m; },
            { content },
        );
        upsert('link[rel="canonical"]', () => { const l = document.createElement('link'); l.setAttribute('rel', 'canonical'); return l; }, { href: url });
        if (title) { meta('property', 'og:title', title); meta('name', 'twitter:title', title); }
        if (description) { meta('property', 'og:description', description); meta('name', 'twitter:description', description); }
        meta('property', 'og:url', url);
        meta('property', 'og:image', abs);
        meta('name', 'twitter:image', abs);
        meta('name', 'twitter:card', 'summary_large_image');
        if (jsonKey) {
            // One <script> per schema.org object keeps each type separately valid.
            const blocks = JSON.parse(jsonKey);
            for (const block of (Array.isArray(blocks) ? blocks : [blocks])) {
                const sc = document.createElement('script');
                sc.type = 'application/ld+json';
                sc.setAttribute('data-seo', 'page');
                sc.textContent = JSON.stringify(block);
                document.head.appendChild(sc);
                undo.push(() => sc.remove());
            }
        }
        return () => undo.reverse().forEach((fn) => fn());
    }, [path, title, description, image, jsonKey]);
}

/** GET /public/plans → array (tolerates `{ data: [...] }` or a bare array). */
export function usePublicPlans() {
    return useQuery({
        queryKey: ['public', 'plans'],
        queryFn: async () => {
            const res = await publicAPI.getPlans();
            const body = res.data;
            const list = Array.isArray(body) ? body : (Array.isArray(body?.data) ? body.data : []);
            return list;
        },
        staleTime: 10 * 60 * 1000,
        retry: 1,
    });
}

const CYCLE_LABEL = { monthly: 'month', quarterly: 'quarter', yearly: 'year', annual: 'year', biennial: '2 years' };

/**
 * Price block of a public plan card for a billing cycle (monthly | annual |
 * biennial). Falls back to the plan's monthly list price when the plan has no
 * price for that cycle, so a catalogue without annual prices still renders.
 *
 * Returns { amount, per, cycle, fellBack, perMonth, savingsPct, total, gst, gstRate }
 * (money strings formatted; perMonth/savingsPct/total only for a real cycle row).
 */
export function formatPlanCyclePrice(plan, cycle = 'monthly') {
    const gstRate = Number.isFinite(Number(plan?.gstRate)) ? Number(plan.gstRate) : DEFAULT_GST_RATE;
    const row = rowForCycle(plan, cycle, gstRate);
    if (!row) {
        // No price for this cycle: show the monthly (legacy) price instead.
        const legacy = formatPlanPrice(plan);
        const monthlyRow = rowForCycle(plan, 'monthly', gstRate);
        return {
            ...legacy,
            ...(monthlyRow ? { amount: formatINR(monthlyRow.price), per: cycleSuffix('monthly') } : {}),
            cycle: 'monthly', fellBack: cycle !== 'monthly', perMonth: null, savingsPct: 0, total: null, gst: null, gstRate,
        };
    }
    return {
        amount: formatINR(row.price),
        per: cycleSuffix(row.cycle),
        cycle: row.cycle,
        fellBack: false,
        perMonth: row.cycle === 'monthly' ? null : formatINR(row.perMonthEquivalent),
        savingsPct: row.savingsPctVsMonthly || 0,
        total: formatINR(row.total),
        gst: formatINR(row.gst),
        gstRate,
    };
}

/** Cycles to offer in the public toggle, plus the best saving per cycle (from the data). */
export function publicCycleOptions(plans) {
    const cycles = availableCyclesAcross(plans);
    return CYCLE_KEYS.filter(c => cycles.includes(c)).map(c => ({
        cycle: c,
        savings: c === 'monthly' ? 0 : maxSavingsFor(plans, c),
    }));
}

/** { amount: '₹1,499', per: '/ month' } or { amount: 'Free', per: '' }. */
export function formatPlanPrice(plan) {
    const price = Number(plan?.price) || 0;
    if (price <= 0) return { amount: 'Free', per: '' };
    let amount;
    try {
        amount = new Intl.NumberFormat('en-IN', {
            style: 'currency', currency: plan?.currency || 'INR', maximumFractionDigits: 0,
        }).format(price);
    } catch {
        amount = `₹${price.toLocaleString('en-IN')}`;
    }
    const cycle = CYCLE_LABEL[plan?.billingCycle] || 'month';
    return { amount, per: `/ ${cycle}` };
}

// /public/plans sends limits as { branches, tables, staff, menuItems };
// the admin-side plan documents use maxBranches etc. — accept both.
const LIMIT_LABELS = [
    ['branches', 'maxBranches', 'branch', 'branches'],
    ['tables', 'maxTables', 'table', 'tables'],
    ['staff', 'maxStaff', 'staff account', 'staff accounts'],
    ['menuItems', 'maxMenuItems', 'menu item', 'menu items'],
];

/** Human-readable bullet list for a plan card: limits first, then features. */
export function planHighlights(plan, maxFeatures = 8) {
    const out = [];
    const limits = plan?.limits || {};
    for (const [key, legacyKey, one, many] of LIMIT_LABELS) {
        const v = Number(limits[key] ?? limits[legacyKey]);
        if (!Number.isFinite(v) || v <= 0) continue;
        if (v >= 100000) out.push(`Unlimited ${many}`);
        else out.push(`Up to ${v.toLocaleString('en-IN')} ${v === 1 ? one : many}`);
    }
    const features = plan?.features;
    let names = [];
    if (Array.isArray(features)) {
        names = features.map(f => (typeof f === 'string' ? (FEATURE_LABELS[f] || f) : (f?.label || f?.name))).filter(Boolean);
    } else if (features && typeof features === 'object') {
        names = Object.entries(features)
            .filter(([, v]) => v === true || v === 'basic' || v === 'standard' || v === 'advanced')
            .map(([k, v]) => {
                const label = FEATURE_LABELS[k];
                if (!label) return null;
                return typeof v === 'string' ? `${label} (${v})` : label;
            })
            .filter(Boolean);
    }
    return [...out, ...names.slice(0, maxFeatures)];
}

/** utm_* query params → { source, medium, campaign, term, content } (present keys only) or undefined. */
export function readUtm(search = window.location.search) {
    const params = new URLSearchParams(search);
    const utm = {};
    for (const key of ['source', 'medium', 'campaign', 'term', 'content']) {
        const v = params.get(`utm_${key}`);
        if (v) utm[key] = v.slice(0, 100);
    }
    return Object.keys(utm).length ? utm : undefined;
}
