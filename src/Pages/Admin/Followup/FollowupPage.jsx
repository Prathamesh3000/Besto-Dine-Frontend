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
import TabDropdown from '../components/TabDropdown'

const TABS = [
    { id: 'customers', label: 'Customers', Component: CustomersTab },
    { id: 'due', label: 'Due soon', Component: DueSoonTab },
    { id: 'offers', label: 'Offers', Component: OffersTab },
    { id: 'log', label: 'Send log', Component: LogTab },
    { id: 'automations', label: 'Automations', Component: AutomationsTab },
    { id: 'redeem', label: 'Redeem', Component: RedeemTab },
    { id: 'settings', label: 'Settings', Component: SettingsTab },
]

const PRIMARY_IDS = ['customers', 'due', 'offers']
const CAMPAIGN_IDS = ['log', 'automations']
const MORE_IDS = ['settings', 'redeem']

export default function FollowupPage({ embedded = false, initialTab }) {
    const { hasPermission, hasFeature } = useAuth()
    const [tab, setTab] = useState(TABS.some(t => t.id === initialTab) ? initialTab : 'customers')
    const testMode = isMock(useFollowupMode())

    if (!hasFeature('customerFollowup')) return <FeatureLockedScreen feature="customerFollowup" />
    if (!hasPermission('followup')) {
        return (
            <div className="p-8 text-center text-[#8F6F50]" data-testid="followup-no-permission">
                You do not have permission to view Customer Follow-up. Ask an admin to grant it.
            </div>
        )
    }

    const Active = (TABS.find(t => t.id === tab) || TABS[0]).Component
    return (
        <div className={embedded ? 'font-manrope' : 'w-full py-1 font-manrope'}>
            {!embedded && <h1 className="text-[20px] font-bold text-[#3B2A1A]">Customer Follow-up</h1>}
            <p className="text-[13px] font-[600] text-[#8F6F50] mb-4">Customers who agreed to hear from you. Offers are only for customers who opted in.</p>
            {testMode && (
                <div className="mb-4 rounded-lg bg-white border border-[#E5A100] px-3 py-2 text-[13px] font-semibold text-[#8F6F50]" role="status" data-testid="test-mode-banner">
                    Test mode: no real messages are sent
                </div>
            )}
            <div className="flex flex-wrap gap-1 mb-5" role="tablist">
                {TABS.filter(t => PRIMARY_IDS.includes(t.id)).map(t => (
                    <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
                        className={`px-4 py-1.5 rounded-full text-[13px] font-[700] border transition-colors ${tab === t.id ? 'border-[#D96C00] text-[#D96C00]' : 'border-transparent text-[#8F6F50] hover:text-[#3B2A1A]'}`}>
                        {t.label}
                    </button>
                ))}
                <TabDropdown label="Campaigns" items={TABS.filter(t => CAMPAIGN_IDS.includes(t.id))} activeId={tab} onSelect={setTab} />
                <TabDropdown label="More" items={TABS.filter(t => MORE_IDS.includes(t.id))} activeId={tab} onSelect={setTab} />
            </div>
            <Active onNavigate={setTab} />
        </div>
    )
}
