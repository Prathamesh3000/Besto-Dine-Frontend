import React from 'react'
import { stateInfo, validityLabel, termsLabels, daysLabel, whenLabel, firstName } from './redeemUtils'

export default function VoucherCard({ voucher, children }) {
    const v = voucher
    const info = stateInfo(v.state)
    const terms = termsLabels(v.offer?.terms)
    const validity = validityLabel(v.offer?.validFrom, v.offer?.validTo)
    const name = firstName(v.customer?.firstName)
    const days = daysLabel(v.offer?.terms?.daysOfWeek)
    return (
        <div data-testid="voucher-card" className="border border-gray-200 rounded-lg bg-white p-4 space-y-2">
            <div className="flex items-start justify-between gap-3 flex-wrap">
                <div>
                    <h3 className="text-base font-semibold text-gray-900">{v.offer?.title}</h3>
                    <div className="font-mono text-sm text-gray-500" data-testid="card-code">{v.code}</div>
                </div>
                <span data-testid="state-chip" className={`text-xs font-medium px-2.5 py-1 rounded-full border ${info.tone}`}>{info.label}</span>
            </div>
            {v.offer?.description && <p className="text-sm text-gray-700">{v.offer.description}</p>}
            {name && <p className="text-sm text-gray-900">For {name}</p>}
            {validity && <p className="text-sm text-gray-600">Valid {validity}</p>}
            {terms.length > 0 && <p className="text-sm text-gray-600">Terms: {terms.join(', ')}</p>}
            {v.state === 'wrong_day' && days && <p className="text-sm text-amber-700">Valid on {days}.</p>}
            {v.state === 'redeemed' && (
                <p data-testid="redeemed-info" className="text-sm text-gray-700">
                    Redeemed{whenLabel(v.redeemedAt) ? ` on ${whenLabel(v.redeemedAt)}` : ''}{v.redeemedBy?.name ? ` by ${v.redeemedBy.name}` : ''}.
                </p>
            )}
            {v.redemptionsVoided > 0 && (
                <p data-testid="voided-note" className="text-xs text-gray-500">Redemption voided {v.redemptionsVoided} {v.redemptionsVoided === 1 ? 'time' : 'times'} before</p>
            )}
            {v.state !== 'redeemable' && v.refusal?.message && (
                <div role="alert" data-testid="refusal" className="rounded bg-red-50 border border-red-200 text-red-800 text-sm font-medium px-3 py-2">{v.refusal.message}</div>
            )}
            {children}
        </div>
    )
}
