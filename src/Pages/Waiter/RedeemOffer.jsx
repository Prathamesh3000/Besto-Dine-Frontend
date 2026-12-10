import React, { useEffect } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { ChevronLeft, Minus, Plus, CheckCircle2 } from 'lucide-react'
import { useAuth } from '../../Context/AuthContext'
import VoucherCard from '../Admin/Followup/VoucherCard'
import useRedeemFlow, { NOTE_MAX, GUESTS_MAX } from '../Admin/Followup/useRedeemFlow'
import { formatCode, rateLimitMessage, firstName, canRedeemAtCounter } from '../Admin/Followup/redeemUtils'

/** Counter redemption for waiters and captains who were granted `followupRedeem`. */
export default function RedeemOffer() {
    const navigate = useNavigate()
    const { user, hasPermission, hasFeature } = useAuth()
    const allowed = canRedeemAtCounter(user, hasPermission) && (!hasFeature || hasFeature('customerFollowup'))
    const flow = useRedeemFlow()
    const {
        input, setInput, voucher, looking, error, blocked, blockedUntil, now,
        guests, changeGuests, note, setNote, guestErr, confirming, setConfirming, redeeming, done,
        last4, setLast4, last4Err, needLast4,
        inputRef, minGuests, redeemable, lookup, askConfirm, redeem, onKey, lookAnother,
    } = flow
    useEffect(() => { inputRef.current?.focus() }, [inputRef])

    if (!allowed) return <Navigate to="/waiter/home" replace />

    const n = Number(guests)
    const step = (d) => {
        const base = Number.isInteger(n) && n > 0 ? n : minGuests
        changeGuests(String(Math.min(GUESTS_MAX, Math.max(minGuests, base + d))))
    }

    return (
        <div className="min-h-screen bg-[#FBFBFF] pb-10" data-testid="waiter-redeem">
            <div className="max-w-3xl mx-auto">
                <header className="px-4 sm:px-6 pt-6 pb-4 flex items-center gap-3 bg-white/95 backdrop-blur sticky top-0 z-10 shadow-sm">
                    <button onClick={() => navigate(-1)} aria-label="Back"
                        className="w-11 h-11 rounded-xl text-gray-600 hover:text-gray-900 hover:bg-gray-50 flex items-center justify-center transition shrink-0">
                        <ChevronLeft size={24} />
                    </button>
                    <h1 className="text-xl sm:text-2xl font-bold text-[#1A181B] tracking-tight">Redeem offer</h1>
                </header>

                <div className="px-4 sm:px-6 pt-5 space-y-5">
                    {!done && (
                        <section className="space-y-3">
                            <label htmlFor="waiter-redeem-code" className="block text-sm font-semibold text-[#1A181B]">Customer code</label>
                            <input id="waiter-redeem-code" ref={inputRef} value={formatCode(input)} onChange={e => setInput(e.target.value)} onKeyDown={onKey}
                                placeholder="ABCD-2345" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={14}
                                className="w-full border-2 border-gray-200 focus:border-[#FE8301] outline-none rounded-2xl px-4 py-4 font-mono text-2xl tracking-widest text-center bg-white" />
                            <button type="button" onClick={lookup} disabled={looking || blocked || !input.trim()}
                                className="w-full min-h-12 rounded-2xl bg-[#FE8301] text-white text-base font-bold disabled:opacity-50 active:scale-[0.98] transition">
                                {looking ? 'Looking up...' : 'Lookup'}
                            </button>
                            <p className="text-xs text-[#8D848F]">Looking up a code never uses it. It is only used when you press Redeem.</p>
                            {blocked && <p className="text-sm text-amber-700" data-testid="rate-limit">{rateLimitMessage((blockedUntil - now) / 1000)}</p>}
                            {error && <div role="alert" data-testid="redeem-error" className="rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm px-3 py-2">{error}</div>}
                        </section>
                    )}

                    {voucher && !done && (
                        <VoucherCard voucher={voucher}>
                            {redeemable && (
                                <div className="pt-3 space-y-4 border-t border-gray-100">
                                    {needLast4 && (
                                        <div>
                                            <label htmlFor="waiter-redeem-last4" className="block text-sm font-semibold text-[#1A181B]">Customer's mobile: last 4 digits</label>
                                            <input id="waiter-redeem-last4" inputMode="numeric" autoComplete="off" maxLength={4} value={last4} onChange={e => setLast4(e.target.value)}
                                                placeholder="••••" className="w-32 border border-gray-300 rounded-xl px-3 py-3 mt-1 font-mono text-lg tracking-widest" />
                                            <p className="text-xs text-gray-500 mt-1">This offer is only for the customer it was sent to.</p>
                                            {last4Err && <p role="alert" data-testid="last4-error" className="text-xs text-red-600 mt-1">{last4Err}</p>}
                                        </div>
                                    )}
                                    <div>
                                        <p className="block text-sm font-semibold text-[#1A181B] mb-2" id="waiter-guests-label">Guests</p>
                                        <div className="flex items-center gap-3" role="group" aria-labelledby="waiter-guests-label">
                                            <button type="button" aria-label="Fewer guests" onClick={() => step(-1)} disabled={!(n > minGuests)}
                                                className="w-12 h-12 rounded-xl border border-gray-300 flex items-center justify-center disabled:opacity-40"><Minus size={20} /></button>
                                            <input aria-label="Number of guests" inputMode="numeric" value={guests} onChange={e => changeGuests(e.target.value.replace(/[^0-9]/g, ''))}
                                                className="w-20 h-12 text-center text-xl font-bold border border-gray-300 rounded-xl" />
                                            <button type="button" aria-label="More guests" onClick={() => step(1)}
                                                className="w-12 h-12 rounded-xl border border-gray-300 flex items-center justify-center"><Plus size={20} /></button>
                                        </div>
                                        {guestErr && <p role="alert" data-testid="guests-error" className="text-xs text-red-600 mt-1">{guestErr}</p>}
                                    </div>
                                    <div>
                                        <label htmlFor="waiter-redeem-note" className="block text-sm font-semibold text-[#1A181B]">Table or bill note (optional)</label>
                                        <input id="waiter-redeem-note" value={note} maxLength={NOTE_MAX} onChange={e => setNote(e.target.value)}
                                            className="w-full border border-gray-300 rounded-xl px-3 py-3 mt-1" />
                                    </div>
                                    {!confirming ? (
                                        <button type="button" onClick={askConfirm} className="w-full min-h-12 rounded-2xl bg-green-600 text-white text-base font-bold active:scale-[0.98] transition">Redeem</button>
                                    ) : (
                                        <div data-testid="confirm-box" className="rounded-xl border border-amber-200 bg-amber-50 p-3 space-y-3">
                                            <p className="text-sm text-amber-900">This code can only be used once.</p>
                                            <div className="flex gap-2">
                                                <button type="button" onClick={redeem} disabled={redeeming} className="flex-1 min-h-12 rounded-xl bg-green-600 text-white font-bold disabled:opacity-50">{redeeming ? 'Redeeming...' : 'Yes, redeem'}</button>
                                                <button type="button" onClick={() => setConfirming(false)} disabled={redeeming} className="flex-1 min-h-12 rounded-xl border border-gray-300 font-semibold">Cancel</button>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}
                        </VoucherCard>
                    )}

                    {done && (
                        <div data-testid="success-panel" className="rounded-2xl border border-green-200 bg-green-50 p-5 space-y-4 text-center">
                            <CheckCircle2 size={44} className="mx-auto text-green-600" />
                            <p className="text-green-800 text-lg font-bold">
                                Redeemed{firstName(done.customer?.firstName) ? ` for ${firstName(done.customer.firstName)}` : ''}
                            </p>
                            <p className="text-green-800 text-sm">{done.offer?.title ? `${done.offer.title}. ` : ''}{done.guests} {done.guests === 1 ? 'guest' : 'guests'}.</p>
                            <button type="button" onClick={lookAnother} className="w-full min-h-12 rounded-2xl bg-[#FE8301] text-white text-base font-bold">Next code</button>
                        </div>
                    )}
                </div>
            </div>
        </div>
    )
}
