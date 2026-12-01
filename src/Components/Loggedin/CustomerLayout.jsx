import React, { useEffect, useState, useCallback, useRef } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import { Clock } from 'lucide-react';
import useSocketEvent, { useSocketConnected, useSocketReconnect } from '../../hooks/useSocketEvent';
import { useAuth } from '../../Context/AuthContext';
import api from '../../utils/api';
import toast from 'react-hot-toast';
import { getSocket, joinRoom, leaveRoom } from '../../utils/socket';
import { activeRestaurantPath, getActiveTenantSlug } from '../../utils/tenant';
import {
    SCAN_TABLE_PATH,
    SCAN_REQUIRED_EVENT,
    needsTableScan,
    clearDineInTable,
    requestTableScan,
    applyTableMoved,
    markScanOrderExpired,
    getScanOrderWindowMinutes,
} from '../../utils/dineInSession';
import { getCustomerOrderSession, readRecoveryOrderIds } from '../../utils/customerOrderIds';

/**
 * CustomerLayout — wrapper for every /loggedin and QR-guest page.
 *
 * Hosts the "session ended due to inactivity" overlay. Two trigger
 * paths, so this works even if one fails:
 *
 *   (a) Socket push — the backend sweeper auto-frees the table at
 *       the GRACE window and emits `session:ended` to the
 *       `table:<id>` room the guest joined on scan.
 *
 *   (b) Client-side watchdog — a 60-second setInterval checks
 *       "scanSessionStart" (stamped by ScanTable.jsx on QR scan)
 *       and fires locally if the guest has been here past the
 *       grace window with no order placed, independent of the
 *       socket delivery.
 *
 * (a) is faster and also syncs the admin side; (b) is the reliable
 * backup when sockets are flaky or the server event is missed.
 *
 * The whole system only runs for a QR-scan session (scanToken +
 * dineInTable in localStorage). A logged-in customer or an
 * unauthenticated browser at `/` is untouched.
 */
// The grace window is the scan order window the server sent with the scan
// (5 minutes by default, utils/dineInSession.getScanOrderWindowMinutes). When
// it runs out with no order the diner is signed out and the menu becomes
// browse-only until they scan again.
const WATCHDOG_INTERVAL_MS = 60 * 1000;

