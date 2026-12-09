// BestoDine PLATFORM home — route `/`. Marketing page for hotel and restaurant
// owners plus a "find a restaurant" search for diners. Each restaurant's own
// page lives at /:slug (Pages/Restaurant/RestaurantLandingPage.jsx).
//
// Design: "the control room for hotel dining" (approved 2026-12-03). A dark,
// glassy page in the logo orange (#FE8301) for the product story (hero with a
// simulated live order console, module switcher on real screens, how it
// starts, three things only BestoDine does) with light "paper" panels for the
// parts people read slowly and compare (pricing, straight answers, search), so
// the pricing logic, test ids and strings are unchanged from the earlier page.
// Styling: fx.css (scoped under .fx) + Tailwind inside the paper panels.
//
// Honesty rules: the console is labelled "Sample data"; no screenshots are
// faked (no real guest-phone or bill captures exist, so none are shown);
// Zomato/Swiggy, Tally and offline billing are never claimed (see the answers).
import React, { useEffect, useId, useRef, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
    QrCode, ChefHat, Users, CalendarDays, Wallet, CreditCard, Building2, Boxes, BarChart3,
    MonitorSmartphone, Globe, Languages, Search, MapPin, ArrowRight, CheckCircle2,
    Loader2, Store, ChevronDown, Menu as MenuIcon, X, Download, Monitor,
} from 'lucide-react';
import { useAuth } from '../../Context/AuthContext';
import { staffHomePath } from '../../utils/roleRouting';
import { publicAPI } from '../../utils/api';
import { resolveImageUrl } from '../../utils/image';
import { getPublicAppOrigin } from '../../utils/customerLinks';
import { getCTA, hasTrial, trialDaysOf } from '../../utils/planCta';
import { cycleSuffix, formatINR, rowForCycle } from '../../utils/billingCycles';
import useDebouncedValue from '../../hooks/useDebouncedValue';
import DesktopDownloadLink from '../../Components/Common/DesktopDownloadLink';
import {
    PLATFORM_TITLE, PLATFORM_DESCRIPTION, SITE_ORIGIN, SOCIAL_LINKS, usePageMeta, useSeoHead, usePublicPlans, formatPlanCyclePrice, publicCycleOptions, planHighlights,
} from './platformShared';
import './evening.css';
import './fx.css';

// ── Tokens for the light "paper" panels (pricing, answers, search) ────────
const INK = 'text-[#101828]';
const MUTED = 'text-[#475467]';
const HAIR = 'border-[#EAECF0]';
const display = 'font-display font-medium tracking-[-0.01em] leading-[1.05]';
const container = 'mx-auto w-full max-w-6xl px-4 sm:px-6';
const primaryBtn = 'inline-flex items-center justify-center gap-2 rounded-xl bg-[#FE8301] px-5 py-3 text-[15px] font-semibold text-white shadow-[0_1px_2px_rgba(16,24,40,0.08)] transition-[transform,background-color] duration-200 hover:-translate-y-0.5 hover:bg-[#E57501] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FE8301]/40';
const textLink = 'inline-flex items-center gap-1.5 text-[15px] font-semibold text-[#101828] underline decoration-[#EAECF0] underline-offset-4 transition-colors hover:decoration-[#FE8301]';
const card = `rounded-2xl border ${HAIR} bg-white transition-transform duration-200 hover:-translate-y-0.5`;


