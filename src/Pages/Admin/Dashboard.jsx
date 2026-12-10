import React, { useState, useEffect } from 'react'
import { ChevronRight, Zap, Users, Flame } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import NeedsAttention from './components/NeedsAttention'
import BookingDrawer from './components/BookingDrawer'
import BusinessReportModal from './components/BusinessReportModal'
import { useAuth } from '../../Context/AuthContext'
import { useTelemetry } from '../../hooks/queries/adminQueries'
import { useAdminBranch } from '../../Context/AdminBranchContext'
import { SkeletonStatGrid, SkeletonRows } from '../../Components/Common/Skeleton'
import { AlertCircle } from 'lucide-react'
import { CARD, WarmStyles, Pulse, Plates, WaveChart } from './components/deck/WarmKit'

// ─── Warm Dashboard ──────────────────────────────────────────────────────────
// A kitchen-pass feel instead of a control room: cream paper, soft shapes, serif
// numbers, tables drawn as plates, orders as paper tickets, plain-language copy.
const INK = '#3B2A1A'
const MUTED = '#8F6F50'
const C = { orange: '#FE8301', sage: '#4FA36B', butter: '#F5B93B', berry: '#E0457B', sky: '#4C9BF5', plum: '#7C5CE6' }

const EARNINGS_OPTIONS = [
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
]

// Friendly names for the kitchen stages, each with its own paper colour.
const STAGES = [
  { key: 'late', title: 'Running late', hint: 'needs a nudge', match: ['Overdue', 'Delayed'], paper: '#FFFFFF', edge: '#F9C5D1', ink: '#B4234F' },
  { key: 'new', title: 'Just in', hint: 'waiting for the kitchen', match: ['New'], paper: '#FFFFFF', edge: '#C6DDFB', ink: '#1F5FBF' },
  { key: 'preparing', title: 'On the stove', hint: 'being cooked', match: ['Preparing'], paper: '#FFFFFF', edge: '#F8D7A6', ink: '#B25E00' },
  { key: 'ready', title: 'Ready to serve', hint: 'send it out', match: ['Ready'], paper: '#FFFFFF', edge: '#BDE3C8', ink: '#2F7D4B' },
]

const Title = ({ children, hint, right }) => (
  <div className="flex items-end justify-between gap-3 mb-4">
    <div>
      <h2 className="font-manrope text-[16px] leading-[22px] font-[800]" style={{ color: INK }}>{children}</h2>
      {hint && <p className="text-[12px] font-[600] mt-0.5" style={{ color: MUTED }}>{hint}</p>}
    </div>
    {right}
  </div>
)

const Segmented = ({ options, value, onChange, color = C.orange }) => (
  <div className="flex p-1 rounded-full border border-[#E5E0D8] bg-white">
    {options.map(o => {
      const v = o.value ?? o
      return (
        <button key={v} onClick={() => onChange(v)}
          className={`px-3.5 h-[30px] rounded-full text-[12px] font-[700] whitespace-nowrap transition-all ${v === value ? 'border border-current' : 'border border-transparent hover:text-[#3B2A1A]'}`}
          style={{ color: v === value ? color : MUTED }}>
          {o.label ?? o}
        </button>
      )
    })}
  </div>
)

