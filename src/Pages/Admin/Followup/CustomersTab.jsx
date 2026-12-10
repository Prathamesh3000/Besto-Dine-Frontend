import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Download, Lock, Search, UserPlus } from 'lucide-react'
import toast from 'react-hot-toast'
import { followupAPI } from '../../../utils/api'
import AddCustomerModal from './AddCustomerModal'
import CustomerDrawer from './CustomerDrawer'
import SendDrawer from './SendDrawer'
import {
    FILTERS, SORTS, PAGE_LIMIT, buildListParams, downloadBlob, exportFilename, consentBadge, formatDate, formatINR, formatMonthDay,
} from './followupUtils'

const TONES = {
    green: 'bg-white text-[#12B76A] border border-[#12B76A]',
    red: 'bg-white text-[#F04438] border border-[#F04438]',
    gray: 'bg-white text-[#8F6F50] border border-[#D0D5DD]',
}

// onNavigate(tabId) is optional: the page passes setTab so 'Go to Send log' can switch tabs.
export default function CustomersTab({ onNavigate }) {
    const [searchInput, setSearchInput] = useState('')
    const [search, setSearch] = useState('')
    const [filter, setFilter] = useState('all')
    const [lapsedDays, setLapsedDays] = useState(30)
    const [sort, setSort] = useState('lastVisit')
    const [order, setOrder] = useState('desc')
    const [page, setPage] = useState(1)
    const [unmask, setUnmask] = useState(false)
    const [exportFull, setExportFull] = useState(false)
    const [exporting, setExporting] = useState(false)

    const [data, setData] = useState({ customers: [], total: 0, canViewFullPhone: false })
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')
    const [reloadTick, setReloadTick] = useState(0)

    const [selected, setSelected] = useState(() => new Set())
    const [allMatching, setAllMatching] = useState(false)
    const [showAdd, setShowAdd] = useState(false)
    const [openKey, setOpenKey] = useState(null)
    const [showSend, setShowSend] = useState(false)
    const reqId = useRef(0)

    // Debounce the search box.
    useEffect(() => {
        const t = setTimeout(() => {
            setSearch(prev => {
                if (prev === searchInput) return prev
                setPage(1); setSelected(new Set()); setAllMatching(false)
                return searchInput
            })
        }, 300)
        return () => clearTimeout(t)
    }, [searchInput])

    useEffect(() => {
        const id = ++reqId.current
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setLoading(true)
        followupAPI.listCustomers(buildListParams({ search, filter, lapsedDays, page, limit: PAGE_LIMIT, sort, order, unmask }))
            .then(res => {
                if (id !== reqId.current) return
                const d = res.data || {}
                setData({ customers: d.customers || [], total: d.total || 0, canViewFullPhone: !!d.canViewFullPhone })
                setError('')
            })
            .catch(err => {
                if (id !== reqId.current) return
                setError(err.response?.data?.message || 'Could not load customers.')
            })
            .finally(() => { if (id === reqId.current) setLoading(false) })
    }, [search, filter, lapsedDays, page, sort, order, unmask, reloadTick])

    const resetSelection = () => { setSelected(new Set()); setAllMatching(false) }
    const changeFilter = (id) => { setFilter(id); setPage(1); resetSelection() }
    const changeLapsed = (v) => {
        const n = Math.max(1, Math.min(3650, Math.floor(Number(v) || 0)))
        setLapsedDays(n || 1); setPage(1); resetSelection()
    }
    const reload = useCallback(() => setReloadTick(t => t + 1), [])

    const rows = data.customers
    const pageAllSelected = rows.length > 0 && rows.every(r => selected.has(r.key))
    const toggleRow = (key) => {
        setAllMatching(false)
        setSelected(prev => { const n = new Set(prev); if (n.has(key)) n.delete(key); else n.add(key); return n })
    }
    const togglePage = () => {
        setAllMatching(false)
        setSelected(prev => {
            const n = new Set(prev)
            if (pageAllSelected) rows.forEach(r => n.delete(r.key)); else rows.forEach(r => n.add(r.key))
            return n
        })
    }
    const selectedCount = allMatching ? data.total : selected.size
    const selectedRows = rows.filter(r => selected.has(r.key))
    const canReceive = selectedRows.filter(r => r.canSend).length
    const selection = useMemo(() => (allMatching
        ? { allMatching: true, filter: { filter, lapsedDays, search } }
        : { contactKeys: [...selected] }), [allMatching, filter, lapsedDays, search, selected])
    const onSendDone = (r) => {
        setShowSend(false)
        if (r?.sent) { resetSelection(); reload() }
        if (r?.goToLog) onNavigate?.('log')
        if (r?.goToOffers) onNavigate?.('offers')
    }
    const exportCsv = async () => {
        if (exporting) return
        setExporting(true)
        try {
            const p = buildListParams({ search, filter, lapsedDays, page: 1, sort, order, unmask: false })
            delete p.page; delete p.limit
            if (data.canViewFullPhone && exportFull) p.unmask = 1
            const res = await followupAPI.exportCustomers(p)
            downloadBlob(res.data, exportFilename(res.headers?.['content-disposition']))
            toast.success('Export downloaded')
        } catch (err) {
            let code = err.response?.data?.code
            const raw = err.response?.data
            if (!code && raw && typeof raw.text === 'function') {
                try { code = JSON.parse(await raw.text()).code } catch { /* not JSON */ }
            }
            toast.error(code === 'EXPORT_TOO_LARGE' || err.response?.status === 413
                ? 'Too many customers to export at once. Narrow the filters.'
                : 'Could not export customers. Please try again.')
        } finally { setExporting(false) }
    }
    const totalPages = Math.max(1, Math.ceil(data.total / PAGE_LIMIT))

    const chip = (active) => `px-3 py-1.5 rounded-full text-[12px] font-semibold border ${active ? 'bg-white text-[#D96C00] border-[#D96C00]' : 'bg-white text-[#8F6F50] border-[#E5E0D8]'}`

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3 justify-between">
                <div className="relative w-full sm:w-72">
                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8F6F50]" />
                    <input
                        aria-label="Search customers" placeholder="Search name or phone"
                        value={searchInput} onChange={e => setSearchInput(e.target.value)}
                        className="w-full border border-[#E5E0D8] rounded-lg pl-8 pr-3 py-2 text-[13px]"
                    />
                </div>
                <div className="flex items-center gap-2">
                    {data.canViewFullPhone && (
                        <label className="flex items-center gap-1.5 text-[12px] text-[#3B2A1A]">
                            <input type="checkbox" checked={unmask} onChange={e => { setUnmask(e.target.checked); resetSelection() }} />
                            Show full numbers
                        </label>
                    )}
                    {data.canViewFullPhone && (
                        <label className="flex items-center gap-1.5 text-[12px] text-[#3B2A1A]">
                            <input type="checkbox" checked={exportFull} onChange={e => setExportFull(e.target.checked)} />
                            Include full phone numbers
                        </label>
                    )}
                    <button type="button" disabled={exporting} onClick={exportCsv}
                        className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E5E0D8] text-[13px] disabled:opacity-50">
                        <Download size={14} /> {exporting ? 'Exporting...' : 'Export CSV'}
                    </button>
                    <select aria-label="Sort by" value={sort} onChange={e => { setSort(e.target.value); setPage(1) }}
                        className="border border-[#E5E0D8] rounded-lg px-2 py-2 text-[12px]">
                        {SORTS.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
                    </select>
                    <select aria-label="Sort order" value={order} onChange={e => { setOrder(e.target.value); setPage(1) }}
                        className="border border-[#E5E0D8] rounded-lg px-2 py-2 text-[12px]">
                        <option value="desc">High to low</option>
                        <option value="asc">Low to high</option>
                    </select>
                    <button type="button" disabled={selectedCount === 0} onClick={() => setShowSend(true)}
                        className="px-3 py-2 rounded-lg border border-[#D96C00] text-[#3B2A1A] text-[13px] disabled:opacity-40">
                        Send offer
                    </button>
                    <button type="button" onClick={() => setShowAdd(true)}
                        className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#FE8301] text-white text-[13px]">
                        <UserPlus size={14} /> Add customer
                    </button>
                </div>
            </div>

            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filters">
                {FILTERS.map(f => (
                    <button key={f.id} type="button" aria-pressed={filter === f.id} className={chip(filter === f.id)} onClick={() => changeFilter(f.id)}>
                        {f.label}
                    </button>
                ))}
                {filter === 'lapsed' && (
                    <label className="flex items-center gap-1.5 text-[12px] text-[#3B2A1A]">
                        Not seen for
                        <input type="number" min="1" aria-label="Lapsed days" value={lapsedDays}
                            onChange={e => changeLapsed(e.target.value)}
                            className="w-16 border border-[#E5E0D8] rounded-lg px-2 py-1 text-[12px]" />
                        days
                    </label>
                )}
            </div>

            {selectedCount > 0 && (
                <div className="rounded-lg bg-white border border-[#2E90FA] px-3 py-2 text-[13px] text-[#3B2A1A]" data-testid="selection-bar">
                    <span data-testid="selected-count">{selectedCount} selected</span>
                    <span className="text-blue-700" data-testid="can-receive">
                        {allMatching
                            ? ' · The server will skip people who did not opt in.'
                            : ` · ${canReceive} can receive offers`}
                    </span>
                </div>
            )}
            {pageAllSelected && !allMatching && data.total > rows.length && (
                <div className="text-[13px] text-[#3B2A1A]" data-testid="select-all-banner">
                    All {rows.length} customers on this page are selected.{' '}
                    <button type="button" className="underline font-semibold" onClick={() => setAllMatching(true)}>
                        Select all {data.total} matching
                    </button>
                </div>
            )}
            {allMatching && (
                <div className="text-[13px] text-[#3B2A1A]" data-testid="all-matching-banner">
                    All {data.total} matching customers are selected.{' '}
                    <button type="button" className="underline font-semibold" onClick={resetSelection}>Clear selection</button>
                </div>
            )}

            {error && <p className="text-red-600 text-[13px]" role="alert">{error}</p>}

            <div className="overflow-x-auto border border-[#EFE9E0] rounded-[20px] bg-white">
                <table className="w-full text-[13px]">
                    <thead className="bg-white text-left text-[12px] text-[#8F6F50]">
                        <tr>
                            <th className="p-3 w-8">
                                <input type="checkbox" aria-label="Select all on this page" checked={pageAllSelected} onChange={togglePage} />
                            </th>
                            <th className="p-3">Name</th>
                            <th className="p-3">Phone</th>
                            <th className="p-3">Last visit</th>
                            <th className="p-3 text-right">Visits</th>
                            <th className="p-3 text-right">Total spend</th>
                            <th className="p-3">Birthday</th>
                            <th className="p-3">Anniversary</th>
                            <th className="p-3">Consent</th>
                        </tr>
                    </thead>
                    <tbody>
                        {!loading && rows.length === 0 && (
                            <tr><td colSpan={9} className="p-6 text-center text-[#8F6F50]">No customers match.</td></tr>
                        )}
                        {rows.map(c => {
                            const badge = consentBadge(c.consent)
                            return (
                                <tr key={c.key} className="border-t border-[#EFE9E0] hover:bg-[#FAF5F0]">
                                    <td className="p-3">
                                        <input type="checkbox" aria-label={`Select ${c.name}`} checked={allMatching || selected.has(c.key)} onChange={() => toggleRow(c.key)} />
                                    </td>
                                    <td className="p-3">
                                        <button type="button" className="font-semibold text-left underline-offset-2 hover:underline" onClick={() => setOpenKey(c.key)}>
                                            {c.name || 'Guest'}
                                        </button>
                                    </td>
                                    <td className="p-3 whitespace-nowrap">{c.phone}</td>
                                    <td className="p-3 whitespace-nowrap">{formatDate(c.lastVisit)}</td>
                                    <td className="p-3 text-right">{c.visits}</td>
                                    <td className="p-3 text-right">{formatINR(c.totalSpent)}</td>
                                    <td className="p-3">{formatMonthDay(c.birthday)}</td>
                                    <td className="p-3">{formatMonthDay(c.anniversary)}</td>
                                    <td className="p-3">
                                        <span className="inline-flex items-center gap-1.5">
                                            <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${TONES[badge.tone]}`}>{badge.label}</span>
                                            {!c.canSend && (
                                                <span title="Cannot be sent offers: no consent" data-testid={`lock-${c.key}`} aria-label="Cannot be sent offers: no consent">
                                                    <Lock size={13} className="text-[#8F6F50]" />
                                                </span>
                                            )}
                                        </span>
                                    </td>
                                </tr>
                            )
                        })}
                    </tbody>
                </table>
            </div>

            <div className="flex items-center justify-between text-[12px] text-[#8F6F50]">
                <span>{data.total} customers</span>
                <div className="flex items-center gap-2">
                    <button type="button" disabled={page <= 1} onClick={() => { setPage(p => p - 1); resetSelection() }}
                        className="px-3 py-1.5 border border-[#E5E0D8] rounded-lg disabled:opacity-40">Previous</button>
                    <span>Page {page} of {totalPages}</span>
                    <button type="button" disabled={page >= totalPages} onClick={() => { setPage(p => p + 1); resetSelection() }}
                        className="px-3 py-1.5 border border-[#E5E0D8] rounded-lg disabled:opacity-40">Next</button>
                </div>
            </div>

            <SendDrawer open={showSend} onClose={() => setShowSend(false)} selection={selection} count={selectedCount} onDone={onSendDone} />
            {showAdd && <AddCustomerModal onClose={() => setShowAdd(false)} onSaved={() => { setShowAdd(false); reload() }} />}
            {openKey && <CustomerDrawer customerKey={openKey} onClose={() => setOpenKey(null)} onChanged={reload} />}
        </div>
    )
}