// ── Find a restaurant (diners) ────────────────────────────────────────────
function RestaurantSearch() {
    const { t } = useTranslation();
    const inputId = useId();
    const [q, setQ] = useState('');
    const debounced = useDebouncedValue(q.trim(), 350);
    const enabled = debounced.length >= 2;

    const { data: results = [], isFetching, isError } = useQuery({
        queryKey: ['public', 'restaurant-search', debounced],
        queryFn: async ({ signal }) => {
            const res = await publicAPI.searchRestaurants(debounced, 8, { signal });
            const body = res.data;
            return Array.isArray(body) ? body : (Array.isArray(body?.data) ? body.data : []);
        },
        enabled,
        staleTime: 60 * 1000,
    });

    const showPanel = q.trim().length >= 2;
    const pending = showPanel && (debounced !== q.trim() || isFetching);

    return (
        <div className="w-full max-w-xl">
            <label htmlFor={inputId} className={`mb-2 block text-[13px] font-semibold ${MUTED}`}>
                {t('platform.search.label', 'Hungry? Find a restaurant on BestoDine')}
            </label>
            <div className="relative">
                <Search className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[#98A2B3]" aria-hidden="true" />
                <input
                    id={inputId}
                    type="search"
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    placeholder={t('platform.search.placeholder', 'Search by restaurant name or city')}
                    autoComplete="off"
                    className={`w-full rounded-xl border ${HAIR} bg-white py-3.5 pl-12 pr-11 text-[15px] ${INK} placeholder:text-[#98A2B3] transition-colors focus:border-[#FE8301]/60 focus:outline-none focus:ring-2 focus:ring-[#FE8301]/20`}
                    aria-describedby={`${inputId}-status`}
                />
                {pending && <Loader2 className="absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-[#FE8301]" aria-hidden="true" />}
            </div>
            <div id={`${inputId}-status`} aria-live="polite" className="sr-only">
                {showPanel && !pending ? t('platform.search.count', '{{n}} restaurants found', { n: results.length }) : ''}
            </div>
            {showPanel && (
                <div className={`mt-2 overflow-hidden rounded-xl border ${HAIR} bg-white shadow-[0_8px_24px_-12px_rgba(16,24,40,0.18)]`}>
                    {isError ? (
                        <p className="px-4 py-4 text-[14px] text-[#B42318]">{t('platform.search.error', "Couldn't search right now — please try again.")}</p>
                    ) : pending && results.length === 0 ? (
                        <p className={`px-4 py-4 text-[14px] ${MUTED}`}>{t('platform.search.searching', 'Searching…')}</p>
                    ) : results.length === 0 ? (
                        <p className={`px-4 py-4 text-[14px] ${MUTED}`}>
                            {t('platform.search.empty', 'No restaurants match "{{q}}".', { q: q.trim() })}
                        </p>
                    ) : (
                        <ul className="max-h-80 divide-y divide-[#EAECF0] overflow-y-auto" data-lenis-prevent>
                            {results.filter(r => r?.slug).map((r) => {
                                const logo = resolveImageUrl(r.logo);
                                return (
                                    <li key={r.slug}>
                                        <Link to={`/${encodeURIComponent(r.slug)}`} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-[#F9FAFB]">
                                            <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#F2F4F7]">
                                                {logo ? <img src={logo} alt="" className="h-full w-full object-cover" loading="lazy" /> : <Store size={18} className="text-[#98A2B3]" />}
                                            </span>
                                            <span className="min-w-0 flex-1">
                                                <span className={`block truncate text-[14px] font-semibold ${INK}`}>{r.name}</span>
                                                {r.city && (
                                                    <span className={`flex items-center gap-1 text-[12px] ${MUTED}`}>
                                                        <MapPin size={11} /> {r.city}
                                                    </span>
                                                )}
                                            </span>
                                            <ArrowRight size={16} className="shrink-0 text-[#98A2B3]" />
                                        </Link>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </div>
            )}
        </div>
    );
}

function Receipt({ plans, activeCycle, showGstNote, gstRate }) {
    const { t } = useTranslation();
    const prices = plans
        .map((p) => rowForCycle(p, activeCycle, gstRate)?.price)
        .filter((v) => Number.isFinite(v) && v > 0);
    const lowest = prices.length ? Math.min(...prices) : null;
    const fromLine = lowest
        ? t('platform.receipt.from', 'from {{amount}} {{per}}', { amount: formatINR(lowest), per: cycleSuffix(activeCycle) })
        : t('platform.receipt.from_contact', 'ask us');
    const zero = t('platform.receipt.zero', '₹0');
    const rows = [
        [t('platform.receipt.plan', 'Your plan'), fromLine],
        [t('platform.receipt.commission', 'Commission on your own orders'), zero],
        [t('platform.receipt.devices', 'Per-device fees'), zero],
        [t('platform.receipt.renewal', 'Renewal increase'), zero],
        [t('platform.receipt.export', 'Data export'), t('platform.receipt.export_value', 'any time')],
    ];
    return (
        <div className="bd-receipt mx-auto w-full max-w-md px-6 pb-9 pt-6 sm:px-8" data-testid="pricing-receipt">
            <p className={`bd-clock text-center text-[13px] tracking-[0.08em] ${MUTED}`}>{t('platform.receipt.title', 'BestoDine · receipt')}</p>
            <dl className="mt-5">
                {rows.map(([label, value]) => (
                    <div key={label} className="flex items-baseline justify-between gap-4 border-b border-dashed border-[#EAD9C6] py-2.5 text-[14px]">
                        <dt className={MUTED}>{label}</dt>
                        <dd className={`bd-clock shrink-0 text-[17px] ${INK}`}>{value}</dd>
                    </div>
                ))}
            </dl>
            {showGstNote && (
                <p className={`mt-4 text-center text-[12px] ${MUTED}`}>
                    {t('platform.receipt.gst', 'Prices exclude {{rate}}% GST', { rate: gstRate })}
                </p>
            )}
        </div>
    );
}

/**
 * `layout`: 'grid' (default) lays the cards out side by side; 'stack' renders
 * them as full-width rows (name + price left, highlights + CTA right on md+).
 * Only wrapper classes differ — content order, test ids and strings are the same.
 */
function Pricing({ plans, isLoading, isError, options, activeCycle, onCycle, gstRate, layout = 'grid' }) {
    const { t } = useTranslation();
    const stack = layout === 'stack';

    if (isLoading) {
        return (
            <div className="grid gap-5 md:grid-cols-3">
                {[0, 1, 2].map(i => (
                    <div key={i} className={`animate-pulse rounded-2xl border ${HAIR} bg-white p-6`}>
                        <div className="h-4 w-24 rounded bg-[#F2F4F7]" />
                        <div className="mt-4 h-8 w-32 rounded bg-[#F2F4F7]" />
                        <div className="mt-6 space-y-2">
                            {[0, 1, 2, 3].map(j => <div key={j} className="h-3 rounded bg-[#F2F4F7]" />)}
                        </div>
                    </div>
                ))}
            </div>
        );
    }

    if (isError || plans.length === 0) {
        return (
            <div className={`mx-auto max-w-xl rounded-2xl border ${HAIR} bg-white p-8 text-center`}>
                <p className={`${display} text-[24px] ${INK}`}>{t('platform.pricing.contact_title', 'Contact us for pricing')}</p>
                <p className={`mt-2 text-[15px] ${MUTED}`}>
                    {t('platform.pricing.contact_body', "Tell us about your restaurant and we'll recommend the right plan.")}
                </p>
                <div className="mt-6 flex flex-col items-center justify-center gap-4 sm:flex-row">
                    <Link to="/request-demo" className={primaryBtn}>{t('platform.cta.demo', 'Request a demo')}</Link>
                    <Link to="/start-trial" className={textLink}>{t('platform.cta.trial', 'Start 7-day free trial')}</Link>
                </div>
            </div>
        );
    }

    const cycleName = {
        monthly: t('platform.pricing.cycle_monthly', 'Monthly'),
        annual: t('platform.pricing.cycle_annual', 'Annual'),
        biennial: t('platform.pricing.cycle_biennial', '2-year'),
    };
    const cols = plans.length >= 3 ? 'md:grid-cols-2 lg:grid-cols-3' : plans.length === 2 ? 'md:grid-cols-2 max-w-3xl mx-auto' : 'max-w-md mx-auto';
    // "N-day free trial on every plan" only when it is true for every plan
    // (free and enterprise tiers usually have none); longest trial wins.
    const trialPlans = plans.filter(hasTrial);
    const trialAllDays = trialPlans.length === plans.length ? Math.max(...plans.map(trialDaysOf)) : 0;
    return (
        <>
        <div className="mb-10 flex flex-col items-center gap-3">
            {trialAllDays > 0 ? (
                <p className="text-[14px] font-semibold text-[#067647]">
                    {t('platform.pricing.trial_all', '{{days}}-day free trial on every plan', { days: trialAllDays })}
                </p>
            ) : trialPlans.length > 0 && (
                <p className="text-[14px] font-semibold text-[#067647]">
                    {t('platform.pricing.trial_some', 'Free trial available on selected plans')}
                </p>
            )}
            {options.length > 1 && (
                <div role="group" aria-label={t('platform.pricing.cycle_label', 'Billing period')} className={`inline-flex items-center gap-1 rounded-full border ${HAIR} bg-white p-1`}>
                    {options.map(({ cycle: c, savings }) => (
                        <button
                            key={c}
                            type="button"
                            onClick={() => onCycle(c)}
                            aria-pressed={activeCycle === c}
                            data-testid={`pricing-cycle-${c}`}
                            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[14px] font-semibold transition ${
                                activeCycle === c ? 'bg-[#101828] text-white' : `${MUTED} hover:bg-[#F9FAFB] hover:text-[#101828]`
                            }`}
                        >
                            {cycleName[c]}
                            {savings > 0 && (
                                <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums ${activeCycle === c ? 'bg-white/15 text-white' : 'bg-[#ECFDF3] text-[#067647]'}`}>
                                    {t('platform.pricing.save', 'Save {{pct}}%', { pct: savings })}
                                </span>
                            )}
                        </button>
                    ))}
                </div>
            )}
            <p className={`text-[13px] ${MUTED}`}>
                {t('platform.pricing.gst_note', 'Prices exclude {{rate}}% GST, added at checkout. Same price at renewal. Cancel monthly plans any time.', { rate: gstRate })}
            </p>
        </div>
        {/* 'grid': the receipt may overlap the top-left of the first card, so the grid and
            that card carry extra top padding. 'stack': one full-width row per plan. */}
        <div className={stack ? 'grid grid-cols-1 gap-5' : `grid gap-5 lg:pt-24 ${cols}`} data-layout={layout}>
            {plans.map((plan) => {
                const { amount, per, perMonth, savingsPct: planSavings, fellBack } = formatPlanCyclePrice(plan, activeCycle);
                // Super Admin-authored bullets win; otherwise derive them from limits + features.
                const ownHighlights = Array.isArray(plan.highlights)
                    ? plan.highlights.filter(h => typeof h === 'string' && h.trim()).map(h => h.trim())
                    : [];
                const highlights = ownHighlights.length ? ownHighlights : planHighlights(plan);
                const trial = trialDaysOf(plan);
                const popular = Boolean(plan.highlight);
                // Ribbon text: the plan's own badge, else the "Most popular" ribbon.
                const badge = (typeof plan.badge === 'string' && plan.badge.trim())
                    || (popular ? t('platform.pricing.popular', 'Most popular') : '');
                const cta = getCTA(plan, activeCycle);
                // Enterprise-style plans are stored at price 0 and sold through "Contact
                // sales"; printing "Free" on them is a wrong price. A genuinely free plan
                // (CTA is not "contact") still reads "Free".
                const priceOnRequest = cta.kind === 'contact' && amount === 'Free';
                const slugKey = plan.slug || plan._id;
                return (
                    <div
                        key={plan._id || plan.name}
                        data-reveal
                        className={`${card} relative ${stack ? 'p-6 sm:p-8 md:grid md:grid-cols-[1fr_auto] md:items-start md:gap-x-10' : 'flex flex-col p-6 lg:first:pt-20'} ${popular ? 'ring-2 ring-[#FE8301]/40' : ''}`}
                    >
                        {badge && (
                            <span
                                className="absolute -top-3 left-6 z-20 rounded-full bg-[#FE8301] px-3 py-1 text-[11px] font-semibold text-white"
                                data-testid={`pricing-badge-${slugKey}`}
                            >
                                {badge}
                            </span>
                        )}
                        <div className={stack ? 'md:max-w-sm' : 'contents'}>
                        <div className="flex items-center justify-between gap-2">
                            <h3 className={`${display} text-[22px] capitalize ${INK}`}>{plan.name}</h3>
                            {trial > 0 && (
                                <span className="rounded-full bg-[#ECFDF3] px-2.5 py-1 text-[11px] font-semibold text-[#067647]">
                                    {t('platform.pricing.trial', '{{days}}-day free trial', { days: trial })}
                                </span>
                            )}
                        </div>
                        {plan.description && <p className={`mt-1.5 text-[13px] ${MUTED}`}>{plan.description}</p>}
                        <p className="mt-4 flex items-baseline gap-1.5">
                            <span className={`bd-clock text-[38px] ${INK}`}>{priceOnRequest ? t('platform.pricing.custom', 'Custom') : amount}</span>
                            {per && <span className={`text-[14px] font-semibold ${MUTED}`}>{per}</span>}
                        </p>
                        {amount !== 'Free' && (
                            <p className={`mt-1 text-[13px] tabular-nums ${MUTED}`} data-testid={`pricing-note-${plan.slug || plan._id}`}>
                                {t('platform.pricing.plus_gst', '+ {{rate}}% GST', { rate: gstRate })}
                                {perMonth && !fellBack && <> · {t('platform.pricing.per_month_eq', '{{amount}}/month', { amount: perMonth })}</>}
                                {planSavings > 0 && !fellBack && <> · <span className="font-semibold text-[#067647]">{t('platform.pricing.save', 'Save {{pct}}%', { pct: planSavings })}</span></>}
                            </p>
                        )}
                        </div>
                        <div className={stack ? 'md:min-w-[18rem] md:max-w-md' : 'contents'}>
                        {highlights.length > 0 && (
                            <ul className="mt-5 flex-1 space-y-2.5" data-testid={`pricing-highlights-${slugKey}`}>
                                {highlights.map(h => (
                                    <li key={h} className={`flex items-start gap-2 text-[14px] ${MUTED}`}>
                                        <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-[#FE8301]" /> {h}
                                    </li>
                                ))}
                            </ul>
                        )}
                        <Link
                            to={cta.to}
                            data-testid={`pricing-cta-${slugKey}`}
                            data-cta-kind={cta.kind}
                            className={cta.kind === 'contact'
                                ? `mt-6 inline-flex w-full items-center justify-center rounded-xl border ${HAIR} bg-white px-5 py-3 text-[15px] font-semibold ${INK} transition-colors hover:bg-[#F9FAFB]`
                                : `${primaryBtn} mt-6 w-full`}
                        >
                            {t(cta.labelKey, cta.label)}
                        </Link>
                        </div>
                    </div>
                );
            })}
        </div>
        </>
    );
}

/**
 * Owns the billing cycle so the receipt and the plan cards share it. Two
 * columns on lg: the receipt sticky on the left (flat, drop shadow), the
 * heading (`children`) and the plans stacked as full-width rows on the right.
 * Below lg the receipt sits above the plans. The receipt carries the GST note
 * only when the plan cards (with their own note) are not rendering.
 */
function PricingSection({ children }) {
    const { data: plans = [], isLoading, isError } = usePublicPlans();
    // Annual is the default; falls back to what the catalogue actually sells.
    const [cycle, setCycle] = useState('annual');
    const options = publicCycleOptions(plans);
    const gstRate = Number.isFinite(Number(plans[0]?.gstRate)) ? Number(plans[0].gstRate) : 18;
    const activeCycle = options.some(o => o.cycle === cycle) ? cycle : (options[0]?.cycle || 'monthly');
    const cardsRender = !isLoading && !isError && plans.length > 0;
    return (
        <div className="grid gap-12 lg:grid-cols-[22rem_1fr] lg:items-start">
            <div className="lg:sticky lg:top-28 lg:drop-shadow-xl" data-testid="pricing-receipt-wrap">
                <Receipt plans={plans} activeCycle={activeCycle} showGstNote={!cardsRender} gstRate={gstRate} />
            </div>
            <div className="min-w-0">
                {children}
                <div className="mt-10">
                    <Pricing
                        plans={plans}
                        isLoading={isLoading}
                        isError={isError}
                        options={options}
                        activeCycle={activeCycle}
                        onCycle={setCycle}
                        gstRate={gstRate}
                        layout="stack"
                    />
                </div>
            </div>
        </div>
    );
}

// ── Straight answers: a grouped accordion ─────────────────────────────────
function Answers({ groups }) {
    const { t } = useTranslation();
    const baseId = useId();
    const rootRef = useRef(null);
    const [open, setOpen] = useState('0-0');

    const buttons = () => Array.from(rootRef.current?.querySelectorAll('button[aria-expanded]') || []);
    const onKeyDown = (e) => {
        const keys = ['ArrowDown', 'ArrowUp', 'Home', 'End'];
        if (!keys.includes(e.key)) return;
        const all = buttons();
        const i = all.indexOf(e.currentTarget);
        if (i < 0 || all.length === 0) return;
        e.preventDefault();
        const next = e.key === 'ArrowDown' ? (i + 1) % all.length
            : e.key === 'ArrowUp' ? (i - 1 + all.length) % all.length
            : e.key === 'Home' ? 0 : all.length - 1;
        all[next].focus();
    };

    return (
        <div ref={rootRef} className="max-w-3xl space-y-12" data-testid="answers-accordion">
            {groups.map(({ label, items }, g) => (
                <div key={label} data-reveal>
                    <p className={`text-[13px] font-semibold ${MUTED}`}>{label}</p>
                    <div className={`mt-3 border-t ${HAIR}`}>
                        {items.map(({ q, a, soon }, i) => {
                            const key = `${g}-${i}`;
                            const isOpen = open === key;
                            const btnId = `${baseId}-b-${key}`;
                            const panelId = `${baseId}-p-${key}`;
                            return (
                                <div key={q} className={`border-b ${HAIR}`}>
                                    <h3 className={`${display} text-[20px] ${INK}`}>
                                        <button
                                            type="button"
                                            id={btnId}
                                            aria-expanded={isOpen}
                                            aria-controls={panelId}
                                            onClick={() => setOpen(isOpen ? null : key)}
                                            onKeyDown={onKeyDown}
                                            className="flex w-full items-center gap-3 py-5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FE8301]/40"
                                        >
                                            <span className="flex-1">
                                                {q}
                                                {soon && (
                                                    <span className="ml-2 inline-block rounded-full bg-[#F2F4F7] px-2.5 py-0.5 align-middle font-sans text-[11px] font-semibold tracking-normal text-[#475467]" data-testid="coming-soon-pill">
                                                        {t('platform.answers.coming_soon', 'Coming soon')}
                                                    </span>
                                                )}
                                            </span>
                                            <ChevronDown
                                                size={18}
                                                className={`shrink-0 text-[#98A2B3] transition-transform duration-300 motion-reduce:transition-none ${isOpen ? 'rotate-180' : ''}`}
                                                aria-hidden="true"
                                            />
                                        </button>
                                    </h3>
                                    <div
                                        id={panelId}
                                        role="region"
                                        aria-labelledby={btnId}
                                        className={`grid transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none ${isOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}
                                    >
                                        <div className="overflow-hidden" aria-hidden={!isOpen}>
                                            <p className={`pb-5 text-[15px] leading-relaxed ${MUTED}`}>{a}</p>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            ))}
        </div>
    );
}


// ── Page content ─────────────────────────────────────────────────────────
const prefersReduced = () =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// The hero console is a simulation and says so ("Sample data").
const SAMPLE_ORDERS = [
    ['Table 12', '2 × Paneer tikka, 1 × Naan'],
    ['Lounge 4', 'Club sandwich, cold coffee'],
    ['Banquet Hall A', 'Buffet for 120, starts 7:30 PM'],
    ['Table 7', '1 × Thali, 2 × Lime soda'],
    ['Terrace 3', 'Grilled fish, 1 × Mocktail'],
    ['Table 2', '3 × Masala dosa'],
];
const ORDER_STATES = [['New', 't-new'], ['Cooking', 't-cook'], ['Ready', 't-ready']];

function useLiveFeed() {
    const [state, setState] = useState(() => {
        const feed = [];
        for (let n = 0; n < 4; n += 1) feed.unshift({ id: n, it: SAMPLE_ORDERS[n % SAMPLE_ORDERS.length], st: ORDER_STATES[n % 3] });
        return { n: 4, feed, orders: 132, sales: 85100, open: 9 };
    });
    useEffect(() => {
        if (prefersReduced()) return undefined;
        const id = setInterval(() => {
            setState((s) => {
                const n = s.n + 1;
                const row = { id: s.n, it: SAMPLE_ORDERS[s.n % SAMPLE_ORDERS.length], st: ORDER_STATES[s.n % 3] };
                return { n, feed: [row, ...s.feed].slice(0, 5), orders: s.orders + 1, sales: s.sales + 180 + ((n * 97) % 420), open: 7 + (n % 5) };
            });
        }, 2600);
        return () => clearInterval(id);
    }, []);
    return state;
}

/** Structured data + share tags for `/`. The FAQ block is built from the same answers the page shows. */
function HomeSeo({ answers }) {
    const jsonLd = [
        {
            '@context': 'https://schema.org',
            '@type': 'Organization',
            name: 'BestoDine',
            url: SITE_ORIGIN,
            logo: `${SITE_ORIGIN}/pwa/icon-512.png`,
            sameAs: SOCIAL_LINKS.map((s) => s.url),
        },
        {
            '@context': 'https://schema.org',
            '@type': 'SoftwareApplication',
            name: 'BestoDine',
            applicationCategory: 'BusinessApplication',
            operatingSystem: 'Web, Windows',
            description: PLATFORM_DESCRIPTION,
            url: SITE_ORIGIN,
        },
        {
            '@context': 'https://schema.org',
            '@type': 'FAQPage',
            mainEntity: answers.map(({ q, a }) => ({
                '@type': 'Question',
                name: q,
                acceptedAnswer: { '@type': 'Answer', text: a },
            })),
        },
    ];
    useSeoHead({ path: '/', title: PLATFORM_TITLE, description: PLATFORM_DESCRIPTION, jsonLd });
    return null;
}

/** Dark sticky header. Brand goes to the signed-in user's workspace when there is one. */
function FxHeader() {
    const { t } = useTranslation();
    const { isLoggedIn, user } = useAuth();
    const home = (isLoggedIn && user && staffHomePath(user)) || '/';
    const [open, setOpen] = useState(false);
    const anchors = [
        ['features', t('platform.nav.features', 'Features')],
        ['how-it-works', t('platform.nav.how', 'How it works')],
        ['pricing', t('platform.nav.pricing', 'Pricing')],
        ['faq', t('platform.nav.faq', 'FAQ')],
    ];
    useEffect(() => {
        if (!open) return undefined;
        const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open]);
    return (
        <header className="fx-header">
            <div className="wrap fx-header-row">
                <Link className="logo" to={home} aria-label="BestoDine home"><i>B</i>BestoDine</Link>
                <nav className="fx-nav" aria-label={t('platform.nav.label', 'Main')}>
                    {anchors.map(([id, label]) => <a key={id} href={`#${id}`}>{label}</a>)}
                    <DesktopDownloadLink className="dl-pill">{t('platform.cta.download_short', 'Desktop app')}</DesktopDownloadLink>
                    <Link to="/staff-login">{t('platform.nav.staff_login', 'Staff login')}</Link>
                    <Link className="btn" to="/start-trial">{t('platform.cta.trial_short', 'Start free trial')}</Link>
                </nav>
                <button
                    type="button"
                    className="fx-burger"
                    onClick={() => setOpen((v) => !v)}
                    aria-expanded={open}
                    aria-controls="fx-mobile-nav"
                    aria-label={open ? t('platform.nav.close', 'Close menu') : t('platform.nav.open', 'Open menu')}
                >
                    {open ? <X size={22} /> : <MenuIcon size={22} />}
                </button>
            </div>
            {open && (
                <div id="fx-mobile-nav" className="fx-mobile">
                    {anchors.map(([id, label]) => <a key={id} href={`#${id}`} onClick={() => setOpen(false)}>{label}</a>)}
                    <Link to="/staff-login" onClick={() => setOpen(false)}>{t('platform.nav.staff_login', 'Staff login')}</Link>
                    <Link className="btn" to="/start-trial" onClick={() => setOpen(false)}>{t('platform.cta.trial_short', 'Start free trial')}</Link>
                </div>
            )}
        </header>
    );
}

function FxFooter() {
    const { t } = useTranslation();
    return (
        <footer className="fx-footer">
            <div className="wrap fx-footer-grid">
                <div>
                    <Link className="logo" to="/" aria-label="BestoDine home"><i>B</i>BestoDine</Link>
                    <p>{t('platform.footer.tagline', 'Restaurant management and QR ordering for hotels, restaurants and cafés.')}</p>
                </div>
                <nav aria-label={t('platform.footer.product', 'Product')}>
                    <h3>{t('platform.footer.product', 'Product')}</h3>
                    <a href="/#features">{t('platform.nav.features', 'Features')}</a>
                    <a href="/#pricing">{t('platform.nav.pricing', 'Pricing')}</a>
                    <a href="/#how-it-works">{t('platform.nav.how', 'How it works')}</a>
                    <a href="/#faq">{t('platform.nav.faq', 'FAQ')}</a>
                </nav>
                <nav aria-label={t('platform.footer.get_started', 'Get started')}>
                    <h3>{t('platform.footer.get_started', 'Get started')}</h3>
                    <Link to="/start-trial">{t('platform.cta.trial', 'Start 7-day free trial')}</Link>
                    <Link to="/request-demo">{t('platform.cta.demo', 'Request a demo')}</Link>
                    <Link to="/contact">{t('platform.footer.contact', 'Contact us')}</Link>
                    <DesktopDownloadLink icon={false}>{t('platform.cta.download', 'Download desktop app')}</DesktopDownloadLink>
                    <Link to="/staff-login">{t('platform.nav.staff_login', 'Staff login')}</Link>
                </nav>
                <nav aria-label={t('platform.footer.legal', 'Legal')}>
                    <h3>{t('platform.footer.legal', 'Legal')}</h3>
                    <Link to="/terms">{t('platform.footer.terms', 'Terms')}</Link>
                    <Link to="/privacy">{t('platform.footer.privacy', 'Privacy')}</Link>
                </nav>
                <nav aria-label={t('platform.footer.follow', 'Follow us')}>
                    <h3>{t('platform.footer.follow', 'Follow us')}</h3>
                    {SOCIAL_LINKS.map((s) => <a key={s.name} href={s.url} target="_blank" rel="noopener noreferrer me">{s.name}</a>)}
                </nav>
            </div>
            <div className="wrap fx-footer-base">
                <span>© {new Date().getFullYear()} BestoDine. {t('platform.footer.rights', 'All rights reserved.')}</span>
                <span>{t('platform.footer.made_for', 'Made for restaurants in India')}</span>
            </div>
        </footer>
    );
}

const PlatformHome = () => {
    const { t } = useTranslation();
    const { isLoggedIn, user, isLoading } = useAuth();
    usePageMeta(PLATFORM_TITLE, PLATFORM_DESCRIPTION);

    const root = useRef(null);
    const tabRefs = useRef([]);
    const [active, setActive] = useState(0);
    const [fading, setFading] = useState(false);
    const [shown, setShown] = useState(0);
    const { feed, orders, sales, open } = useLiveFeed();

    // Pointer glow (the one ambient effect; off under reduced motion).
    useEffect(() => {
        if (prefersReduced()) return undefined;
        const move = (e) => {
            root.current?.style.setProperty('--mx', `${e.clientX}px`);
            root.current?.style.setProperty('--my', `${e.clientY}px`);
        };
        window.addEventListener('pointermove', move);
        return () => window.removeEventListener('pointermove', move);
    }, []);

    // Signed-in staff visiting `/` go straight to their workspace, as before.
    const staffRedirect = !isLoading && isLoggedIn ? staffHomePath(user) : null;
    if (staffRedirect) return <Navigate to={staffRedirect} replace />;

    const exampleHost = `${getPublicAppOrigin().replace(/^https?:\/\//, '')}/your-restaurant`;

    // Five real screens. The guest-phone and bill screens are not shown because
    // there are no real captures of them yet.
    const modules = [
        { key: 'dash', title: t('platform.fx.m1_title', 'Owner dashboard'), img: '/landing/admin-dashboard.webp',
            alt: t('platform.evening.s7_alt', 'The BestoDine owner dashboard with the day’s sales and orders'),
            text: t('platform.fx.m1_text', 'Sales, orders, payments by method and what ran low for every outlet, on your phone or desktop. Exports for the accountant are a tap away.') },
        { key: 'kds', title: t('platform.fx.m2_title', 'Kitchen display'), img: '/landing/kitchen-display.webp',
            alt: t('platform.evening.s3_alt', 'The BestoDine kitchen display with live tickets and timers'),
            text: t('platform.fx.m2_text', 'Every ticket appears the moment it is placed, with a timer per item. The floor sees the status change, so nobody walks back to ask.') },
        { key: 'floor', phone: true, title: t('platform.fx.m3_title', 'Floor and waiters'), img: '/landing/waiter-tables.webp',
            alt: t('platform.evening.s5_alt', 'The BestoDine waiter app showing tables by status on a phone'),
            text: t('platform.fx.m3_text', 'Waiters answer table requests and settle bills; captains see every table by status and spot the one that has waited too long.') },
        { key: 'hall', title: t('platform.fx.m4_title', 'Banquet halls and tables'), img: '/landing/admin-bookings.webp',
            alt: t('platform.evening.s6_alt', 'The BestoDine bookings dashboard with hall and table bookings'),
            text: t('platform.fx.m4_text', 'Halls, packages, decoration, cake and parking add-ons, with the advance collected and the balance due on the day. One calendar with your tables.') },
        { key: 'ops', title: t('platform.fx.m5_title', 'Operations Control Panel'), img: '/landing/ops-panel.webp',
            alt: t('platform.only.ops_title', 'The Operations Control Panel'),
            text: t('platform.fx.m5_text', 'Tick how your restaurant actually works: no waiters, pay-first, self-service, token numbers. The whole app follows.') },
    ];

    const pick = (i) => {
        if (i === active) return;
        setActive(i);
        setFading(true);
        setTimeout(() => { setShown(i); setFading(false); }, prefersReduced() ? 0 : 200);
    };
    const onTabKey = (e, i) => {
        const d = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0;
        if (!d) return;
        e.preventDefault();
        const next = (i + d + modules.length) % modules.length;
        tabRefs.current[next]?.focus();
        pick(next);
    };

    const everything = [
        [QrCode, t('platform.features.qr_title', 'QR table ordering'), t('platform.features.qr_body', 'Guests scan the QR on their table, browse your menu and order from their phone — no app to install. Orders land with the right table automatically.')],
        [ChefHat, t('platform.features.kds_title', 'Kitchen display for chefs'), t('platform.features.kds_body', 'A live kitchen screen shows every ticket as it arrives, with status updates back to the floor, recipes and stock at hand.')],
        [Users, t('platform.features.waiter_title', 'Waiter & captain apps'), t('platform.features.waiter_body', 'Waiters take orders, answer table requests and collect bills; captains get a floor overview to assign tables and spot delayed orders.')],
        [CalendarDays, t('platform.features.booking_title', 'Table & hall bookings'), t('platform.features.booking_body', 'Accept advance table reservations and hall/event bookings with packages, decoration, cake and parking add-ons.')],
        [Wallet, t('platform.features.wallet_title', 'Wallet, loyalty & offers'), t('platform.features.wallet_body', 'Customer wallets, loyalty points, coupons and promotions that bring guests back.')],
        [CreditCard, t('platform.features.payments_title', 'Razorpay payments'), t('platform.features.payments_body', 'Take UPI, card and net-banking payments online through Razorpay, alongside cash at the counter — with refunds tracked in one place.')],
        [Building2, t('platform.features.branch_title', 'Multi-branch'), t('platform.features.branch_body', 'Run several locations from one account, each with its own tables, menu items, staff and QR codes.')],
        [Boxes, t('platform.features.inventory_title', 'Inventory & CRM'), t('platform.features.inventory_body', 'Track stock and recipes, see which dishes are affected by low stock, and keep a customer list for repeat business.')],
        [BarChart3, t('platform.features.analytics_title', 'Analytics & reports'), t('platform.features.analytics_body', 'Dashboards for sales, orders, payments and staff performance, with exports for your accountant.')],
        [MonitorSmartphone, t('platform.features.kiosk_title', 'Self-order kiosk'), t('platform.features.kiosk_body', 'Put a tablet at the counter and let walk-in guests order and pay by themselves.')],
        [Globe, t('platform.features.page_title', 'Your own restaurant page'), t('platform.features.page_body', 'Every restaurant gets a shareable page with its menu, hours, takeaway and booking — at {{host}}.', { host: exampleHost })],
        [Languages, t('platform.features.lang_title', 'Speaks your guests’ language'), t('platform.features.lang_body', 'The customer app is available in English, Hindi and Marathi.')],
    ];

    const stopped = [
        t('platform.stopped.i1', 'Billing software'),
        t('platform.stopped.i2', 'Booking register'),
        t('platform.stopped.i3', 'Stock sheet'),
        t('platform.stopped.i4', 'Loyalty card'),
        t('platform.stopped.i5', 'WhatsApp threads'),
    ];

    // These four are a real sequence, so they are numbered.
    const steps = [
        [t('platform.how.s1_title', 'Start your free trial'), t('platform.how.s1_body', 'Tell us your restaurant name, city and pick your web address. Takes about two minutes, no card needed.')],
        [t('platform.how.s2_title', 'Get instant access'), t('platform.how.s2_body', 'Your 7-day free trial starts right away — you’re signed in and live as soon as you register.')],
        [t('platform.how.s3_title', 'Set up menu & tables'), t('platform.how.s3_body', 'Sign in to the admin panel, add your menu, tables and staff accounts.')],
        [t('platform.how.s4_title', 'Print QR codes'), t('platform.how.s4_body', 'Download a QR code for each table, stick them up, and start taking orders.')],
    ];

    const only = [
        {
            title: t('platform.only.tips_title', 'Tips to staff'),
            body: t('platform.only.tips_body', 'Guests can add a voluntary tip when they pay, on the phone or at the counter. Tips are pooled by shift and paid out to the staff who worked it, with a record you can show. It is the legal substitute for the mandatory service charge that is no longer allowed.'),
            why: t('platform.only.tips_why', 'Why it matters: staff earn more and stay longer, and you stay on the right side of the rules.'),
            visual: (
                <div className="fx-tip" data-testid="tips-visual" aria-hidden="true">
                    <div className="r"><span>Subtotal</span><span>₹1,240</span></div>
                    <div className="r"><span>GST</span><span>₹62</span></div>
                    <div className="chips"><span>₹20</span><span className="on">₹50</span><span>₹100</span></div>
                    <div className="t"><span>Total</span><span>₹1,352</span></div>
                </div>
            ),
        },
        {
            title: t('platform.only.banquet_title', 'Banquet and advance booking inside the POS'),
            body: t('platform.only.banquet_body', 'Halls, packages and add-ons live next to your tables, not in a separate diary. Take the deposit when the booking is made and the balance on the day. The kitchen and the floor see the event the same way they see a table.'),
            why: t('platform.only.banquet_why', 'Why it matters: the hall is often the most profitable room in the building, and it deserves the same system.'),
            visual: <div className="screen flat"><img src="/landing/admin-bookings.webp" alt={t('platform.evening.s6_alt', 'The BestoDine bookings dashboard with hall and table bookings')} width={1920} height={1080} loading="lazy" decoding="async" /></div>,
        },
        {
            title: t('platform.only.ops_title', 'The Operations Control Panel'),
            body: t('platform.only.ops_body', 'Tick how your restaurant actually works: no waiters, pay-first at the counter, self-service, token numbers instead of tables. The whole app follows, from the guest’s phone to the kitchen screen. Change it any evening without calling anyone.'),
            why: t('platform.only.ops_why', 'Why it matters: the product adapts to your service, not the other way round.'),
            visual: <div className="screen flat"><img src="/landing/ops-panel.webp" alt={t('platform.only.ops_title', 'The Operations Control Panel')} width={1374} height={724} loading="lazy" decoding="async" /></div>,
        },
    ];

    const faqs = [
        [t('platform.faq.q1', 'Do my guests need to install an app?'), t('platform.faq.a1', 'No. Guests scan the QR code on their table and order in their phone’s browser. Your staff use BestoDine in the browser too — on a phone, tablet or computer.')],
        [t('platform.faq.q2', 'How quickly can I start?'), t('platform.faq.a2', 'Right away. Register your restaurant and your 7-day free trial begins instantly — you’re signed in and can set up your menu and tables in minutes.')],
        [t('platform.faq.q3', 'Is there a free trial?'), t('platform.faq.a3', 'Yes — every new restaurant gets 7 days free with all Gold plan features, and no card is needed. Your data is kept safe when the trial ends, and you can choose a plan any time to continue. Not sure which plan fits? Request a demo and we’ll help you choose.')],
        [t('platform.faq.q4', 'Can I accept online payments?'), t('platform.faq.a4', 'Yes. BestoDine integrates with Razorpay for UPI, cards and net-banking, and your waiters can still settle cash bills at the table or counter.')],
        [t('platform.faq.q5', 'I have more than one outlet. Is that supported?'), t('platform.faq.a5', 'Yes — plans with multi-branch support let you manage several locations from one account, each with its own tables, staff and QR codes.')],
        [t('platform.faq.q6', 'What is my restaurant’s web address?'), t('platform.faq.a6', 'You choose it during registration, for example {{host}}. It becomes your public page with your menu, takeaway and booking options.', { host: exampleHost })],
    ];
    const answers = [
        ...faqs.map(([q, a]) => ({ q, a })),
        { q: t('platform.answers.q1', 'What if the internet drops?'), a: t('platform.answers.a1', 'Short drops are fine: printing catches up when the connection returns. In a long outage, fall back to paper slips and enter them afterwards. Full offline billing is not available yet.') },
        { q: t('platform.answers.q2', 'Do you take a commission?'), a: t('platform.answers.a2', 'No. 0% on your own orders, always. The only charge on online payments is the payment gateway’s own fee.') },
        { q: t('platform.answers.q3', 'Can I get Zomato/Swiggy orders in it?'), a: t('platform.answers.a3', 'Coming soon, it is on the roadmap. Today those orders stay in the aggregator apps.'), soon: true },
        { q: t('platform.answers.q4', 'Do you export to Tally?'), a: t('platform.answers.a4', 'Coming soon. Today you get full Excel/CSV exports of sales, payments and GST for your accountant.'), soon: true },
        { q: t('platform.answers.q5', 'Can I leave and take my data?'), a: t('platform.answers.a5', 'Yes. One-click export of your menu, orders, customers and bookings. Monthly plans cancel any time.') },
        { q: t('platform.answers.q6', 'Which languages?'), a: t('platform.answers.a6', 'English, Hindi and Marathi for guests today.') },
    ];
    const answerGroups = [
        { label: t('platform.answers.group_running', 'Running the restaurant'), items: [0, 1, 4, 5, 6, 11].map((i) => answers[i]) },
        { label: t('platform.answers.group_money', 'Money'), items: [2, 3, 7, 10].map((i) => answers[i]) },
        { label: t('platform.answers.group_integrations', 'Integrations'), items: [8, 9].map((i) => answers[i]) },
    ];

    const m = modules[shown];

    return (
        <div className="fx" ref={root} data-testid="control-room-home">
            <div className="aura" aria-hidden="true" />
            <HomeSeo answers={answers} />
            <FxHeader />

            <main>
                {/* Hero: the promise, plus a live (simulated, labelled) order console so the
                    page opens on the thing the product does rather than a picture of it. */}
                <section id="top" className="hero" style={{ paddingTop: 70 }}>
                    <div className="grid-bg" aria-hidden="true" />
                    <div className="wrap">
                        <div>
                            <h1>
                                {t('platform.fx.hero_a', 'The control room for')}{' '}
                                <em>{t('platform.fx.hero_b', 'hotel dining.')}</em>
                            </h1>
                            <p className="lede">
                                {t('platform.fx.hero_sub', 'QR ordering at the table, a live kitchen display, waiter and captain apps, hall bookings and online payments — all connected, all in real time.')}
                            </p>
                            <div className="cta">
                                <Link className="btn" to="/start-trial">{t('platform.cta.trial', 'Start 7-day free trial')} <ArrowRight size={18} aria-hidden="true" /></Link>
                                <Link className="btn ghost" to="/request-demo">{t('platform.cta.demo', 'Request a demo')}</Link>
                            </div>
                            <p className="fine">
                                {t('platform.hero.trial_note', '7 days free · No card needed · Start in minutes')}
                                {' · '}
                                {t('platform.hero.proof', 'No app for guests. No new hardware.')}
                            </p>
                            <DesktopDownloadLink icon={false} className="dl-card">
                                <span className="dl-ic" aria-hidden="true"><Monitor size={22} /></span>
                                <span className="dl-txt">
                                    <b>{t('platform.fx.dl_title', 'Download for Windows')}</b>
                                    <small>{t('platform.fx.dl_sub', 'The desktop app for your counter or kitchen PC')}</small>
                                </span>
                                <Download size={18} className="dl-go" aria-hidden="true" />
                            </DesktopDownloadLink>
                        </div>

                        <div className="console" role="img" aria-label={t('platform.fx.console_label', 'Simulated live order feed')} data-testid="hero-console">
                            <div className="bar"><span className="live">{t('platform.fx.live', 'Live now')}</span><span>{t('platform.fx.sample', 'Sample data')}</span></div>
                            <div className="stats">
                                <div className="stat"><b>{orders}</b><span>{t('platform.fx.s_orders', 'Orders today')}</span></div>
                                <div className="stat"><b>{`₹${sales.toLocaleString('en-IN')}`}</b><span>{t('platform.fx.s_sales', 'Sales')}</span></div>
                                <div className="stat"><b>{open}</b><span>{t('platform.fx.s_kitchen', 'In kitchen')}</span></div>
                            </div>
                            <div className="feed">
                                {feed.map((r) => (
                                    <div className="ord" key={r.id}>
                                        <div><span className="w">{r.it[0]}</span><small>{r.it[1]}</small></div>
                                        <span className={`tag ${r.st[1]}`}>{r.st[0]}</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </section>

                <div className="strip"><div className="wrap">
                    <span><b>{t('platform.fx.strip1_b', 'QR ordering')}</b> {t('platform.fx.strip1', 'at every table')}</span>
                    <span><b>{t('platform.fx.strip2_b', 'Kitchen display')}</b> {t('platform.fx.strip2', 'in real time')}</span>
                    <span><b>{t('platform.fx.strip3_b', 'Banquet halls')}</b> {t('platform.fx.strip3', 'and bookings')}</span>
                    <span><b>{t('platform.fx.strip4_b', 'Many outlets')}</b>{t('platform.fx.strip4', ', one login')}</span>
                </div></div>

                {/* Features: pick a module, see the real screen. Keeps id=features. */}
                <section id="features">
                    <div className="wrap">
                        <h2>{t('platform.fx.features_title', 'Every part of the service, one system')}</h2>
                        <p className="sub">{t('platform.fx.features_sub', 'Pick a module to see it. These are real screens from BestoDine.')}</p>
                        <div className="mods">
                            <div className="tabs" role="tablist" aria-label={t('platform.fx.modules', 'Modules')}>
                                {modules.map((mod, i) => (
                                    <button
                                        key={mod.key}
                                        ref={(el) => { tabRefs.current[i] = el; }}
                                        className="tab"
                                        role="tab"
                                        type="button"
                                        aria-selected={active === i}
                                        tabIndex={active === i ? 0 : -1}
                                        onClick={() => pick(i)}
                                        onKeyDown={(e) => onTabKey(e, i)}
                                    >
                                        <h3>{mod.title}</h3>
                                        <p>{mod.text}</p>
                                    </button>
                                ))}
                            </div>
                            <div className="screen" data-testid="module-screen">
                                <div className="dots" aria-hidden="true"><i /><i /><i /></div>
                                <img className={`${fading ? 'sw' : ''} ${m.phone ? 'phone' : ''}`.trim()} src={m.img} alt={m.alt} width={1920} height={1080} decoding="async" />
                            </div>
                        </div>

                        <ul className="all" data-testid="everything-list">
                            {everything.map(([Icon, title, body]) => (
                                <li key={title}>
                                    <span className="g"><Icon size={20} aria-hidden="true" /></span>
                                    <div><h3>{title}</h3><p>{body}</p></div>
                                </li>
                            ))}
                        </ul>
                    </div>
                </section>

                {/* How it works: what you stop using, then the four real steps. Keeps id=how-it-works. */}
                <section id="how-it-works">
                    <div className="wrap">
                        <h2>{t('platform.stopped.title', 'What you stopped doing')}</h2>
                        <ul className="stopped" data-testid="stopped-list">
                            {stopped.map((s) => <li key={s}>{s}</li>)}
                        </ul>
                        <ol className="steps" data-testid="steps-strip">
                            {steps.map(([title, body], i) => (
                                <li key={title}>
                                    <b aria-hidden="true">{i + 1}</b>
                                    <h3>{title}</h3>
                                    <p>{body}</p>
                                </li>
                            ))}
                        </ol>
                    </div>
                </section>

                {/* Three things only BestoDine does. */}
                <section aria-labelledby="only-title">
                    <div className="wrap">
                        <h2 id="only-title">{t('platform.only.title', 'Three things only BestoDine does')}</h2>
                        <div className="onlys" data-testid="only-stair">
                            {only.map((o, i) => (
                                <article key={o.title} className={`only ${i % 2 ? 'flip' : ''}`} data-testid="only-card">
                                    <div className="txt">
                                        <h3>{o.title}</h3>
                                        <p>{o.body}</p>
                                        <p className="why">{o.why}</p>
                                    </div>
                                    <div className="vis">{o.visual}</div>
                                </article>
                            ))}
                        </div>
                    </div>
                </section>

                {/* Pricing: a light paper panel, so the receipt and plan rows read like a bill. */}
                <section id="pricing" className="paper-sec">
                    <div className="paper">
                        <div className={container}>
                            <PricingSection>
                                <div className="max-w-2xl">
                                    <h2 className={`${display} text-4xl sm:text-5xl ${INK}`}>{t('platform.pricing.title', 'Simple plans that grow with you')}</h2>
                                    <p className={`mt-4 text-[17px] leading-relaxed ${MUTED}`}>
                                        {t('platform.pricing.subtitle', 'Pick a plan when you register — you can change it later from your admin panel.')}
                                    </p>
                                </div>
                            </PricingSection>
                        </div>
                    </div>
                </section>

                <section id="faq" className="paper-sec">
                    <div className="paper">
                        <div className={container}>
                            <div className="mx-auto max-w-3xl">
                                <h2 className={`${display} text-5xl sm:text-6xl ${INK}`}>{t('platform.answers.title', 'Straight answers')}</h2>
                                <div className="mt-12">
                                    <Answers groups={answerGroups} />
                                </div>
                            </div>
                        </div>
                    </div>
                </section>

                <section className="finder">
                    <div className="wrap"><div className="finder-card"><RestaurantSearch /></div></div>
                </section>

                <section className="end" aria-labelledby="final-title">
                    <h2 id="final-title">{t('platform.final.title', 'Ready to take orders the modern way?')}</h2>
                    <p>{t('platform.final.body', 'Start your 7-day free trial today — no card needed, and we’ll help you get set up.')}</p>
                    <div className="cta">
                        <Link className="btn" to="/start-trial">{t('platform.cta.trial', 'Start 7-day free trial')} <ArrowRight size={18} aria-hidden="true" /></Link>
                        <Link className="btn ghost" to="/request-demo">{t('platform.cta.demo', 'Request a demo')}</Link>
                    </div>
                </section>
            </main>

            <FxFooter />
        </div>
    );
};

export default PlatformHome;
