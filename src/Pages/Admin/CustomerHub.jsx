import React, { lazy, Suspense } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '../../Context/AuthContext'
import RequireFeature from '../../Components/RequireFeature'

const CRMDashboard = lazy(() => import('./CRMDashboard'))
const FollowupPage = lazy(() => import('./Followup/FollowupPage'))

// One admin tab for both modules: "Customers" (CRM) and "Follow-up".
// Each view keeps its own plan/permission gate; a view the user cannot
// reach is hidden, and ?view= picks the starting view.
const VIEWS = [
    { id: 'crm', label: 'Customers', feature: 'crm', permission: 'crm' },
    { id: 'followup', label: 'Follow-up', feature: 'customerFollowup', permission: 'followup' },
]

export default function CustomerHub() {
    const { hasPermission } = useAuth()
    const [params, setParams] = useSearchParams()
    const visible = VIEWS.filter(v => hasPermission(v.permission))
    const wanted = params.get('view')
    const active = visible.find(v => v.id === wanted) || visible[0] || VIEWS[0]
    const pick = (id) => setParams(id === 'crm' ? {} : { view: id }, { replace: true })

    return (
        <div className="h-full flex flex-col font-manrope">
            {visible.length > 1 && (
                <div className="flex items-center justify-between mb-4">
                    <h1 className="text-[20px] leading-[26px] font-[700] text-[#3B2A1A]">Customers</h1>
                    <div className="inline-flex items-center gap-1 p-1 rounded-full border border-[#E5E0D8] bg-white" role="tablist" aria-label="CRM sections">
                        {visible.map(v => (
                            <button key={v.id} type="button" role="tab" aria-selected={active.id === v.id}
                                onClick={() => pick(v.id)}
                                className={`px-4 py-1.5 rounded-full border text-[13px] font-[700] transition-colors ${active.id === v.id
                                    ? 'bg-white text-[#D96C00] border-[#D96C00]'
                                    : 'bg-white text-[#8F6F50] border-transparent hover:text-[#3B2A1A]'}`}>
                                {v.label}
                            </button>
                        ))}
                    </div>
                </div>
            )}
            <Suspense fallback={null}>
                {active.id === 'crm'
                    ? <RequireFeature feature="crm"><CRMDashboard /></RequireFeature>
                    : <FollowupPage embedded initialTab={params.get('tab') || undefined} />}
            </Suspense>
        </div>
    )
}