const CustomerLayout = () => {
    const navigate = useNavigate();
    const { pathname } = useLocation();

    // ── Table-scan gate ─────────────────────────────────────────────
    // Dine-in ordering must be bound to a scanned table. Anything that
    // discovers the table is missing (add-to-cart without a table, a
    // TABLE_UNAVAILABLE / TABLE_REQUIRED API error) fires
    // SCAN_REQUIRED_EVENT; route to the scan screen, which explains why.
    useEffect(() => {
        const onScanRequired = (e) => {
            if (window.location.pathname.startsWith('/scan')) return;
            navigate(SCAN_TABLE_PATH, { replace: true, state: { reason: e?.detail?.reason || 'no_table' } });
        };
        window.addEventListener(SCAN_REQUIRED_EVENT, onScanRequired);
        return () => window.removeEventListener(SCAN_REQUIRED_EVENT, onScanRequired);
    }, [navigate]);

    // Checkout pages are unreachable for a table-less dine-in guest
    // (deep link, back button, stale cart from before the table was
    // removed) — send them to scan instead of a doomed Place Order.
    useEffect(() => {
        const CHECKOUT_PATHS = ['/customer/cart', '/customer/payment'];
        if (CHECKOUT_PATHS.includes(pathname) && needsTableScan()) {
            navigate(SCAN_TABLE_PATH, { replace: true, state: { reason: 'no_table' } });
        }
    }, [pathname, navigate]);
    const { exitGuestMode, logout, user, isLoggedIn, isGuest } = useAuth();
    const [expired, setExpired] = useState(false);
    // true when staff closed the table (free table / free all) — different
    // wording, and a logged-in customer is signed out for real on exit.
    const [staffClosed, setStaffClosed] = useState(false);
    const [countdown, setCountdown] = useState(10);
    const [graceMinutes, setGraceMinutes] = useState(getScanOrderWindowMinutes);

    // ── Safety net: claim the dine-in table for the logged-in user ──
    // Login.jsx and OTP.jsx fire POST /tables/:id/claim on the happy
    // path, but a customer can land here through other routes too —
    // ProtectedRoute redirect-back, deep links, browser refresh on a
    // claimed session, etc. Without this re-trigger, those paths would
    // still show "Walk-in Guest" on the admin Live Feed drawer.
    //
    // The claim endpoint is idempotent for the same user and refuses
    // (409) for a different user, so calling it on every entry to the
    // customer layout is safe. We track per-table-id+user-id pairs in
    // a ref to avoid re-firing on every re-render.
    const claimedRef = useRef(new Set());
    const userIdForClaim = user?._id || user?.id || null;
    useEffect(() => {
        if (!isLoggedIn || !userIdForClaim) return;
        if (user?.role && user.role !== 'customer') return;   // only customers
        let tableId = null;
        try {
            const t = JSON.parse(localStorage.getItem('dineInTable') || 'null');
            tableId = t?._id || null;
        } catch { /* ignore */ }
        if (!tableId) return;

        const key = `${tableId}:${userIdForClaim}`;
        if (claimedRef.current.has(key)) return;
        claimedRef.current.add(key);

        api.post(`/tables/${tableId}/claim`).catch((err) => {
            // 409 = another diner already owns it — leave their snapshot
            // alone. Anything else is logged so a misconfigured tenant /
            // expired token shows up in the console without spamming the
            // user.
            if (err?.response?.status !== 409) {
                console.warn('[CustomerLayout] table claim failed:', err?.response?.data || err.message);
            }
        });
    }, [isLoggedIn, userIdForClaim, user?.role]);

    // Guest counterpart of the claim above: a guest who reaches the menu by
    // refresh / deep link (not through the "Continue as Guest" button, which
    // already fires this) still occupies the table they scanned. Idempotent
    // on the server; once per table per mount.
    const occupiedRef = useRef(new Set());
    useEffect(() => {
        if (!isGuest || isLoggedIn) return;
        let tableId = null;
        try {
            const t = JSON.parse(localStorage.getItem('dineInTable') || 'null');
            tableId = t?._id || null;
        } catch { /* ignore */ }
        if (!tableId || !localStorage.getItem('scanToken')) return;
        if (occupiedRef.current.has(tableId)) return;
        occupiedRef.current.add(tableId);
        api.post(`/tables/${tableId}/occupy`).catch(() => { /* best-effort */ });
    }, [isGuest, isLoggedIn]);

    // Does this browser currently hold a QR scan session?
    const hasScanSession = useCallback(() => {
        if (typeof window === 'undefined') return false;
        const token = localStorage.getItem('scanToken');
        let table = null;
        try { table = JSON.parse(localStorage.getItem('dineInTable') || 'null'); } catch { /* ignore */ }
        return Boolean(token && table?._id);
    }, []);

    const currentTableId = useCallback(() => {
        try {
            const t = JSON.parse(localStorage.getItem('dineInTable') || 'null');
            return t?._id || null;
        } catch { return null; }
    }, []);

    // Returns true if this guest has remembered order IDs for the current
    // session — a rough proxy for "placed something since scanning".
    // The admin-side sweeper uses the authoritative Mongo check; this
    // is just the client-side fallback, so a coarse check is fine.
    const hasPlacedAnyOrder = useCallback(() => {
        try {
            return readRecoveryOrderIds(getCustomerOrderSession(user, isLoggedIn)).length > 0;
        } catch { return false; }
    }, [user, isLoggedIn]);

    // ── Path (a): socket push from the backend sweeper ────────────
    // Staff freed this diner's table (single table or all tables). Works for
    // guests (scan session) and logged-in customers alike.
    const handleStaffClosed = useCallback(() => {
        // Drop the table binding / scan token right away so nothing keeps
        // sending a revoked token; the auth sign-out happens when the
        // overlay is dismissed (see finishExit).
        clearDineInTable();
        setStaffClosed(true);
        setExpired(true);
    }, []);

    // ── Path (a): socket push from the backend sweeper / staff ────
    useSocketEvent('session:ended', (payload = {}) => {
        if (payload.reason === 'table-freed' || payload.reason === 'all-tables-freed') {
            // Per-user push has no tableId: accept. A table-room push for a
            // different table is not ours.
            const myTableId = currentTableId();
            if (payload.tableId && myTableId && String(payload.tableId) !== String(myTableId)) return;
            if (!payload.tableId && !hasScanSession() && !isLoggedIn) return;
            handleStaffClosed();
            return;
        }
        if (!hasScanSession()) return;
        const myTableId = currentTableId();
        if (payload.tableId && myTableId && String(payload.tableId) !== String(myTableId)) return;
        if (payload.graceMinutes) setGraceMinutes(Number(payload.graceMinutes));
        setExpired(true);
    });

    // API fallback: a request with a revoked scan token got 401
    // TABLE_SESSION_ENDED (utils/api.js dispatches this event).
    useEffect(() => {
        const onEnded = () => handleStaffClosed();
        window.addEventListener('bd:table-session-ended', onEnded);
        return () => window.removeEventListener('bd:table-session-ended', onEnded);
    }, [handleStaffClosed]);

    // ── QA #14: the admin deleted / disabled this table ───────────
    // Lock ordering the moment it happens instead of letting the diner
    // build a cart that fails at Place Order. Same hand-off the API
    // layer uses for a TABLE_UNAVAILABLE response: drop the dead table
    // binding and route to the scan screen, which explains why.
    const tableGone = useCallback(() => {
        clearDineInTable();
        requestTableScan('table_removed');
    }, []);
    useSocketEvent('table:unavailable', (payload = {}) => {
        const myTableId = currentTableId();
        if (!myTableId || String(payload.tableId) !== String(myTableId)) return;
        tableGone();
    });
    // ── Staff moved this party to another table ───────────────────
    // Swap the table + scan token in place (cart and login untouched),
    // follow the new table room, and tell the diner. A push whose
    // fromTableId is a different table is not ours.
    useSocketEvent('table:moved', (payload = {}) => {
        if (!hasScanSession()) return;
        const myTableId = currentTableId();
        if (payload.fromTableId && myTableId && String(payload.fromTableId) !== String(myTableId)) return;
        if (!payload.toTableId) return;
        const newId = applyTableMoved(payload);
        if (!newId) return;
        try {
            if (myTableId && String(myTableId) !== String(newId)) leaveRoom(`table:${myTableId}`);
            joinRoom(`table:${newId}`);
            // The handshake carries the scan token — reconnect so the
            // server authorizes the new room with the fresh token.
            const s = getSocket();
            s.disconnect();
            s.connect();
        } catch { /* socket best-effort; the next reconnect re-joins */ }
        toast(`Your table is now ${payload.toTableName || 'changed'}`, { icon: '🪑' });
    });
    // A push can be missed (screen off, network drop): re-check when the
    // socket reconnects or the page becomes visible again.
    const checkTableStillAvailable = useCallback(() => {
        const myTableId = currentTableId();
        if (!myTableId) return;
        // The scan page clears the tenant on mount, so a check fired from
        // here with the previous scan's table id goes out with no
        // X-Restaurant-Slug and the API answers 400 TENANT_REQUIRED.
        if (window.location.pathname.startsWith('/scan') || !getActiveTenantSlug()) return;
        api.get(`/tables/${myTableId}/availability`, { _silent: true, _isBackground: true })
            .then((res) => { if (res?.data?.available === false) tableGone(); })
            .catch(() => { /* offline / transient — the next check or Place Order catches it */ });
    }, [currentTableId, tableGone]);
    useSocketReconnect(checkTableStillAvailable);
    useEffect(() => {
        const onVisible = () => { if (document.visibilityState === 'visible') checkTableStillAvailable(); };
        checkTableStillAvailable();
        document.addEventListener('visibilitychange', onVisible);
        return () => document.removeEventListener('visibilitychange', onVisible);
    }, [checkTableStillAvailable]);

    // ── Path (b): client-side watchdog ────────────────────────────
    // BUG #23 — while the socket is live, the server's session:ended
    // push (table:<id> room, auto-joined from the scan token) is the
    // source of truth, so the 60s ticker only runs while disconnected.
    // One check still runs on mount / whenever connectivity flips so a
    // push missed while offline is caught.
    const socketLive = useSocketConnected();
    useEffect(() => {
        if (expired) return;
        const check = () => {
            if (expired) return;
            if (!hasScanSession()) return;
            const start = Number(localStorage.getItem('scanSessionStart') || 0);
            if (!start) return;
            const elapsedMin = (Date.now() - start) / 60000;
            if (elapsedMin < graceMinutes) return;
            if (hasPlacedAnyOrder()) return;   // they're a real active guest
            setExpired(true);
        };
        check();                                        // run once immediately
        // The window is only a few minutes long, so don't wait for the 60 s
        // ticker (or the server push) to notice it: fire exactly when it ends.
        const start = Number(localStorage.getItem('scanSessionStart') || 0);
        const exactTimer = start
            ? setTimeout(check, Math.max(500, start + graceMinutes * 60000 - Date.now() + 250))
            : null;
        if (socketLive) return () => { if (exactTimer) clearTimeout(exactTimer); };
        const id = setInterval(check, WATCHDOG_INTERVAL_MS);
        return () => { clearInterval(id); if (exactTimer) clearTimeout(exactTimer); };
    }, [expired, graceMinutes, hasScanSession, currentTableId, hasPlacedAnyOrder, socketLive]);

    // The server refused an order because the scan window had passed
    // (403 SCAN_SESSION_EXPIRED, utils/api.js): end the session the same way.
    useEffect(() => {
        const onWindowEnded = () => { if (!expired) setExpired(true); };
        window.addEventListener('bd:scan-order-window-ended', onWindowEnded);
        return () => window.removeEventListener('bd:scan-order-window-ended', onWindowEnded);
    }, [expired]);

    // Countdown + redirect once the overlay is up.
    const finishExit = () => {
        // Where to land afterwards - read before sign-out can clear the tenant.
        const landing = activeRestaurantPath();
        // Ran out of time with no order: the menu stays viewable but nothing
        // can be ordered until they scan a table again (browse-only).
        if (!staffClosed) markScanOrderExpired();
        // Staff closing the table, or the order window running out, both end
        // a signed-in customer's session too (not just a guest's).
        if (user?.role === 'customer' && isLoggedIn && typeof logout === 'function') {
            try { logout(); } catch { /* ignore */ }
        }
        exitGuestMode();
        clearDineInTable();
        try { localStorage.removeItem('scanSessionStart'); } catch { /* ignore */ }
        navigate(landing, { replace: true });
    };

    useEffect(() => {
        if (!expired) return;
        if (countdown <= 0) {
            finishExit();
            return;
        }
        const t = setTimeout(() => setCountdown((c) => c - 1), 1000);
        return () => clearTimeout(t);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [expired, countdown]);

    const handleLeaveNow = () => finishExit();

    return (
        <div className="w-full min-h-screen xl:px-[300px] bg-white">
            <Outlet />

            {expired && (
                <div className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 font-manrope">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6 text-center">
                        <div className="mx-auto w-16 h-16 rounded-full bg-[#FFF3E6] flex items-center justify-center mb-5">
                            <Clock size={28} className="text-[#FE8301]" strokeWidth={1.75} />
                        </div>
                        <h2 className="text-[20px] font-[700] text-gray-900">Session ended</h2>
                        <p className="text-[14px] text-gray-500 mt-2 leading-relaxed">
                            {staffClosed
                                ? 'Your table has been closed by the restaurant. Thank you for dining with us!'
                                : `No order was placed within ${graceMinutes} minutes of scanning, so you have been signed out. You can still look at the menu, but to order please scan the QR code on your table again.`}
                        </p>
                        <p className="text-[12px] text-gray-400 mt-4">
                            Redirecting in {countdown}…
                        </p>
                        <button
                            onClick={handleLeaveNow}
                            className="w-full mt-5 py-3 bg-[#FE8301] text-white rounded-[10px] font-[600] text-[15px] hover:bg-[#DC6803] transition-colors"
                        >
                            Leave now
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
};

export default CustomerLayout;
