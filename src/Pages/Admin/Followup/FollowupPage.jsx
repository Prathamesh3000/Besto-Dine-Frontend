import React, { useState } from 'react'
import { useAuth } from '../../../Context/AuthContext'
import { FeatureLockedScreen } from '../../../Components/RequireFeature'
import CustomersTab from './CustomersTab'
import OffersTab from './OffersTab'
import LogTab from './LogTab'
import SettingsTab from './SettingsTab'
import RedeemTab from './RedeemTab'
import { useFollowupMode, isMock } from './followupStatus'
import DueSoonTab from './DueSoonTab'
import AutomationsTab from './AutomationsTab'

const TABS = [
    { id: 'customers', label: 'Customers', Component: CustomersTab },
    { id: 'due', label: 'Due soon', Component: DueSoonTab },
    { id: 'offers', label: 'Offers', Component: OffersTab },
    { id: 'log', label: 'Send log', Component: LogTab },
    { id: 'automations', label: 'Automations', Component: AutomationsTab },
    { id: 'redeem', label: 'Redeem', Component: RedeemTab },
    { id: 'settings', label: 'Settings', Component: SettingsTab },
]

export default function FollowupPage() {
    const { hasPermission, hasFeature } = useAuth()
    const [tab, setTab] = useState('customers')
    const testMode = isMock(useFollowupMode())

    if (!hasFeature('customerFollowup')) return <FeatureLockedScreen feature="customerFollowup" />
    if (!hasPermission('followup')) {
        return (
            <div className="p-8 text-center text-gray-600" data-testid="followup-no-permission">
                You do not have permission to view Customer Follow-up. Ask an admin to grant it.
            </div>
        )
    }

    const Active = (TABS.find(t => t.id === tab) || TABS[0]).Component
    return (
        <div className="max-w-[1400px] mx-auto px-4 md:px-6 py-6 font-manrope">
            <h1 className="text-[22px] font-bold text-[#1A181B]">Customer Follow-up</h1>
            <p className="text-[13px] text-gray-500 mb-5">Customers who agreed to hear from you. Offers are only for customers who opted in.</p>
            {testMode && (
                <div className="mb-4 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-[13px] font-semibold text-amber-900" role="status" data-testid="test-mode-banner">
                    Test mode: no real messages are sent
                </div>
            )}
            <div className="flex gap-2 border-b border-gray-200 mb-5" role="tablist">
                {TABS.map(t => (
                    <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
                        className={`px-4 py-2 text-[13px] font-semibold border-b-2 ${tab === t.id ? 'border-[#1A181B] text-[#1A181B]' : 'border-transparent text-gray-500'}`}>
                        {t.label}
                    </button>
                ))}
            </div>
            <Active onNavigate={setTab} />
        </div>
    )
}