const RequestCard = ({ req, onAssign }) => {
  const late = !!req.isOverdue
  const accepted = req.status === 'accepted' && req.waiterName
  return (
    <div className="flex items-center gap-3 rounded-[20px] p-3 border" style={{ borderColor: late ? '#B4234F' : '#E5E0D8' }}>
      <div className="w-12 h-12 rounded-full flex items-center justify-center text-[14px] font-[800] shrink-0 border-2" style={{ color: late ? '#B4234F' : INK, borderColor: late ? '#B4234F' : '#E5E0D8' }}>{req.table}</div>
      <div className="flex-1 min-w-0">
        <p className="text-[14px] font-[800] truncate" style={{ color: late ? '#B4234F' : INK }}>{req.typeLabel || req.type}</p>
        <p className="text-[12px] font-[500] truncate" style={{ color: MUTED }}>{req.location || '—'}</p>
        <p className="text-[12px] font-[700] mt-0.5" style={{ color: late ? '#B4234F' : accepted ? MUTED : '#8A5A00' }}>
          {late ? 'Waiting too long' : accepted ? `${req.waiterName} is on it` : req.status === 'pending' ? 'Waiting for a waiter' : ''}
        </p>
      </div>
      <div className="flex flex-col items-end gap-1.5 shrink-0">
        <span className="text-[11px] font-[600] tabular-nums" style={{ color: MUTED }}>{req.time}</span>
        {late && (
          <button onClick={() => onAssign?.(req)} className="text-[12px] font-[800] text-white px-3.5 py-1.5 rounded-full hover:brightness-105 active:scale-95 transition" style={{ backgroundColor: '#E56F00' }}>
            Send a waiter
          </button>
        )}
      </div>
    </div>
  )
}

// A booking as a little calendar leaf + details.
const BookingCard = ({ b, onView }) => {
  const isTable = b.type === 'Table'
  const tone = (b.status === 'Ongoing' || b.status === 'Confirmed') ? { bg: '#EDF8F0', fg: '#2F7D4B' } : b.status === 'Pending' ? { bg: '#FFF4E3', fg: '#9A5200' } : { bg: '#EEF5FF', fg: '#1F5FBF' }
  const parts = String(b.date || '').split(' ')
  const [day, mon] = parts.length >= 2 ? [parts[0], parts[1]] : [b.date, '']
  return (
    <button onClick={() => onView(b)} className="text-left flex gap-3 items-center rounded-[22px] p-3 border border-[#E5E0D8] hover:border-[#3B2A1A] hover:-translate-y-0.5 transition-all">
      <div className="w-14 shrink-0 rounded-2xl overflow-hidden text-center border border-[#E5E0D8]">
        <div className="text-[10px] font-[800] uppercase py-0.5 border-b border-[#E5E0D8]" style={{ color: isTable ? '#2F7FE0' : C.plum }}>{mon || (isTable ? 'Table' : 'Event')}</div>
        <div className="font-manrope text-[16px] leading-[22px] font-[800]" style={{ color: INK }}>{day || '–'}</div>
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-[800] truncate" style={{ color: INK }}>{b.customer}</p>
        <p className="text-[12px] font-[600] truncate" style={{ color: MUTED }}>{b.table} · {b.time || b.timeSlot || '—'}</p>
        <div className="mt-1.5 flex items-center gap-2">
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-[700] border" style={{ borderColor: tone.fg, color: tone.fg }}>{b.status}</span>
          <span className="flex items-center gap-1 text-[12px] font-[700]" style={{ color: MUTED }}><Users size={12} />{b.guests}</span>
        </div>
      </div>
    </button>
  )
}

