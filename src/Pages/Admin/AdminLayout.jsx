import React, { useState, useEffect, useRef } from 'react'
import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom'
import NotificationModal from './components/NotificationModal'
import { useNotifications } from '../../Context/NotificationContext'
import { useAuth } from '../../Context/AuthContext'
import { AdminBranchProvider, useAdminBranch } from '../../Context/AdminBranchContext'
import BranchSwitcher from './components/BranchSwitcher'
import { settingsAPI } from '../../utils/api'
import { resolveImageUrl } from '../../utils/image'
import { getSocket } from '../../utils/socket'
import { useAdminPrefetch } from '../../hooks/queries/useAdminPrefetch'
import { openUpgradePrompt } from '../../utils/upgradePromptBus'
import { buildAdminNavItems } from '../../utils/adminNav'
import { groupAdminNav, activeGroupId } from '../../utils/adminNavGroups'
import { buildCommands, buildQuickActions, buildBreadcrumbs, pushRecentPath } from '../../utils/adminCommands'
import CommandPalette from './components/CommandPalette'
import QuickAddMenu from './components/QuickAddMenu'
import Breadcrumbs from './components/Breadcrumbs'
import InstallAppBanner from '../../Components/Common/InstallAppBanner'
import TrialBanner from '../../Components/Common/TrialBanner'
import UpgradeModal from '../../Components/Common/UpgradeModal'


// Small inline component for the read-only banner's exit action. It
// flips the switcher back to Main (the owner's home branch) which
// also re-enables every nav tab automatically. Kept as its own
// component so the hook it uses doesn't bloat AdminLayoutInner.
const ReturnToMainButton = () => {
  const { branches, setSelectedBranchId } = useAdminBranch()
  const navigate = useNavigate()
  const handleReturn = () => {
    const main = branches.find(b => b.slug === 'main')
    if (main) {
      setSelectedBranchId(main._id)
      navigate('/admin/dashboard')
    }
  }
  return (
    <button
      type="button"
      onClick={handleReturn}
      className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-800 hover:bg-amber-100 text-xs font-bold transition"
    >
      <i className="fi fi-rr-arrow-left flex" />
      Back to Main
    </button>
  )
}

