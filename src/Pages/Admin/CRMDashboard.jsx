import React, { useState, useEffect, useRef, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Search, Eye, Download, ChevronLeft, ChevronRight, User, ChevronDown, Loader2 } from 'lucide-react'
import { toast } from 'react-hot-toast'
import CustomerDetailView from './components/CustomerDetailView'
import api from '../../utils/api'
import { SkeletonRows } from '../../Components/Common/Skeleton'
import { adminKeys } from '../../hooks/queries/queryKeys'
import { postExportAudit } from '../../utils/followupConsentApi'

const tagStyles = {
    'VIP': 'bg-white text-[#D96C00] border-[#D96C00]',
    'Regular': 'bg-white text-[#2E90FA] border-[#2E90FA]',
    'New': 'bg-white text-[#12B76A] border-[#12B76A]',
}

const statusStyles = {
    'Active': 'bg-white text-[#12B76A] border-[#12B76A]',
    'Inactive': 'bg-white text-[#8F6F50] border-[#D0D5DD]',
}

const CRMDashboard = () => {
    const [searchTerm, setSearchTerm] = useState('')
    const [selectedCategory, setSelectedCategory] = useState('Select Category')
    const [sortBy, setSortBy] = useState('Sort by')
    const [selectedCustomer, setSelectedCustomer] = useState(null)
    // "Show full numbers" (only offered when the API says canViewFullPhone).
    const [unmask, setUnmask] = useState(false)
    const [showSortDropdown, setShowSortDropdown] = useState(false)
    const [showCategoryDropdown, setShowCategoryDropdown] = useState(false)
    const [showRowsDropdown, setShowRowsDropdown] = useState(false)
    const sortDdRef = useRef(null)
    const categoryDdRef = useRef(null)

    useEffect(() => {
        const handler = (e) => {
            if (sortDdRef.current && !sortDdRef.current.contains(e.target)) setShowSortDropdown(false)
            if (categoryDdRef.current && !categoryDdRef.current.contains(e.target)) setShowCategoryDropdown(false)
        }
        document.addEventListener('mousedown', handler)
        return () => document.removeEventListener('mousedown', handler)
    }, [])

    // Customers + summary stats — single React Query, 1 minute stale.
    // The CRM list rarely needs sub-minute freshness; tab switches paint
    // from cache instantly with a quiet background revalidate.
    const { data: crmData, isLoading: loading } = useQuery({
        queryKey: [...adminKeys.crm, 'customers', unmask ? 'unmasked' : 'masked'],
        queryFn: async () => {
            const res = await api.get('/crm/customers', unmask ? { params: { unmask: true } } : undefined)
            if (!res.data?.success) return { customers: [], stats: null, canViewFullPhone: false }
            return { customers: res.data.customers || [], stats: res.data.stats || null, canViewFullPhone: !!res.data.canViewFullPhone }
        },
        staleTime: 60_000,
        onError: () => toast.error('Failed to load customer data'),
    })
    const canViewFullPhone = !!crmData?.canViewFullPhone
    const allCustomers = useMemo(() => crmData?.customers ?? [], [crmData?.customers])
    const stats = crmData?.stats ?? { totalCustomers: 0, activeCustomers: 0, loggedIn: 0, guestUsers: 0, newCustomers: 0 }

    // Local state for pagination
    const [pagination, setPagination] = useState({
        page: 1,
        rowsPerPage: 10,
        total: 0
    })

    const updatePagination = (updates) => setPagination(prev => ({ ...prev, ...updates }))

    // Derive filtered and sorted customers
    const filteredCustomers = allCustomers.filter(customer => {
        const term = searchTerm.trim().toLowerCase()
        const matchSearch = !term ||
            customer.name.toLowerCase().includes(term) ||
            (customer.phone || '').toLowerCase().replace(/\s+/g, '').includes(term.replace(/\s+/g, ''))

        const matchCategory = selectedCategory === 'Select Category' || customer.tagCategory === selectedCategory

        return matchSearch && matchCategory
    })

    // Simple sorting
    const sortedCustomers = [...filteredCustomers].sort((a, b) => {
        if (sortBy === 'Name') return a.name.localeCompare(b.name)
        if (sortBy === 'Spending') return b.spending - a.spending
        if (sortBy === 'Visits') return b.visitCount - a.visitCount
        if (sortBy === 'Recent') return new Date(b.lastVisit) - new Date(a.lastVisit)
        return 0
    })

    // Paginate
    const startIdx = (pagination.page - 1) * pagination.rowsPerPage
    const customers = sortedCustomers.slice(startIdx, startIdx + pagination.rowsPerPage)

    // Update total count for pagination display
    useEffect(() => {
        updatePagination({ total: sortedCustomers.length, page: 1 })
    }, [searchTerm, selectedCategory, sortBy, allCustomers])

    // Handle search (filtering is already reactive via searchTerm state)
    const handleSearch = () => {}

    // Handle key press for search
    const handleKeyPress = (e) => {
        if (e.key === 'Enter') {
            handleSearch()
        }
    }


    // Pagination helpers
    const totalPages = Math.ceil(pagination.total / pagination.rowsPerPage)
    const startRecord = (pagination.page - 1) * pagination.rowsPerPage + 1
    const endRecord = Math.min(pagination.page * pagination.rowsPerPage, pagination.total)

    const handlePageChange = (page) => {
        if (page >= 1 && page <= totalPages) {
            updatePagination({ page })
        }
    }

    // Format currency
    const formatCurrency = (amount) => {
        return new Intl.NumberFormat('en-IN', {
            style: 'currency',
            currency: 'INR',
            minimumFractionDigits: 2,
        }).format(amount)
    }

    // Get page numbers to display
    const getPageNumbers = () => {
        const pages = []
        if (totalPages <= 7) {
            for (let i = 1; i <= totalPages; i++) pages.push(i)
        } else {
            if (pagination.page <= 3) {
                pages.push(1, 2, 3, '...', totalPages - 1, totalPages)
            } else if (pagination.page >= totalPages - 2) {
                pages.push(1, 2, '...', totalPages - 2, totalPages - 1, totalPages)
            } else {
                pages.push(1, '...', pagination.page - 1, pagination.page, pagination.page + 1, '...', totalPages)
            }
        }
        return pages
    }

    // Handle view customer
    const handleViewCustomer = (customer) => {
        setSelectedCustomer(customer)
    }

    // ── Export — a structured, admin-readable workbook (same shape as the
    //   Payments report):
    //   • Sheet 1 "Summary"   — report meta, the filters that were applied,
    //                           headline KPIs, and breakdowns by category &
    //                           status.
    //   • Sheet 2 "Customers" — one tidy row per customer with visits,
    //                           spending, loyalty, wallet, allergies, etc.,
    //                           plus a TOTAL row.
    // Reflects the CURRENT search / category / sort so the file matches the
    // on-screen list. Money & counts stay numeric so Excel can sum/sort.
    const handleExport = async () => {
        const list = sortedCustomers
        if (!list.length) {
            toast.error('No customers to export for the current filters')
            return
        }

        const sum = (key) => list.reduce((s, c) => s + (Number(c[key]) || 0), 0)
        const totalSpending = sum('spending')
        const totalVisits = sum('visitCount')
        const totalPoints = sum('loyaltyPoints')
        const totalWallet = sum('walletBalance')
        const activeCount = list.filter(c => c.status === 'Active').length

        // Breakdown by category (VIP / Regular / New) & by status.
        const byCategory = {}
        const byStatus = {}
        list.forEach(c => {
            const cat = c.tagCategory || 'Uncategorised'
            byCategory[cat] = byCategory[cat] || { count: 0, spending: 0 }
            byCategory[cat].count += 1
            byCategory[cat].spending += Number(c.spending) || 0

            const st = c.status || 'Unknown'
            byStatus[st] = (byStatus[st] || 0) + 1
        })

        const now = new Date()
        const genStr = now.toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true })

        // ── Sheet 1: Summary ──
        const summaryAoA = [
            ['BestoDine — Customers (CRM) Report'],
            ['Generated on', genStr],
            [],
            ['Filters applied'],
            ['Search', searchTerm || '—'],
            ['Category', selectedCategory === 'Select Category' ? 'All' : selectedCategory],
            ['Sorted by', sortBy === 'Sort by' ? 'Default (none)' : sortBy],
            ['Customers in report', list.length],
            [],
            ['Headline metrics', 'Value'],
            ['Total customers', list.length],
            ['Active customers', activeCount],
            ['Inactive customers', list.length - activeCount],
            ['Total spending (₹)', totalSpending],
            ['Avg spending per customer (₹)', Math.round(totalSpending / list.length)],
            ['Total visits', totalVisits],
            ['Avg visits per customer', Math.round((totalVisits / list.length) * 10) / 10],
            ['Total loyalty points', totalPoints],
            ['Total wallet balance (₹)', totalWallet],
            [],
            ['By category', 'Count', 'Spending (₹)'],
            ...Object.entries(byCategory).map(([k, v]) => [k, v.count, v.spending]),
            [],
            ['By status', 'Count'],
            ...Object.entries(byStatus).map(([k, v]) => [k, v]),
        ]
        // xlsx (~400 KB) is fetched only when someone actually exports.
        let XLSX
        try {
            XLSX = await import('xlsx')
        } catch {
            toast.error('Could not load the Excel exporter. Check your connection and try again.')
            return
        }
        // Audit the export (who exported how many rows, masked or not). The
        // export still goes ahead if the audit call fails, with a warning.
        try {
            await postExportAudit({ source: 'crm', rows: list.length, unmasked: !!(unmask && canViewFullPhone) })
        } catch {
            toast('Export was not recorded in the audit log.', { icon: '⚠️' })
        }
        const wsSummary = XLSX.utils.aoa_to_sheet(summaryAoA)
        wsSummary['!cols'] = [{ wch: 32 }, { wch: 16 }, { wch: 14 }]

        // ── Sheet 2: Customers (one row each + TOTAL) ──
        const custAoA = [[
            'Sr.', 'Name', 'Email', 'Phone', 'Category', 'Status', 'Visits',
            'Total Spending (₹)', 'Avg / Visit (₹)', 'Loyalty Points',
            'Wallet Balance (₹)', 'Last Visit', 'Member Since', 'Allergies',
        ]]
        list.forEach((c, i) => {
            const visits = Number(c.visitCount) || 0
            const spend = Number(c.spending) || 0
            custAoA.push([
                i + 1,
                c.name || '',
                c.email || '',
                c.phone || '',
                c.tagCategory || '',
                c.status || '',
                visits,
                spend,
                visits > 0 ? Math.round(spend / visits) : 0,
                Number(c.loyaltyPoints) || 0,
                Number(c.walletBalance) || 0,
                c.lastVisit || '',
                c.memberSince || '',
                c.allergy || '',
            ])
        })
        custAoA.push([
            '', 'TOTAL', '', '', '', '', totalVisits, totalSpending, '', totalPoints, totalWallet, '', '', '',
        ])
        const wsCust = XLSX.utils.aoa_to_sheet(custAoA)
        wsCust['!cols'] = [
            { wch: 5 }, { wch: 20 }, { wch: 26 }, { wch: 14 }, { wch: 11 }, { wch: 10 },
            { wch: 8 }, { wch: 16 }, { wch: 13 }, { wch: 14 }, { wch: 16 }, { wch: 13 }, { wch: 14 }, { wch: 22 },
        ]

        const wb = XLSX.utils.book_new()
        XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary')
        XLSX.utils.book_append_sheet(wb, wsCust, 'Customers')
        XLSX.writeFile(wb, `Customers_Report_${now.toISOString().split('T')[0]}.xlsx`)
        toast.success(`Exported ${list.length} customer${list.length === 1 ? '' : 's'}`)
    }

    // If customer is selected, show detail view
    if (selectedCustomer) {
        return (
            <CustomerDetailView
                customer={selectedCustomer}
                onBack={() => setSelectedCustomer(null)}
            />
        )
    }

    return (
        <div className="h-full flex flex-col">
            {/* Header Row */}
            <div className="flex items-start justify-between mb-4">
                <div>
                    <h1 className="font-manrope font-[700] text-[20px] leading-[26px] text-[#3B2A1A]">Customer Management</h1>
                    <p className="font-manrope font-[600] text-[13px] leading-[20px] text-[#8F6F50] mt-1">Manage customers, engagement, and loyalty</p>
                </div>
                <div className="flex items-center gap-3">
                {canViewFullPhone && (
                    <button
                        type="button"
                        onClick={() => setUnmask(u => !u)}
                        aria-pressed={unmask}
                        className="flex items-center gap-2 px-4 py-2 border border-[#E5E0D8] bg-white text-[#8F6F50] rounded-full text-[13px] font-manrope font-[700] hover:text-[#3B2A1A] transition-colors"
                    >
                        <Eye size={16} />
                        {unmask ? 'Hide full numbers' : 'Show full numbers'}
                    </button>
                )}
                <button
                    onClick={handleExport}
                    className="flex items-center gap-2 px-5 py-2 bg-white text-[#D96C00] border border-[#D96C00] rounded-full text-[13px] font-manrope font-[700] hover:bg-[#FAF5F0] transition-colors"
                >
                    <Download size={16} />
                    Export
                </button>
                </div>
            </div>

            {/* Stats ledger */}
            <div className="grid grid-cols-2 lg:grid-cols-4 bg-white rounded-[24px] border border-[#E5E0D8] mb-5 overflow-hidden">
                {[
                    ['Total customers', (stats.totalCustomers || 0).toLocaleString(), null],
                    ['Active customers', stats.activeCustomers.toLocaleString(), `${stats.loggedIn} logged in`],
                    ['Guest users', stats.guestUsers.toLocaleString(), null],
                    ['New this week', String(stats.newCustomers).padStart(2, '0'), null],
                ].map(([label, value, note], i) => (
                    <div key={label} className={`px-5 py-4 ${i > 0 ? 'lg:border-l border-[#EFE9E0]' : ''}`}>
                        <p className="text-[11px] font-manrope font-[700] text-[#8F6F50] uppercase tracking-wide">{label}</p>
                        <p className="text-[22px] font-manrope font-[800] text-[#3B2A1A] mt-0.5">
                            {value}
                            {note && <span className="text-[12px] font-[600] text-[#8F6F50] ml-2">{note}</span>}
                        </p>
                    </div>
                ))}
            </div>

            {/* Search & Filters Row */}
            <div className="flex flex-wrap items-center gap-3 mb-5 bg-white p-3 rounded-[24px] border border-[#E5E0D8]">
                <div className="flex-1 relative">
                    <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#8F6F50]" />
                    <input
                        type="text"
                        placeholder="Search by name or mobile.."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        onKeyPress={handleKeyPress}
                        className="w-full pl-11 pr-4 py-2.5 bg-white border border-[#E5E0D8] rounded-full focus:outline-none focus:border-[#D96C00] font-manrope font-medium text-[14px] leading-[20px] text-[#3B2A1A] transition-all placeholder:text-[#8F6F50]"
                    />
                </div>
                <button
                    onClick={handleSearch}
                    className="w-10 h-10 flex items-center justify-center bg-white border border-[#D96C00] text-[#D96C00] rounded-full hover:bg-[#FAF5F0] transition-colors"
                >
                    <Search size={16} />
                </button>

                {/* Sort By */}
                <div className="relative" ref={sortDdRef}>
                    <button
                        onClick={() => {
                            setShowSortDropdown(!showSortDropdown);
                            setShowCategoryDropdown(false);
                            setShowRowsDropdown(false);
                        }}
                        className={`flex items-center gap-2 px-4 py-2.5 bg-white border rounded-full text-[13px] font-[600] text-[#8F6F50] font-manrope transition-all min-w-[130px] ${showSortDropdown ? 'border-[#D96C00]' : 'border-[#E5E0D8]'}`}
                    >
                        {sortBy}
                        <ChevronDown size={16} className={`text-[#8F6F50] transition-transform duration-200 ml-auto ${showSortDropdown ? 'rotate-180' : ''}`} />
                    </button>

                    {/* Dropdown Menu */}
                    {showSortDropdown && (
                        <div className="absolute top-full right-0 mt-2 w-[180px] bg-white rounded-[20px] border border-[#E5E0D8] z-20 animate-in fade-in zoom-in-95 duration-200 overflow-hidden">
                            {['Sort by', 'Name', 'Spending', 'Visits', 'Recent'].map((option, index) => (
                                <div key={option}>
                                    <button
                                        onClick={() => {
                                            setSortBy(option)
                                            setShowSortDropdown(false)
                                        }}
                                        className={`w-full text-left px-5 py-2.5 text-[13px] font-[600] font-manrope transition-colors ${sortBy === option ? 'text-[#D96C00]' : 'text-[#8F6F50] hover:text-[#3B2A1A] hover:shadow-[inset_3px_0_0_#FE8301]'}`}
                                    >
                                        {option}
                                    </button>
                                    {index === 0 && <div className="border-t border-dashed border-[#E5E0D8] mx-4 my-1"></div>}
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Category Filter */}
                <div className="relative" ref={categoryDdRef}>
                    <button
                        onClick={() => {
                            setShowCategoryDropdown(!showCategoryDropdown);
                            setShowSortDropdown(false);
                            setShowRowsDropdown(false);
                        }}
                        className={`flex items-center gap-2 px-4 py-2.5 bg-white border rounded-full text-[13px] font-[600] text-[#8F6F50] font-manrope transition-all min-w-[150px] ${showCategoryDropdown ? 'border-[#D96C00]' : 'border-[#E5E0D8]'}`}
                    >
                        {selectedCategory}
                        <ChevronDown size={16} className={`text-[#8F6F50] transition-transform duration-200 ml-auto ${showCategoryDropdown ? 'rotate-180' : ''}`} />
                    </button>

                    {/* Dropdown Menu */}
                    {showCategoryDropdown && (
                        <div className="absolute top-full right-0 mt-2 w-[180px] bg-white rounded-[20px] border border-[#E5E0D8] z-20 animate-in fade-in zoom-in-95 duration-200 overflow-hidden">
                            {['Select Category', 'VIP', 'Regular', 'New'].map((category, index) => (
                                <div key={category}>
                                    <button
                                        onClick={() => {
                                            setSelectedCategory(category)
                                            setShowCategoryDropdown(false)
                                        }}
                                        className={`w-full text-left px-5 py-2.5 text-[13px] font-[600] font-manrope transition-colors ${selectedCategory === category ? 'text-[#D96C00]' : 'text-[#8F6F50] hover:text-[#3B2A1A] hover:shadow-[inset_3px_0_0_#FE8301]'}`}
                                    >
                                        {category}
                                    </button>
                                    {index < 3 && <div className="border-t border-dashed border-[#E5E0D8] mx-4 my-1"></div>}
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            {/* Customer Table */}
            <div className="flex-1 overflow-hidden">
                {loading ? (
                    <SkeletonRows count={8} className="px-4" />
                ) : customers.length === 0 ? (
                    <div className="text-center py-20 text-[#8F6F50]">
                        <User size={48} className="mx-auto mb-3 opacity-50" />
                        <p className="text-[16px] font-[600]">No customers found</p>
                    </div>
                ) : (
                <div className="bg-white rounded-[24px] border border-[#E5E0D8] overflow-hidden">
                    <table className="w-full text-left border-collapse">
                        <thead className="bg-white text-[11px] uppercase tracking-wide text-[#8F6F50] font-[700] border-b border-dashed border-[#E5E0D8]">
                            <tr>
                                <th className="px-4 py-4">Sr. No.</th>
                                <th className="px-4 py-4">Customer name</th>
                                <th className="px-4 py-4">Contact</th>
                                <th className="px-4 py-4">Activity</th>
                                <th className="px-4 py-4">Spending<span className="text-[10px] normal-case text-[#8F6F50] ml-1">(Lifetime Total)</span></th>
                                <th className="px-4 py-4">Tags/ Category</th>
                                <th className="px-4 py-4">Status</th>
                                <th className="px-4 py-4 text-center">Action</th>
                            </tr>
                        </thead>
                        <tbody className="text-[14px] text-[#3B2A1A]">
                            {customers.map((customer, index) => (
                                <tr key={customer.id + index} className="border-b border-[#EFE9E0] hover:shadow-[inset_3px_0_0_#FE8301] transition-shadow">
                                    <td className="px-4 py-4 font-[600] text-[#8F6F50]">
                                        {String((pagination.page - 1) * pagination.rowsPerPage + index + 1).padStart(2, '0')}
                                    </td>
                                    <td className="px-4 py-4">
                                        <div className="flex items-center gap-3">
                                            {customer.avatar ? (
                                                <img
                                                    src={customer.avatar}
                                                    alt={customer.name}
                                                    className="w-10 h-10 rounded-full object-cover border border-[#E5E0D8]"
                                                />
                                            ) : (
                                                <div className="w-10 h-10 rounded-full bg-white border border-dashed border-[#D96C00] flex items-center justify-center">
                                                    <User size={18} className="text-[#D96C00]" />
                                                </div>
                                            )}
                                            <span className="font-[600] text-[#3B2A1A]">{customer.name}</span>
                                        </div>
                                    </td>
                                    <td className="px-4 py-4">
                                        <div>
                                            <p className="font-[500] text-[#3B2A1A]">{customer.phone}</p>
                                            <p className="text-[12px] text-[#8F6F50]">{customer.email}</p>
                                        </div>
                                    </td>
                                    <td className="px-4 py-4">
                                        <div>
                                            <p className="font-[500] text-[#3B2A1A]">{customer.visitCount} visits</p>
                                            <p className="text-[12px] text-[#8F6F50]">Last: {customer.lastVisit}</p>
                                        </div>
                                    </td>
                                    <td className="px-4 py-4 font-[600] text-[#3B2A1A]">
                                        {formatCurrency(customer.spending)}
                                    </td>
                                    <td className="px-4 py-4">
                                        <span className={`px-3 py-1 rounded-full text-[12px] font-[600] border ${tagStyles[customer.tagCategory]}`}>
                                            {customer.tagCategory}
                                        </span>
                                    </td>
                                    <td className="px-4 py-4">
                                        <span className={`px-3 py-1 rounded-full text-[12px] font-[600] border ${statusStyles[customer.status]}`}>
                                            {customer.status}
                                        </span>
                                    </td>
                                    <td className="px-4 py-4">
                                        <div className="flex items-center justify-center">
                                            <button
                                                onClick={() => handleViewCustomer(customer)}
                                                className="w-9 h-9 flex items-center justify-center rounded-full border border-[#E5E0D8] text-[#8F6F50] hover:border-[#D96C00] hover:text-[#D96C00] transition-colors"
                                                title="View Details"
                                            >
                                                <Eye size={16} />
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                )}
            </div>

            {/* Pagination */}
            <div className="flex items-center justify-center gap-4 mt-6 py-4">
                {/* Page Navigation */}
                <div className="flex items-center gap-1">
                    <button
                        onClick={() => handlePageChange(pagination.page - 1)}
                        disabled={pagination.page === 1}
                        className="w-8 h-8 flex items-center justify-center rounded-full text-[#8F6F50] hover:text-[#3B2A1A] disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                        <ChevronLeft size={18} />
                    </button>

                    {getPageNumbers().map((page, idx) => (
                        <button
                            key={idx}
                            onClick={() => page !== '...' && handlePageChange(page)}
                            disabled={page === '...'}
                            className={`w-8 h-8 flex items-center justify-center rounded-full text-[13px] font-[700] transition-colors ${page === pagination.page
                                ? 'border border-[#D96C00] text-[#D96C00]'
                                : page === '...'
                                    ? 'text-[#8F6F50] cursor-default'
                                    : 'text-[#8F6F50] hover:text-[#3B2A1A]'
                                }`}
                        >
                            {page}
                        </button>
                    ))}

                    <button
                        onClick={() => handlePageChange(pagination.page + 1)}
                        disabled={pagination.page === totalPages}
                        className="w-8 h-8 flex items-center justify-center rounded-full text-[#8F6F50] hover:text-[#3B2A1A] disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                        <ChevronRight size={18} />
                    </button>
                </div>

                {/* Rows per page */}
                <div className="flex items-center gap-2 text-[13px] text-[#8F6F50] relative">
                    <span>Rows per page</span>
                    <button
                        onClick={() => {
                            setShowRowsDropdown(!showRowsDropdown);
                            setShowSortDropdown(false);
                            setShowCategoryDropdown(false);
                        }}
                        className={`flex items-center gap-2 px-3 py-1.5 bg-white border rounded-full text-[13px] text-[#3B2A1A] focus:outline-none transition-all font-[600] ${showRowsDropdown ? 'border-[#D96C00]' : 'border-[#E5E0D8]'}`}
                    >
                        {pagination.rowsPerPage}
                        <ChevronDown size={14} className={`text-[#8F6F50] transition-transform duration-200 ${showRowsDropdown ? 'rotate-180' : ''}`} />
                    </button>

                    {/* Dropdown Menu */}
                    {showRowsDropdown && (
                        <div className="absolute bottom-full left-0 mb-2 w-[100px] bg-white rounded-[20px] border border-[#E5E0D8] z-20 animate-in fade-in zoom-in-95 duration-200 overflow-hidden">
                            {[10, 25, 50].map((rows, index) => (
                                <div key={rows}>
                                    <button
                                        onClick={() => {
                                            updatePagination({ rowsPerPage: rows, page: 1 })
                                            setShowRowsDropdown(false)
                                        }}
                                        className={`w-full text-left px-5 py-2.5 text-[13px] font-[600] font-manrope transition-colors ${pagination.rowsPerPage === rows ? 'text-[#D96C00]' : 'text-[#8F6F50] hover:text-[#3B2A1A] hover:shadow-[inset_3px_0_0_#FE8301]'}`}
                                    >
                                        {rows}
                                    </button>
                                    {index < 2 && <div className="border-t border-dashed border-[#E5E0D8] mx-4 my-1"></div>}
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Record count */}
                <span className="text-[13px] text-[#8F6F50]">
                    {startRecord}-{endRecord} of {pagination.total}
                </span>
            </div>
        </div>
    )
}

export default CRMDashboard

