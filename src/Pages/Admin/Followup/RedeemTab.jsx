import React, { useCallback, useEffect, useState } from 'react'
import { followupAPI } from '../../../utils/api'
import { useAuth } from '../../../Context/AuthContext'
import VoucherCard from './VoucherCard'
import VoidRedemptionModal from './VoidRedemptionModal'
import useRedeemFlow, { NOTE_MAX, GUESTS_MAX } from './useRedeemFlow'
import { formatCode, rateLimitMessage, whenLabel, firstName } from './redeemUtils'

export default function RedeemTab() {
    const { user } = useAuth() || {}
    const isOwner = user?.isTenantOwner === true
    const [recent, setRecent] = useState({ items: [], loading: true, error: '' })
    const [voidTarget, setVoidTarget] = useState(null)
    const [voidedMsg, setVoidedMsg] = useState('')

    const loadRecent = useCallback(() => {
        followupAPI.listVouchers({ status: 'redeemed', page: 1, limit: 10 })
            .then(r => setRecent({ items: r.data?.items || [], loading: false, error: '' }))
            .catch(() => setRecent(p => ({ ...p, loading: false, error: 'Could not load recent redemptions.' })))
    }, [])
    useEffect(() => { loadRecent() }, [loadRecent])

    const {
        input, setInput, voucher, looking, error, blocked, blockedUntil, now,
        last4, setLast4, last4Err, needLast4,
        guests, changeGuests, note, setNote, guestErr, confirming, setConfirming, redeeming, done,
        inputRef, minGuests, redeemable, lookup, askConfirm, redeem, onKey, lookAnother, applyVoucher,
    } = useRedeemFlow({ onRedeemed: loadRecent })
    useEffect(() => { inputRef.current?.focus() }, [inputRef])

    const onVoided = (fresh) => {
        const target = voidTarget
        setVoidTarget(null)
        if (fresh && voucher && voucher.id === target?.id) applyVoucher(fresh)
        setVoidedMsg('Redemption voided. The code can be redeemed again.')
        loadRecent()
    }

    return (
        <div className="space-y-6 max-w-3xl" data-testid="redeem-tab">
            <section className="space-y-2">
                <label htmlFor="redeem-code" className="block text-sm font-medium text-[#3B2A1A]">Customer code</label>
                <div className="flex gap-2">
                    <input id="redeem-code" ref={inputRef} autoFocus value={formatCode(input)} onChange={e => setInput(e.target.value)} onKeyDown={onKey}
                        placeholder="ABCD-2345" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={14}
                        className="flex-1 border border-[#E5E0D8] rounded-lg px-3 py-2 font-mono text-lg tracking-wider" />
                    <button type="button" onClick={lookup} disabled={looking || blocked || !input.trim()}
                        className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium disabled:opacity-50">{looking ? 'Looking up...' : 'Lookup'}</button>
                </div>
                <p className="text-xs text-[#8F6F50]">Looking up a code never uses it. It is only used when you press Mark as redeemed.</p>
                {blocked && <p className="text-xs text-amber-700" data-testid="rate-limit">{rateLimitMessage((blockedUntil - now) / 1000)}</p>}
                {voidedMsg && <div role="status" data-testid="void-success" className="rounded bg-green-50 border border-green-200 text-green-800 text-sm px-3 py-2">{voidedMsg}</div>}
                {error && <div role="alert" data-testid="redeem-error" className="rounded bg-red-50 border border-red-200 text-red-800 text-sm px-3 py-2">{error}</div>}
            </section>

            {voucher && !done && (
                <VoucherCard voucher={voucher}>
                    {isOwner && voucher.state === 'redeemed' && (
                        <button type="button" data-testid="void-card-btn" onClick={() => setVoidTarget(voucher)} className="px-3 py-1.5 rounded-lg border border-red-300 text-red-700 text-sm">Void redemption</button>
                    )}
                    {redeemable && (
                        <div className="pt-2 space-y-3 border-t border-[#EFE9E0]">
                            {needLast4 && (
                                <div>
                                    <label htmlFor="redeem-last4" className="block text-sm text-[#3B2A1A]">Customer's mobile: last 4 digits</label>
                                    <input id="redeem-last4" inputMode="numeric" autoComplete="off" maxLength={4} value={last4} onChange={e => setLast4(e.target.value)}
                                        placeholder="••••" className="w-32 border border-[#E5E0D8] rounded-lg px-3 py-2 font-mono tracking-widest" />
                                    <p className="text-xs text-[#8F6F50] mt-1">This offer is only for the customer it was sent to. Ask them to say the last 4 digits of their number.</p>
                                    {last4Err && <p role="alert" data-testid="last4-error" className="text-xs text-red-600 mt-1">{last4Err}</p>}
                                </div>
                            )}
                            <div className="grid sm:grid-cols-2 gap-3">
                                <div>
                                    <label htmlFor="redeem-guests" className="block text-sm text-[#3B2A1A]">Guests</label>
                                    <input id="redeem-guests" type="number" min={minGuests} max={GUESTS_MAX} value={guests}
                                        onChange={e => changeGuests(e.target.value)}
                                        className="w-full border border-[#E5E0D8] rounded-lg px-3 py-2" />
                                    {guestErr && <p role="alert" data-testid="guests-error" className="text-xs text-red-600 mt-1">{guestErr}</p>}
                                </div>
                                <div>
                                    <label htmlFor="redeem-note" className="block text-sm text-[#3B2A1A]">Table or bill note (optional)</label>
                                    <input id="redeem-note" value={note} maxLength={NOTE_MAX} onChange={e => setNote(e.target.value)}
                                        className="w-full border border-[#E5E0D8] rounded-lg px-3 py-2" />
                                    <p className="text-xs text-[#8F6F50] mt-1" data-testid="note-count">{note.length}/{NOTE_MAX}</p>
                                </div>
                            </div>
                            {!confirming ? (
                                <button type="button" onClick={askConfirm} className="px-4 py-2 rounded-lg bg-green-600 text-white text-sm font-medium">Mark as redeemed</button>
                            ) : (
                                <div data-testid="confirm-box" className="rounded-lg border border-amber-200 bg-amber-50 p-3 space-y-2">
                                    <p className="text-sm text-[#8F6F50]">This code can only be used once.</p>
                                    <div className="flex gap-2">
                                        <button type="button" onClick={redeem} disabled={redeeming} className="px-3 py-1.5 rounded-lg bg-green-600 text-white text-sm disabled:opacity-50">{redeeming ? 'Redeeming...' : 'Yes, redeem'}</button>
                                        <button type="button" onClick={() => setConfirming(false)} disabled={redeeming} className="px-3 py-1.5 rounded-lg border border-[#E5E0D8] text-sm">Cancel</button>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </VoucherCard>
            )}

            {done && (
                <div data-testid="success-panel" className="rounded-lg border border-green-200 bg-green-50 p-4 space-y-3">
                    <p className="text-green-800 font-medium">
                        Redeemed{firstName(done.customer?.firstName) ? ` for ${firstName(done.customer.firstName)}` : ''}. {done.guests} {done.guests === 1 ? 'guest' : 'guests'}.
                    </p>
                    <button type="button" onClick={lookAnother} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium">Look up another code</button>
                </div>
            )}

            <section>
                <h3 className="text-sm font-semibold text-gray-800 mb-2">Recent redemptions</h3>
                {recent.loading ? <p className="text-sm text-[#8F6F50]">Loading...</p>
                    : recent.error ? <p className="text-sm text-red-600">{recent.error}</p>
                        : recent.items.length === 0 ? <p className="text-sm text-[#8F6F50]" data-testid="recent-empty">No codes redeemed yet.</p> : (
                            <div className="overflow-x-auto border border-[#E5E0D8] rounded-lg">
                                <table className="w-full text-sm">
                                    <thead className="bg-white text-left text-[#8F6F50]"><tr>
                                        {['Time', 'Code', 'Offer', 'Customer', 'Guests', 'By', 'Note', ...(isOwner ? ['Actions'] : [])].map(h => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}
                                    </tr></thead>
                                    <tbody>{recent.items.map(r => (
                                        <tr key={r.id} className="border-t border-[#EFE9E0]">
                                            <td className="px-3 py-2 whitespace-nowrap">{whenLabel(r.redeemedAt) || '-'}</td>
                                            <td className="px-3 py-2 font-mono">{formatCode(r.code)}{r.redemptionsVoided > 0 && <div className="font-sans text-xs text-[#8F6F50]">Voided {r.redemptionsVoided} {r.redemptionsVoided === 1 ? 'time' : 'times'} before</div>}</td>
                                            <td className="px-3 py-2">{r.offerTitle}</td>
                                            <td className="px-3 py-2">{firstName(r.customerFirstName) || '-'}</td>
                                            <td className="px-3 py-2">{r.guests ?? '-'}</td>
                                            <td className="px-3 py-2">{r.redeemedByName || '-'}</td>
                                            <td className="px-3 py-2">{r.note || '-'}</td>
                                            {isOwner && <td className="px-3 py-2"><button type="button" data-testid={`void-row-${r.id}`} onClick={() => setVoidTarget({ id: r.id, code: formatCode(r.code) })} className="text-red-700 text-xs underline">Void</button></td>}
                                        </tr>))}</tbody>
                                </table>
                            </div>)}
            </section>
            {voidTarget && <VoidRedemptionModal voucher={voidTarget} onClose={() => setVoidTarget(null)} onVoided={onVoided} />}
        </div>
    )
}
