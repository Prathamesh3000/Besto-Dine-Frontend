import React, { useState } from 'react'
import { useAuth } from '../../Context/AuthContext'
import { FeatureLockedScreen } from '../../Components/RequireFeature'
import DeveloperApiKeys from './components/DeveloperApiKeys'
import DeveloperWebhooks from './components/DeveloperWebhooks'
import PageHeader from './components/PageHeader'

const TABS = [
    { id: 'keys', label: 'API keys' },
    { id: 'webhooks', label: 'Webhooks' },
]

// Owner-only page for integrations: read-only API keys and signed webhooks
// (module `publicApi`, Gold and above or add-on). Docs: Backend/docs/public-api.md
// and Backend/docs/webhooks.md.
export default function Developers() {
    const { hasFeature, user } = useAuth()
    const [tab, setTab] = useState('keys')
    const [locked, setLocked] = useState(false)

    if (!hasFeature('publicApi') || locked) return <FeatureLockedScreen feature="publicApi" />

    // Owner = admin not pinned to a branch (same rule as AdminLayout.isTenantOwner).
    if (user && !(user.role === 'admin' && !user.branch)) {
        return (
            <div className="p-8 text-center text-[#8F6F50]" data-testid="dev-owner-only">
                Only the restaurant owner can manage API keys and webhooks.
            </div>
        )
    }

    return (
        <div className="w-full py-1 font-manrope">
            <PageHeader
                title="Integrations"
                subtitle="Connect your own tools. API keys give read-only access to your orders, menu, sales, low-stock items and bookings. Webhooks send a signed event to your server when something happens."
            />

            <div className="flex flex-wrap gap-2 mb-5" role="tablist">
                {TABS.map((t) => (
                    <button
                        key={t.id}
                        type="button"
                        role="tab"
                        aria-selected={tab === t.id}
                        onClick={() => setTab(t.id)}
                        className={`px-4 py-1.5 rounded-full border text-[13px] font-[700] ${tab === t.id ? 'border-[#D96C00] text-[#D96C00] bg-white' : 'border-transparent text-[#8F6F50] hover:text-[#3B2A1A]'}`}
                    >
                        {t.label}
                    </button>
                ))}
            </div>

            {tab === 'keys'
                ? <DeveloperApiKeys onLocked={() => setLocked(true)} />
                : <DeveloperWebhooks onLocked={() => setLocked(true)} />}
        </div>
    )
}
