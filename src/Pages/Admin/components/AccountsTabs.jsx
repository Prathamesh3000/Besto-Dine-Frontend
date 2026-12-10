import React from 'react'
import { NavLink } from 'react-router-dom'

const TABS = [
    { to: '/admin/accounts/cash-closing', label: 'Cash closing' },
    { to: '/admin/accounts/supplier-invoices', label: 'Supplier invoices' },
    { to: '/admin/accounts/ledger', label: 'Ledger' },
]

export default function AccountsTabs() {
    return (
        <nav className="flex flex-wrap gap-2 mb-5" aria-label="Accounts sections">
            {TABS.map(t => (
                <NavLink
                    key={t.to}
                    to={t.to}
                    className={({ isActive }) =>
                        `px-4 py-1.5 rounded-full border text-[13px] font-[700] ${isActive ? 'border-[#D96C00] text-[#D96C00] bg-white' : 'border-transparent text-[#8F6F50] hover:text-[#3B2A1A]'}`}
                >
                    {t.label}
                </NavLink>
            ))}
        </nav>
    )
}
