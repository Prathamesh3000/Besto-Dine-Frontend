import React, { useMemo } from 'react'
import { ChevronRight, CheckCircle2 } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { inventoryAPI, refundRequestAPI } from '../../../utils/api'
import { cashClosingAPI } from '../../../utils/accountsApi'
import { useAuth } from '../../../Context/AuthContext'
import { useLiveOrders, useReservations } from '../../../hooks/queries/adminQueries'
import { withAdminTenant } from '../../../hooks/queries/queryKeys'
import { buildAttentionItems, yesterdayYmd } from './needsAttentionItems'
import { CARD } from './deck/WarmKit'

const INK = '#3B2A1A'
const MUTED = '#8F6F50'
const TONE = { red: '#B4234F', amber: '#9A5200' }

// Today's control-room list: one row per thing that needs a person, each a
// single tap into the page that fixes it. Rows for modules the user cannot use
// are never built, and their queries never run.
const NeedsAttention = ({ telemetry, branchId }) => {
    const navigate = useNavigate()
    const { user, hasPermission, hasFeature } = useAuth()
    const isManagerial = user?.role === 'admin' || user?.role === 'manager'
    const yesterday = yesterdayYmd()
    const scope = branchId || 'all'
    const poll = { staleTime: 30_000, refetchInterval: 60_000, retry: false }

    const canOrders = hasPermission('addOrders')
    const canBookings = hasFeature('advanceBookingTable') && hasPermission('reservation')
    const canStock = hasFeature('inventory') && isManagerial
    const canRefunds = hasPermission('viewPayments') && isManagerial

    const live = useLiveOrders({ enabled: canOrders })
    const reservations = useReservations({ enabled: canBookings })
    const stock = useQuery({
        queryKey: withAdminTenant(['admin', 'attention', 'stock', scope]),
        queryFn: () => inventoryAPI.getSummary().then((r) => r.data?.summary ?? null),
        enabled: canStock, ...poll,
    })
    const refunds = useQuery({
        queryKey: withAdminTenant(['admin', 'attention', 'refunds', scope]),
        queryFn: () => refundRequestAPI.list({ status: 'pending', limit: 1 }).then((r) => r.data?.totalItems ?? 0),
        enabled: canRefunds, ...poll,
    })
    const cash = useQuery({
        queryKey: withAdminTenant(['admin', 'attention', 'cash', scope, yesterday]),
        queryFn: () => cashClosingAPI.list({ from: yesterday, to: yesterday }).then((r) => (r.data?.closings || []).some((c) => c.businessDate === yesterday && c.status === 'open')),
        enabled: isManagerial, ...poll,
    })

    const items = useMemo(() => buildAttentionItems({
        user, hasPermission, hasFeature,
        data: {
            liveOrders: telemetry?.liveOrders || [],
            heldOrders: (Array.isArray(live.data) ? live.data : []).filter((o) => o.status === 'awaiting-payment'),
            customerRequests: (telemetry?.customerRequests || []).filter((r) => r.status === 'pending' || r.isOverdue),
            reservations: canBookings ? reservations.data : undefined,
            inventorySummary: stock.data,
            refundsPending: refunds.data,
            openClosingYesterday: cash.data === true,
        },
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }), [user, telemetry, live.data, reservations.data, stock.data, refunds.data, cash.data, canBookings])

    return (
        <section className={`${CARD} p-6`} aria-label="Needs attention">
            <div className="flex items-end justify-between gap-3 mb-4">
                <div>
                    <h2 className="font-manrope text-[16px] leading-[22px] font-[800]" style={{ color: INK }}>Needs attention</h2>
                    <p className="text-[12px] font-[600] mt-0.5" style={{ color: MUTED }}>
                        {items.length ? `${items.length} ${items.length === 1 ? 'thing' : 'things'} to look at` : ''}
                    </p>
                </div>
            </div>
            {items.length === 0 ? (
                <div className="flex items-center gap-2 text-[14px] font-[700]" style={{ color: MUTED }}>
                    <CheckCircle2 size={18} style={{ color: '#2F7D4B' }} /> All clear. Nothing needs you right now.
                </div>
            ) : (
                <ul className="space-y-2">
                    {items.map((it) => (
                        <li key={it.key}>
                            <button
                                onClick={() => navigate(it.to)}
                                className="w-full flex items-center gap-3 text-left rounded-[20px] px-4 py-3 border border-[#E5E0D8] hover:border-[#3B2A1A] transition-colors"
                            >
                                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: TONE[it.tone] }} />
                                <span className="flex-1 min-w-0">
                                    <span className="block text-[14px] font-[800] truncate" style={{ color: INK }}>{it.title}</span>
                                    <span className="block text-[12px] font-[600] truncate" style={{ color: MUTED }}>{it.hint}</span>
                                </span>
                                <ChevronRight size={16} style={{ color: '#D96C00' }} />
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </section>
    )
}

export default NeedsAttention