// ─── Main Dashboard ──────────────────────────────────────────────────────────
const Dashboard = () => {
    const navigate = useNavigate()
    const { user } = useAuth()
    const [rushMode, setRushMode] = useState(false)
    const [bookingFilter, setBookingFilter] = useState('All')
    const [timeFilter, setTimeFilter] = useState('Today')
    const [earningsPeriod, setEarningsPeriod] = useState('daily')
    // When true, the operator has explicitly picked a period from the
    // dropdown and the auto-switcher below stops overriding it. Resets
    // whenever the selected branch changes so a fresh branch gets
    // auto-picked on its own data.
    const [userPickedPeriod, setUserPickedPeriod] = useState(false)
    const [selectedBooking, setSelectedBooking] = useState(null)
    const [isDrawerOpen, setIsDrawerOpen] = useState(false)
    // Detailed business report (date-range, patterns, trends, CSV export) —
    // opened on demand by clicking either bottom card, so the dashboard stays
    // a clean live snapshot and the deep analysis lives one click away.
    const [showReportModal, setShowReportModal] = useState(false)

    // Branch scope comes from the global AdminBranchContext switcher
    // (rendered once in AdminLayout's header). Dashboard no longer
    // hosts its own local picker — there used to be one but it
    // excluded Main from its list and showed an "Aggregated view"
    // option, which contradicted the new "tenant owner = Main admin,
    // exactly one branch always" rule. The header switcher already
    // persists to localStorage and the global axios interceptor
    // injects `?branch=<id>` automatically.
    const { selectedBranchId } = useAdminBranch()

    // Telemetry — refetches every 30s and on param change (period / branch /
    // time filter). React Query keeps the previous payload visible while a
    // new branch loads (no spinner flicker between branches).
    const {
        data: telemetry,
        isLoading,
        isError,
        refetch: fetchTelemetry,
    } = useTelemetry({
        earningsPeriod,
        timeFilter,
        // Tenant owner is always scoped to exactly one branch (Main by
        // default; sub-branch via the header switcher). Branch-pinned
        // admins ignore this and let their JWT pin drive the backend.
        branch: selectedBranchId,
    })

    const loading = isLoading
    const error = isError ? 'Failed to load dashboard data' : null

    const handleViewBooking = (booking) => {
        setSelectedBooking(booking)
        setIsDrawerOpen(true)
    }

    const handleEarningsChange = (period) => {
        setEarningsPeriod(period)
        setUserPickedPeriod(true)
    }

    // Auto-switch the earnings chart based on whether the tenant/branch
    // has any orders today. Zero orders → Monthly (so a fresh tenant sees
    // something useful instead of an empty hourly chart). First order
    // placed → Daily (hourly) view. User dropdown selection wins.
    useEffect(() => {
        if (userPickedPeriod || !telemetry) return
        const todayOrders = telemetry?.stats?.todayOrders ?? 0
        if (todayOrders === 0 && earningsPeriod !== 'monthly') {
            setEarningsPeriod('monthly')
        } else if (todayOrders > 0 && earningsPeriod !== 'daily') {
            setEarningsPeriod('daily')
        }
    }, [telemetry, userPickedPeriod, earningsPeriod])

    // Branch switch resets the override so the new branch re-evaluates.
    useEffect(() => {
        setUserPickedPeriod(false)
    }, [selectedBranchId])

    const earningsSummary = telemetry?.earningsSummary || null
    const formatRupee = (v) => `₹${Number(v || 0).toLocaleString('en-IN')}`

    const customerRequests = telemetry?.customerRequests || []

    // ── Loading State ────────────────────────────────────────────────────────
    // Skeleton paints the page shell (stat cards + booking list) instantly
    // so the admin sees layout structure within ~50ms instead of a centred
    // spinner. The real content swaps in when the query resolves.
    if (loading && !telemetry) {
        return (
            <div className="space-y-6 py-6">
                <SkeletonStatGrid count={5} />
                <SkeletonRows count={6} />
            </div>
        )
    }

    // ── Error State (only if we have no data at all) ─────────────────────────
    if (error && !telemetry) {
        return (
            <div className="h-full flex flex-col items-center justify-center gap-3 py-20">
                <AlertCircle size={36} className="text-[#EF4444]" />
                <p className="text-[14px] font-[600] text-[#1A181B] font-manrope">{error}</p>
                <button
                    onClick={() => fetchTelemetry()}
                    className="px-4 py-2 rounded-lg bg-[#FE8301] text-white text-[14px] font-[600] font-manrope"
                >
                    Retry
                </button>
            </div>
        )
    }

    const stats = telemetry?.stats || {}
    const liveOrders = telemetry?.liveOrders || []
    const activeTables = stats.activeTables || 0
    const freeTables = stats.freeTables || 0
    const totalTables = activeTables + freeTables
    const topItems = telemetry?.topItems || []
    const topMax = Math.max(...topItems.map(t => t.count), 1)
    const lateCount = liveOrders.filter(o => ['Overdue', 'Delayed'].includes(o.status)).length
    const overdueReq = customerRequests.filter(r => r.isOverdue).length
    const nOrders = stats.pendingOrders ?? 0
    const accent = rushMode ? C.berry : C.orange
    const hour = new Date().getHours()
    const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
    const firstName = (user?.name || '').split(' ')[0]
    const todayLabel = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })

    // One sentence that tells the story of the moment.
    const story = (() => {
        const bits = []
        if (activeTables) bits.push(<span key="t"><b style={{ color: '#D96C00' }}>{activeTables}</b> {activeTables === 1 ? 'table is' : 'tables are'} seated</span>)
        if (nOrders) bits.push(<span key="o"><b style={{ color: '#2F7FE0' }}>{nOrders}</b> {nOrders === 1 ? 'order is' : 'orders are'} with the kitchen</span>)
        if (lateCount) bits.push(<span key="l"><b style={{ color: '#C2325F' }}>{lateCount}</b> running late</span>)
        if (overdueReq) bits.push(<span key="r"><b style={{ color: '#C2325F' }}>{overdueReq}</b> {overdueReq === 1 ? 'guest needs' : 'guests need'} a waiter</span>)
        if (!bits.length) return "It's calm right now. The floor is quiet and the kitchen is clear."
        return bits.reduce((acc, el, i) => (i === 0 ? [el] : [...acc, i === bits.length - 1 ? ' and ' : ', ', el]), [])
    })()

    const known = STAGES.flatMap(st => st.match)
    const columns = STAGES.map(st => ({ ...st, orders: liveOrders.filter(o => st.match.includes(o.status)) }))
    const otherOrders = liveOrders.filter(o => !known.includes(o.status))
    if (otherOrders.length) columns.push({ key: 'other', title: 'Other', hint: '', paper: '#FFFFFF', edge: '#E4DACD', ink: '#7A6A5A', orders: otherOrders })
    // "Running late" only takes space when something is actually late.
    const shown = columns.filter(c => c.key !== 'late' || c.orders.length > 0)

    const tickets = (
        <section className={`${CARD} p-6 warm-rise`} style={{ animationDelay: '160ms' }}>
            <Title hint={liveOrders.length ? `${liveOrders.length} on the pass` : ''} right={
                <button onClick={() => navigate('/admin/orders')} className="flex items-center text-[13px] font-[800] hover:opacity-80" style={{ color: '#D96C00' }}>See all orders <ChevronRight size={15} /></button>
            }>The pass</Title>
            {liveOrders.length === 0 ? (
                <div className="py-12 text-center">
                    <p className="font-manrope text-[16px] font-[800]" style={{ color: INK }}>Nothing on the pass</p>
                    <p className="text-[13px] font-[500]" style={{ color: MUTED }}>New orders will land here as paper tickets.</p>
                </div>
            ) : (
                <div className={`grid gap-4 grid-cols-1 sm:grid-cols-2 ${shown.length > 3 ? 'xl:grid-cols-4' : 'xl:grid-cols-3'}`}>
                    {shown.map(col => (
                        <div key={col.key} className="rounded-[24px] p-3 border border-[#E5E0D8]" style={{ borderTop: `4px solid ${col.ink}` }}>
                            <div className="flex items-baseline justify-between px-1.5 pt-1 pb-3">
                                <div>
                                    <p className="text-[14px] font-[800]" style={{ color: col.ink }}>{col.title}</p>
                                    {col.hint && <p className="text-[11px] font-[600]" style={{ color: col.ink, opacity: 0.8 }}>{col.hint}</p>}
                                </div>
                                <span className="font-manrope text-[22px] leading-[26px] font-[800]" style={{ color: col.ink }}>{col.orders.length}</span>
                            </div>
                            <div className="space-y-3 overflow-y-auto pb-2 [&::-webkit-scrollbar]:hidden" style={{ maxHeight: rushMode ? '520px' : '330px' }}>
                                {col.orders.length === 0 ? (
                                    <p className="text-center text-[12px] font-[700] py-6" style={{ color: col.ink, opacity: 0.75 }}>All clear</p>
                                ) : col.orders.map((o, i) => (
                                    <div key={o.orderId || o._id || i} className="warm-ticket bg-white px-3.5 pt-3 pb-5 border-t-[3px] border-x border-x-[#E5E0D8] hover:-translate-y-0.5 hover:-rotate-[0.6deg] transition-transform" style={{ borderTopColor: col.edge }}>
                                        <div className="flex items-center justify-between gap-2">
                                            <p className="text-[13px] font-[800] truncate uppercase" style={{ color: INK }}>{o.orderId}</p>
                                            <span className="text-[11px] font-[700] tabular-nums shrink-0" style={{ color: MUTED }}>{o.time}</span>
                                        </div>
                                        <div className="mt-1 flex items-center justify-between gap-2 text-[12px] font-[600]" style={{ color: MUTED }}>
                                            <span className="truncate"><span style={{ color: INK }} className="font-[800]">{o.table}</span> · {o.items} items</span>
                                            <span className="tabular-nums font-[800]" style={{ color: INK }}>₹{o.price}</span>
                                        </div>
                                        {o.alertType && <p className="mt-1.5 flex items-center gap-1 text-[11px] font-[800]" style={{ color: col.ink }}><Flame size={12} />{o.alertType}</p>}
                                    </div>
                                ))}
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </section>
    )

    const earnings = (
        <section className={`${CARD} p-6 warm-rise text-[#3B2A1A]`}>
            <div className="relative flex flex-wrap items-start justify-between gap-3">
                <div>
                    <p className="text-[13px] font-[800] opacity-75">Earned {earningsPeriod === 'daily' ? 'today' : earningsPeriod === 'weekly' ? 'this week' : 'this month'}</p>
                    <p className="font-manrope text-[30px] leading-[36px] font-[800] tracking-[-0.02em] tabular-nums">
                        {earningsSummary ? formatRupee(earningsSummary.total) : (stats.todayEarnings || '₹0.00')}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2 text-[12px] font-[800]">
                        {earningsSummary?.peakLabel && earningsSummary.peakValue > 0 && <span className="px-3 py-1 rounded-full border border-[#E5E0D8]">Best at {earningsSummary.peakLabel} · {formatRupee(earningsSummary.peakValue)}</span>}
                        {earningsSummary?.average > 0 && <span className="px-3 py-1 rounded-full border border-[#E5E0D8]">{formatRupee(earningsSummary.average)} {earningsPeriod === 'daily' ? 'per active hour' : 'per active day'}</span>}
                    </div>
                </div>
                <div className="flex flex-col items-end gap-2">
                    <Segmented options={EARNINGS_OPTIONS} value={earningsPeriod} onChange={handleEarningsChange} color="#D96C00" />
                    <button onClick={() => setShowReportModal(true)} className="flex items-center text-[13px] font-[800] hover:underline">Full report <ChevronRight size={15} /></button>
                </div>
            </div>
            <div className="relative mt-3 -mx-1">
                <WaveChart data={telemetry?.earningsData || []} color="#F26A00" peakIndex={earningsSummary?.peakIndex} currentIndex={earningsSummary?.currentIndex} />
            </div>
        </section>
    )

    const floor = (
        <section className={`${CARD} p-6 warm-rise flex flex-col`} style={{ animationDelay: '80ms' }}>
            <Title hint={totalTables ? `${freeTables} of ${totalTables} free` : ''}>The floor</Title>
            {totalTables === 0 ? (
                <p className="text-[13px] font-[500]" style={{ color: MUTED }}>No tables set up yet.</p>
            ) : (
                <>
                    <div className="flex items-baseline gap-2 mb-4">
                        <span className="font-manrope text-[28px] leading-[32px] font-[800]" style={{ color: '#D96C00' }}>{activeTables}</span>
                        <span className="text-[14px] font-[700]" style={{ color: MUTED }}>of {totalTables} tables seated</span>
                    </div>
                    <Plates used={activeTables} total={totalTables} color={accent} />
                </>
            )}
            <div className="mt-auto pt-5 grid grid-cols-2 gap-3">
                <div className="rounded-2xl border border-[#E5E0D8] p-3">
                    <p className="font-manrope text-[20px] leading-[26px] font-[800]" style={{ color: INK }}>{stats.todayOrders ?? 0}</p>
                    <p className="text-[12px] font-[700]" style={{ color: MUTED }}>orders today</p>
                </div>
                <div className="rounded-2xl border border-[#E5E0D8] p-3">
                    <p className="font-manrope text-[20px] leading-[26px] font-[800]" style={{ color: '#1F5FBF' }}>{nOrders}</p>
                    <p className="text-[12px] font-[700]" style={{ color: '#3F6FB0' }}>with the kitchen</p>
                </div>
            </div>
        </section>
    )

    const requests = (
        <section className={`${CARD} p-6 warm-rise flex flex-col`} style={{ animationDelay: '220ms', maxHeight: '460px' }}>
            <Title hint={customerRequests.length ? `${customerRequests.length} waiting${overdueReq ? `, ${overdueReq} late` : ''}` : ''}>Guests need you</Title>
            <div className="flex-1 min-h-[160px] overflow-y-auto space-y-2.5 [&::-webkit-scrollbar]:hidden">
                {customerRequests.length === 0 ? (
                    <div className="h-full min-h-[160px] flex flex-col items-center justify-center text-center">
                        <p className="font-manrope text-[16px] font-[800]" style={{ color: INK }}>All guests are happy</p>
                        <p className="text-[13px] font-[500]" style={{ color: MUTED }}>No requests right now.</p>
                    </div>
                ) : customerRequests.map(req => (
                    <RequestCard key={req.id || req._id} req={req} onAssign={(r) => navigate('/admin/tables', { state: { highlightTable: r.tableId || r.table } })} />
                ))}
            </div>
        </section>
    )

    const favourites = (
        <section onClick={() => setShowReportModal(true)} className={`${CARD} p-6 warm-rise cursor-pointer hover:shadow-xl transition-shadow`} style={{ animationDelay: '280ms' }}>
            <Title hint={topItems.length > 0 ? (telemetry?.topItemsScope === 'monthToDate' ? 'this month' : telemetry?.topItemsScope === 'allTime' ? 'of all time' : 'today') : ''}
                right={<ChevronRight size={18} style={{ color: MUTED }} />}>Crowd favourites</Title>
            {topItems.length === 0 ? (
                <p className="py-8 text-center text-[13px] font-[500]" style={{ color: MUTED }}>No sales yet. Your best sellers will show up here.</p>
            ) : (
                <ol className="space-y-3.5">
                    {topItems.map((item, i) => (
                        <li key={item.name} className="flex items-center gap-3">
                            <span className="w-9 h-9 rounded-full flex items-center justify-center font-manrope text-[14px] font-[800] shrink-0"
                                style={i === 0 ? { border: `2px solid ${C.butter}`, color: '#8A5A00' } : { border: '2px solid #E5E0D8', color: MUTED }}>{i + 1}</span>
                            <div className="flex-1 min-w-0">
                                <div className="flex justify-between gap-3 text-[14px]">
                                    <span className="font-[800] truncate" style={{ color: INK }}>{item.name}</span>
                                    <span className="font-[800] tabular-nums" style={{ color: MUTED }}>{item.count} sold</span>
                                </div>
                                <div className="mt-1.5 h-[10px] rounded-full border border-[#E5E0D8] overflow-hidden">
                                    <div className="h-full rounded-full transition-all duration-700" style={{ width: `${Math.max(5, Math.round((item.count / topMax) * 100))}%`, backgroundColor: item.color || accent }} />
                                </div>
                            </div>
                        </li>
                    ))}
                </ol>
            )}
        </section>
    )

    const bookingList = (telemetry?.bookings || []).filter(b => bookingFilter === 'Table Reservation' ? b.type === 'Table' : bookingFilter === 'Event' ? b.type === 'Event' : true)
    const bookings = (
        <section className={`${CARD} p-6 warm-rise`} style={{ animationDelay: '340ms' }}>
            <Title right={
                <div className="flex flex-wrap items-center gap-2">
                    <Segmented options={['All', 'Table Reservation', 'Event']} value={bookingFilter} onChange={setBookingFilter} color="#D96C00" />
                    {!rushMode && <Segmented options={['Today', 'Upcoming']} value={timeFilter} onChange={setTimeFilter} color={C.plum} />}
                </div>
            }>Coming up</Title>
            {bookingList.length === 0
                ? <p className="py-8 text-center text-[13px] font-[500]" style={{ color: MUTED }}>No bookings found</p>
                : <div className="grid gap-3 grid-cols-1 md:grid-cols-2 xl:grid-cols-3">{bookingList.map(b => <BookingCard key={b.id || b._id} b={b} onView={handleViewBooking} />)}</div>}
        </section>
    )

    return (
        <div className="h-full overflow-y-auto font-manrope">
            <div className="relative min-h-full p-1 md:p-2">
                <WarmStyles />
                <div className="relative">
                    <header className="flex flex-wrap items-start justify-between gap-4 mb-7">
                        <div className="max-w-[720px]">
                            <p className="flex items-center gap-2 text-[13px] font-[700]" style={{ color: MUTED }}><Pulse /> {todayLabel}</p>
                            <h1 className="font-manrope text-[22px] leading-[28px] font-[800] tracking-[-0.01em]" style={{ color: INK }}>
                                {greeting}{firstName ? <>, <em className="not-italic" style={{ color: '#D96C00' }}>{firstName}</em></> : ''}
                            </h1>
                            <p className="mt-2 text-[14px] leading-[20px] font-[600]" style={{ color: '#6B5338' }}>{story}</p>
                        </div>
                        <button
                            role="switch" aria-checked={rushMode} aria-label="Toggle rush mode"
                            onClick={() => setRushMode(!rushMode)}
                            className="flex items-center gap-3 h-[48px] pl-4 pr-3 rounded-full transition-all"
                            style={{ border: `1px solid ${rushMode ? C.berry : '#E5E0D8'}` }}
                        >
                            <Zap size={16} style={{ color: rushMode ? C.berry : MUTED }} fill={rushMode ? C.berry : 'none'} />
                            <span className="text-[14px] font-[800]" style={{ color: INK }}>{rushMode ? 'Rush hour' : 'Rush mode'}</span>
                            <span className="relative w-11 h-6 rounded-full transition-colors" style={{ backgroundColor: rushMode ? C.berry : '#3B2A1A' }}>
                                <span className={`absolute top-[3px] left-[3px] w-[18px] h-[18px] rounded-full bg-white transition-transform ${rushMode ? 'translate-x-5' : ''}`} />
                            </span>
                        </button>
                    </header>

                    <div className="mb-4"><NeedsAttention telemetry={telemetry} branchId={selectedBranchId} /></div>

                    {rushMode ? (
                        <div className="space-y-4">
                            {tickets}
                            <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
                                <div className="xl:col-span-7">{requests}</div>
                                <div className="xl:col-span-5">{floor}</div>
                            </div>
                            {bookings}
                        </div>
                    ) : (
                        <div className="space-y-4">
                            <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
                                <div className="xl:col-span-8">{earnings}</div>
                                <div className="xl:col-span-4">{floor}</div>
                            </div>
                            {tickets}
                            <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
                                <div className="xl:col-span-5">{requests}</div>
                                <div className="xl:col-span-7">{favourites}</div>
                            </div>
                            {bookings}
                        </div>
                    )}
                </div>

                <BookingDrawer isOpen={isDrawerOpen} onClose={() => setIsDrawerOpen(false)} booking={selectedBooking} />
                <BusinessReportModal isOpen={showReportModal} onClose={() => setShowReportModal(false)} branchId={selectedBranchId} />
            </div>
        </div>
    )
}

export default Dashboard