const AdminLayoutInner = () => {
  const navigate = useNavigate()
  const location = useLocation()
  const [isNotificationOpen, setIsNotificationOpen] = useState(false)
  const [isProfileOpen, setIsProfileOpen] = useState(false)
  const { unreadCount } = useNotifications()
  const { user, logout, hasPermission, hasFeature, tenant } = useAuth()
  // Cross-branch read-only mode: tenant owner has picked a SUB-branch
  // in the header switcher. They're "peeking" at that branch's
  // Dashboard — every other tab is hidden, and a hard navigation guard
  // bounces them back to /admin/dashboard if they try to deep-link.
  const { isCrossBranchReadOnly, selectedBranchId, branches } = useAdminBranch()
  const viewedBranch = branches.find(b => b._id === selectedBranchId) || null
  const [cafeName, setCafeName] = useState('')
  const [logoUrl, setLogoUrl] = useState('')
  const profileRef = useRef(null)
  const [openGroup, setOpenGroup] = useState(null)
  const navRef = useRef(null)
  // Prefetch the destination page's data on hover/focus — the click that
  // follows ~150ms later finds the cache already warm and renders instantly.
  const prefetchAdminPage = useAdminPrefetch()

  useEffect(() => {
    const loadCafeConfig = () => {
      settingsAPI.getSettings().then(res => {
        const general = res.data?.general
        if (general?.cafeName !== undefined) setCafeName(general.cafeName || '')
        if (general?.logoUrl !== undefined) setLogoUrl(general.logoUrl || '')
      }).catch(() => {})
    }
    loadCafeConfig()

    // Live-refresh when the cafe branding changes elsewhere (e.g. the
    // admin just uploaded a new logo from the Settings page). Backend
    // broadcasts `settings:updated` on every save, so we re-pull fresh
    // instead of waiting for the next full page reload.
    const socket = getSocket()
    const onSettingsUpdated = () => loadCafeConfig()
    socket.on('settings:updated', onSettingsUpdated)
    return () => socket.off('settings:updated', onSettingsUpdated)
  }, [])

  useEffect(() => {
    const handler = (e) => {
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setIsProfileOpen(false)
      }
    }
    if (isProfileOpen) document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [isProfileOpen])

  const handleLogout = () => {
    logout()
    navigate('/staff-login')
  }

  // Navigation Items
  //   permission : per-staff granular permission flag (set by restaurant admin)
  //   feature    : plan-level feature flag (set by Super Admin / subscription)
  //   ownerOnly  : item only visible to the tenant owner (role 'admin' with
  //                branch===null). Branch-pinned Branch Admins never see it.
  // Both are checked: a missing permission HIDES the item; a locked feature
  // KEEPS the item visible but renders a 'PRO' badge and routes to an
  // upgrade prompt instead of the page.
  const isBranchPinned = !!user?.branch          // true for Branch Admins
  const isTenantOwner  = user?.role === 'admin' && !isBranchPinned

  const allNavItems = [
    { name: 'Dashboard',  path: '/admin/dashboard', icon: 'fi fi-rr-dashboard-panel',    permission: null,           feature: null },
    { name: 'Tables & QR',path: '/admin/tables',    icon: 'fi fi-rr-qrcode',             permission: 'tables',       feature: null },
    { name: 'Orders',     path: '/admin/orders',    icon: 'fi fi-rr-shopping-cart',      permission: 'addOrders',    feature: null },
    { name: 'Menu',       path: '/admin/menu',      icon: 'fi fi-rr-restaurant',         permission: 'editMenu',     feature: null },
    // Refunds was its own tab until 2026-05-20 — now merged into the
    // Payments page as a Payments/Refunds section toggle. Keep the
    // permission gate on `viewPayments` since that's the role flag that
    // already covered both surfaces.
    { name: 'Payments',   path: '/admin/payments',  icon: 'fi fi-rr-money-bills-simple', permission: 'viewPayments', feature: null },
    { name: 'Wallet',     path: '/admin/wallet',    icon: 'fi fi-rr-wallet',             permission: null,           feature: 'walletLoyalty' },
    { name: 'Offers',     path: '/admin/offers',    icon: 'fi fi-rr-badge-percent',      permission: null,           feature: 'couponPromotions' },
    { name: 'Staff',      path: '/admin/staff',     icon: 'fi fi-rs-users',              permission: 'manageStaff',  feature: null },
    { name: 'Customers', path: '/admin/crm',       icon: 'fi fi-rr-circle-user',        permission: 'crm',          feature: 'crm' },
    { name: 'Inventory',  path: '/admin/inventory', icon: 'fi fi-rr-box',                permission: null,           feature: 'inventory' },
    { name: 'Bookings',   path: '/admin/bookings',  icon: 'fi fi-rr-calendar-check',     permission: 'reservation',  feature: 'advanceBookingTable' },
    // Incentives: hidden (not PRO-badged) when the plan lacks the module,
    // and only for an admin or staff holding the `incentives` permission.
    { name: 'Incentives', path: '/admin/incentives', icon: 'fi fi-rr-gift',              permission: 'incentives',   feature: 'incentives', hideWhenLocked: true },
    // Payroll (simple, attendance + wallet payout): admin only, shares the wallet's `tipManagement` gate.
    { name: 'Payroll',    path: '/admin/payroll',   icon: 'fi fi-rr-wallet',             permission: null,           feature: 'tipManagement', roles: ['admin'] },
    // Phase 6 — branch management is an owner-only feature. A branch-pinned
    // Branch Admin has nothing to do here; the whole tab is hidden for them.
    { name: 'Branches',   path: '/admin/branches',  icon: 'fi fi-rr-building',           permission: null,           feature: 'multiBranch', ownerOnly: true },
    // Developers: API keys + webhooks, owner only; PRO badge when the plan lacks `publicApi`.
    { name: 'Integrations', path: '/admin/developers', icon: 'fi fi-rr-code',             permission: null,           feature: 'publicApi', ownerOnly: true },
    // Audit Log (task 2.1): admin and manager only (backend scopes managers to their own actions).
    { name: 'Audit Log',  path: '/admin/audit',     icon: 'fi fi-rr-document',           permission: null,           feature: null, roles: ['admin', 'manager'] },
    // Accounts (3B.3 / 3B.5): daily cash closing, supplier bills, simple ledger / P&L. Admin and manager only.
    { name: 'Cash & books', path: '/admin/accounts',  icon: 'fi fi-rr-chart-pie',          permission: null,           feature: null, roles: ['admin', 'manager'] },
    // GST report, Tally export, emailed report schedules (export aids). Admin and manager only.
    { name: 'GST reports', path: '/admin/reports/tax', icon: 'fi fi-rr-file-invoice',     permission: null,           feature: 'revenueAnalytics', hideWhenLocked: true, roles: ['admin', 'manager'] },
  ]

  const navItems = buildAdminNavItems(allNavItems, {
    isTenantOwner, hasPermission, hasFeature, isCrossBranchReadOnly, role: user?.role,
  })

  // Hard guard for deep links — if the URL points anywhere other than
  // /admin/dashboard while we're in read-only sub-branch mode, bounce
  // back to the dashboard. Belt-and-braces alongside the nav filter,
  // since users can still type URLs or follow stale browser history.
  useEffect(() => {
    if (!isCrossBranchReadOnly) return
    if (location.pathname.startsWith('/admin/dashboard')) return
    navigate('/admin/dashboard', { replace: true })
  }, [isCrossBranchReadOnly, location.pathname, navigate])

  const { groups: navGroups, locked: lockedItems } = groupAdminNav(navItems)
  const currentGroupId = activeGroupId(navGroups, location.pathname)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const commands = buildCommands(navItems, navGroups)
  const quickActions = buildQuickActions(navItems)
  const breadcrumbs = buildBreadcrumbs(navGroups, location.pathname)

  const goTo = (c) => {
    if (c.locked) {
      openUpgradePrompt({ feature: c.feature, currentPlan: tenant?.planName, role: user?.role })
      return
    }
    navigate(c.path)
  }

  // Remember visited admin pages for the palette's "Recent" list.
  useEffect(() => {
    const hit = navItems.find(i => !i.locked && (location.pathname === i.path || location.pathname.startsWith(i.path + '/')))
    if (hit) pushRecentPath(hit.path)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname])

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPaletteOpen(o => !o)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    if (!openGroup) return
    const onDown = (e) => { if (navRef.current && !navRef.current.contains(e.target)) setOpenGroup(null) }
    const onKey = (e) => { if (e.key === 'Escape') setOpenGroup(null) }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey) }
  }, [openGroup])
  useEffect(() => { setOpenGroup(null) }, [location.pathname])

  const userName = user?.name || 'Admin'
  const fallbackAvatar = `https://ui-avatars.com/api/?name=${encodeURIComponent(userName)}&background=FE8301&color=fff`
  const userAvatar = resolveImageUrl(user?.avatar) || fallbackAvatar
  const cafeLogoUrl = resolveImageUrl(logoUrl)

  return (
    <div data-admin-layout className="min-h-screen w-full bg-[#FAF5F0] flex flex-col font-manrope text-gray-800">
      {/* Top Header */}
      <header className="bg-white pt-[14px] pb-[10px] relative z-50">
        <div className="w-full max-w-[1920px] mx-auto px-4 md:px-6 flex justify-between items-center gap-2">
          <div className="flex items-center gap-3 min-w-0">
            {cafeLogoUrl && (
              <img
                src={cafeLogoUrl}
                alt={cafeName || 'Restaurant'}
                // Header sits on a white background, so the logo renders
                // naked (no inner bg/border/padding box that would shrink
                // the actual artwork). Tall height + generous max-width
                // so wordmarks ("BESTO DINE") stay legible and square
                // crests still look proportionate via object-contain.
                className="h-10 md:h-16 w-auto max-w-[120px] md:max-w-[220px] object-contain shrink-0"
              />
            )}
            <div className="min-w-0 hidden sm:block">
              {/* Header label
                * --------------
                * Branch-pinned admin (e.g. "FC Road 2" under "Hotel Tip Top"):
                *   "Hotel Tip Top — FC Road 2"  — brand context first, branch second.
                * Tenant owner: just the brand ("Hotel Tip Top"). The cafeName
                * resolves to either Settings.general.cafeName (admin-edited)
                * or the tenant name as fallback, so we still get a sensible
                * value when Settings hasn't loaded yet.
                */}
              <h1 className="text-[16px] md:text-[20px] leading-[24px] md:leading-[28px] truncate font-semibold text-gray-900 tracking-tight">
                {(() => {
                  const brand = tenant?.name?.trim();
                  const branchLabel = (user?.branch?.displayLabel || user?.branch?.name || cafeName || '').trim();
                  if (isBranchPinned && brand && branchLabel && brand !== branchLabel) {
                    return `${brand} — ${branchLabel}`;
                  }
                  return brand || cafeName || 'Admin Panel';
                })()}
              </h1>
              <div className="flex items-center gap-2">
                <p className="text-[14px] leading-[20px] font-semibold font-manrope tracking-normal text-gray-900">Hello, {userName}</p>
              </div>
            </div>
          </div>
          {/* Branch switcher — tenant owner picks which branch to view;
              branch-pinned admins see a locked badge. Re-enabled 2026-05-20
              after the user reported "FC Road tables/areas leaking into
              Main" — the actual root cause was no UI to switch into Main
              specifically, so the default (no switcher = unfiltered)
              showed every branch's data merged together. */}
          <BranchSwitcher />
          <div className="flex items-center gap-2 md:gap-[16px]">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              aria-label="Search pages (Ctrl+K)"
              title="Search pages (Ctrl+K)"
              className="flex items-center justify-center gap-2 h-10 min-w-[40px] px-2.5 md:px-3 rounded-full border border-[#E5E0D8] text-[#8F6F50] hover:text-[#3B2A1A] text-[13px] font-[600] font-manrope transition-colors"
            >
              <i className="fi fi-rr-search text-[16px] flex" />
              <span className="hidden lg:inline">Search</span>
              <kbd className="hidden lg:inline text-[10px] font-[700] border border-[#E5E0D8] rounded-md px-1.5 py-0.5">Ctrl K</kbd>
            </button>
            <QuickAddMenu actions={quickActions} onSelect={goTo} />
            {/* Phase 5 step 4 — self-service subscription / upgrade page.
                Owner-only (tenant admin with no branch pin). The backend
                adminExclusive middleware on /tenant-billing/* is the
                actual source of truth — this is just a discoverability
                nudge that also gets hidden from Branch Admins. */}
            {isTenantOwner && (
              <NavLink
                to="/admin/subscription"
                className={({ isActive }) =>
                  `p-2.5 rounded-xl transition-all ${isActive
                    ? 'bg-[#FE8301] text-white shadow-sm'
                    : 'text-[#7D7380] hover:bg-orange-50 hover:text-[#FE8301]'
                  }`
                }
                title="Subscription & billing"
              >
                <i className="fi fi-rr-credit-card text-[20px] flex"></i>
              </NavLink>
            )}

            {/* Settings — owner-only (managers use section-level PATCH
                for the sections they're allowed to edit) */}
            {(
              <NavLink
                to="/admin/settings"
                className={({ isActive }) =>
                  `p-2.5 rounded-xl transition-all ${isActive
                    ? 'bg-[#FE8301] text-white shadow-sm'
                    : 'text-[#7D7380] hover:bg-orange-50 hover:text-[#FE8301]'
                  }`
                }
              >
                <i className="fi fi-rr-settings text-[20px] flex"></i>
              </NavLink>
            )}

            {/* Notification */}
            <button
              onClick={() => setIsNotificationOpen(true)}
              className={`relative p-2 transition-colors ${isNotificationOpen ? 'text-[#FE8301]' : 'text-gray-400 hover:text-orange-500'}`}
            >
              <i className="fi fi-rr-bell text-[20px]"></i>
              {unreadCount > 0 && (
                <span className="absolute top-[3px] right-[4px] min-w-[16px] h-[16px] flex items-center justify-center bg-red-500 text-white text-[10px] font-bold rounded-full px-1 border-2 border-white">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            {/* Admin Profile */}
            <div className="relative" ref={profileRef}>
              <button
                onClick={() => setIsProfileOpen(!isProfileOpen)}
                className="w-[40px] h-[40px] rounded-full overflow-hidden border border-gray-200 cursor-pointer hover:ring-2 hover:ring-[#FE8301]/30 transition-all"
              >
                <img
                  src={userAvatar}
                  alt={userName}
                  className="w-full h-full object-cover"
                  onError={(e) => { e.target.onerror = null; e.target.src = fallbackAvatar }}
                />
              </button>

              {isProfileOpen && (
                <div className="absolute right-0 top-[calc(100%+8px)] w-[200px] bg-white border border-gray-100 rounded-[12px] shadow-lg py-2 z-50">
                  <div className="px-4 py-2 border-b border-gray-100">
                    <p className="text-[14px] font-[600] text-[#1A181B] truncate">{userName}</p>
                    <p className="text-[12px] text-[#6B7280] truncate">{user?.email || ''}</p>
                  </div>
                  <button
                    onClick={handleLogout}
                    className="w-full text-left px-4 py-2.5 text-[13px] font-[500] text-[#DC2626] hover:bg-red-50 transition-colors flex items-center gap-2"
                  >
                    <i className="fi fi-rr-sign-out-alt text-[14px] flex"></i>
                    Logout
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Navigation Bar */}
      <nav className="bg-white border-b border-[#E5E0D8] sticky top-0 z-40" ref={navRef}>
        <div className="w-full max-w-[1920px] mx-auto px-4 md:px-6 flex items-center gap-2 overflow-x-auto no-scrollbar">
          <ul className="flex items-center gap-10 min-w-max">
            {navGroups.map((g) => {
              const active = g.id === currentGroupId
              const multi = g.items.length > 1
              const here = multi && active ? g.items.find(i => location.pathname === i.path || location.pathname.startsWith(i.path + '/')) : null
              const cls = `relative flex items-center gap-2 h-12 text-[13px] font-[700] font-manrope whitespace-nowrap transition-colors ${active ? 'text-[#D96C00]' : 'text-[#8F6F50] hover:text-[#3B2A1A]'}`
              const underline = active ? <span className="absolute left-0 right-0 bottom-0 h-[2px] bg-[#FE8301]" /> : null
              return (
                <li key={g.id}>
                  {multi ? (
                    <button
                      type="button"
                      aria-haspopup="menu"
                      aria-expanded={openGroup?.id === g.id}
                      onClick={(e) => {
                        const r = e.currentTarget.getBoundingClientRect()
                        setOpenGroup(o => (o?.id === g.id ? null : { id: g.id, left: Math.max(8, Math.min(r.left, window.innerWidth - 248)), top: r.bottom + 4 }))
                      }}
                      className={cls}
                    >
                      <i className={`${g.icon} text-[15px] flex`}></i>
                      {g.label}
                      {here && <span className="font-[600] text-[#8F6F50]">· {here.name}</span>}
                      <i className={`fi fi-rr-angle-small-down text-[14px] flex transition-transform ${openGroup?.id === g.id ? 'rotate-180' : ''}`}></i>
                      {underline}
                    </button>
                  ) : (
                    <NavLink
                      to={g.items[0].path}
                      onMouseEnter={() => prefetchAdminPage(g.items[0].path)}
                      onFocus={() => prefetchAdminPage(g.items[0].path)}
                      className={cls}
                    >
                      <i className={`${g.icon} text-[15px] flex`}></i>
                      {g.label}
                      {underline}
                    </NavLink>
                  )}
                </li>
              )
            })}
          </ul>
          {lockedItems.length > 0 && (
            <div className="ml-auto shrink-0">
              <button
                type="button"
                onClick={(e) => {
                  const r = e.currentTarget.getBoundingClientRect()
                  setOpenGroup(o => (o?.id === '__more' ? null : { id: '__more', left: Math.max(8, Math.min(r.right - 240, window.innerWidth - 248)), top: r.bottom + 4 }))
                }}
                className="flex items-center gap-2 h-12 text-[13px] font-[700] font-manrope text-[#8F6F50] hover:text-[#3B2A1A] whitespace-nowrap"
              >
                <i className="fi fi-rr-apps text-[14px] flex"></i>
                More features
                <span className="text-[10px] font-[700] px-1.5 rounded-full border border-[#D0D5DD]">{lockedItems.length}</span>
              </button>
            </div>
          )}
        </div>
        {openGroup && (
          <div
            role="menu"
            className="fixed w-[240px] bg-white rounded-[20px] border border-[#E5E0D8] z-50 overflow-hidden py-1"
            style={{ left: openGroup.left, top: openGroup.top }}
          >
            {openGroup.id === '__more' ? (
              <>
                <p className="px-5 pt-3 pb-1 text-[11px] uppercase tracking-wide font-[700] text-[#8F6F50]">Not in your plan</p>
                {lockedItems.map((item) => (
                  <button
                    key={item.name}
                    type="button"
                    role="menuitem"
                    onClick={() => { setOpenGroup(null); openUpgradePrompt({ feature: item.feature, currentPlan: tenant?.planName, role: user?.role }) }}
                    className="w-full flex items-center gap-3 px-5 py-2.5 text-left text-[13px] font-[600] font-manrope text-[#8F6F50] hover:text-[#3B2A1A] hover:shadow-[inset_3px_0_0_#FE8301] transition"
                  >
                    <i className={`${item.icon} text-[15px] flex`}></i>
                    <span className="flex-1">{item.name}</span>
                    <span className="text-[9px] font-[700] tracking-wider px-1.5 py-[1px] rounded-full border border-[#D0D5DD] uppercase">Pro</span>
                  </button>
                ))}
              </>
            ) : (
              (navGroups.find(g => g.id === openGroup.id)?.items || []).map((item) => (
                <NavLink
                  key={item.path}
                  to={item.path}
                  role="menuitem"
                  onMouseEnter={() => prefetchAdminPage(item.path)}
                  onClick={() => setOpenGroup(null)}
                  className={({ isActive }) => `flex items-center gap-3 px-5 py-2.5 text-[13px] font-[600] font-manrope transition hover:shadow-[inset_3px_0_0_#FE8301] ${isActive ? 'text-[#D96C00]' : 'text-[#8F6F50] hover:text-[#3B2A1A]'}`}
                >
                  <i className={`${item.icon} text-[15px] flex`}></i>
                  {item.name}
                </NavLink>
              ))
            )}
          </div>
        )}
      </nav>

      {/* Cross-branch read-only banner — only when tenant owner is
          peeking at a sub-branch dashboard from Main. Loud enough that
          the owner cannot miss what scope they're in; the "Back to
          Main" button flips them back to full edit access. */}
      {isCrossBranchReadOnly && (
        <div className="w-full max-w-[1920px] mx-auto px-4 md:px-6 pt-3">
          <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-amber-50 border border-amber-200">
            <div className="flex items-center gap-2 text-amber-900 text-[13px] font-semibold">
              <i className="fi fi-rr-eye flex" />
              <span>
                Viewing <span className="font-bold">{viewedBranch?.name || 'sub-branch'}</span> in read-only mode.
                Other tabs are disabled — branch admins manage their own data.
              </span>
            </div>
            <ReturnToMainButton />
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col pt-4 px-4 md:pt-4 md:px-6 overflow-visible w-full max-w-[1920px] mx-auto">
        <TrialBanner />
        <UpgradeModal />
        <InstallAppBanner className="mb-4" />
        <Breadcrumbs crumbs={breadcrumbs} />
        <Outlet />
      </main>

      <CommandPalette
        isOpen={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        commands={commands}
        onSelect={goTo}
      />
      <NotificationModal
        isOpen={isNotificationOpen}
        onClose={() => setIsNotificationOpen(false)}
      />
    </div>
  )
}

// Wrap the inner layout with AdminBranchProvider so that all admin
// pages can read the branch selection via useAdminBranch().
const AdminLayout = () => (
  <AdminBranchProvider>
    <AdminLayoutInner />
  </AdminBranchProvider>
)

export default AdminLayout
