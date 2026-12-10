import { useEffect, useRef, useState } from 'react'
import { followupAPI } from '../../../utils/api'
import { formatCode, normalizeCode, errorMessage } from './redeemUtils'

export const NOTE_MAX = 120
export const GUESTS_MAX = 500

/**
 * Shared counter-redemption flow (lookup, guests/note, confirm, redeem, rate-limit lock).
 * Used by the admin Redeem tab and the waiter/captain "Redeem offer" page.
 * `onRedeemed` runs after a successful redeem or an ALREADY_REDEEMED race (to refresh lists).
 */
export default function useRedeemFlow({ onRedeemed } = {}) {
    const [input, setInput] = useState('')
    const [voucher, setVoucher] = useState(null)
    const [looking, setLooking] = useState(false)
    const [error, setError] = useState('')
    const [blockedUntil, setBlockedUntil] = useState(0)
    const [now, setNow] = useState(Date.now())
    const [guests, setGuests] = useState('')
    const [note, setNote] = useState('')
    const [guestErr, setGuestErr] = useState('')
    const [confirming, setConfirming] = useState(false)
    const [last4, setLast4State] = useState('')
    const [last4Err, setLast4Err] = useState('')
    const [redeeming, setRedeeming] = useState(false)
    const [done, setDone] = useState(null)
    const inputRef = useRef(null)
    const onRedeemedRef = useRef(onRedeemed)
    onRedeemedRef.current = onRedeemed

    useEffect(() => {
        if (!blockedUntil) return undefined
        const left = blockedUntil - Date.now()
        if (left <= 0) { setBlockedUntil(0); return undefined }
        const t = setTimeout(() => { setBlockedUntil(0); setNow(Date.now()) }, left)
        return () => clearTimeout(t)
    }, [blockedUntil])
    const blocked = blockedUntil > now

    const resetCard = () => { setVoucher(null); setDone(null); setGuests(''); setNote(''); setGuestErr(''); setConfirming(false); setLast4State(''); setLast4Err('') }
    const defaultGuests = (v) => String(v?.offer?.terms?.minGuests > 1 ? v.offer.terms.minGuests : 1)

    const lookup = async () => {
        const code = formatCode(input)
        if (normalizeCode(input).length < 8 || looking || blocked) { if (normalizeCode(input).length < 8) setError('Enter the full code, for example ABCD-2345.'); return }
        setLooking(true); setError(''); resetCard()
        try {
            const res = await followupAPI.lookupVoucher(code)
            const v = res.data?.voucher
            setVoucher(v || null)
            if (v) setGuests(defaultGuests(v))
        } catch (err) {
            const d = err?.response?.data
            if (d?.code === 'LOOKUP_RATE_LIMITED') {
                const until = Date.now() + (Number(d.retryAfterSeconds) || 60) * 1000
                setNow(Date.now()); setBlockedUntil(until)
            }
            setError(errorMessage(err))
        } finally { setLooking(false) }
    }

    const minGuests = Math.max(1, Number(voucher?.offer?.terms?.minGuests) || 1)
    const validate = () => {
        const n = Number(guests)
        if (guests === '' || !Number.isInteger(n) || n < 1 || n > GUESTS_MAX) return `Enter a whole number of guests between 1 and ${GUESTS_MAX}.`
        if (n < minGuests) return `This offer needs at least ${minGuests} guests.`
        return ''
    }
    // The offer belongs to one customer: the counter asks them for the last 4 digits of their mobile.
    const needLast4 = voucher?.customer?.lastDigitsRequired !== false
    const validateLast4 = () => (needLast4 && !/^\d{4}$/.test(last4) ? 'Ask the customer for the last 4 digits of their mobile number.' : '')
    const setLast4 = (value) => { setLast4State(String(value || '').replace(/\D/g, '').slice(0, 4)); setLast4Err(''); setConfirming(false) }
    const askConfirm = () => { const m = validate(); const m4 = validateLast4(); setGuestErr(m); setLast4Err(m4); setError(''); if (!m && !m4) setConfirming(true) }
    const changeGuests = (value) => { setGuests(value); setGuestErr(''); setConfirming(false) }

    const redeem = async () => {
        setRedeeming(true); setError('')
        try {
            const res = await followupAPI.redeemVoucher(voucher.id, { guests: Number(guests), note: note.trim(), ...(needLast4 ? { phoneLast4: last4 } : {}) })
            setDone({ ...(res.data?.voucher || voucher), guests: Number(guests) })
            setConfirming(false)
            onRedeemedRef.current?.()
        } catch (err) {
            const d = err?.response?.data
            setConfirming(false)
            if (d?.code === 'PHONE_MISMATCH' || d?.code === 'PHONE_CHECK_REQUIRED' || d?.code === 'INVALID_PHONE_CHECK') setLast4Err(errorMessage(err))
            if (d?.code === 'ALREADY_REDEEMED') {
                setVoucher(v => ({ ...v, state: 'redeemed', canRedeem: false, redeemedAt: d.redeemedAt || v.redeemedAt, redeemedBy: d.redeemedBy || v.redeemedBy, refusal: { code: 'ALREADY_REDEEMED', message: d.message || errorMessage(err) } }))
                onRedeemedRef.current?.()
            }
            setError(errorMessage(err))
        } finally { setRedeeming(false) }
    }

    /** Replace the shown voucher with fresh server JSON (e.g. after a void). */
    const applyVoucher = (v) => {
        setDone(null); setConfirming(false); setGuestErr(''); setNote('')
        setVoucher(v || null)
        setGuests(v ? defaultGuests(v) : '')
    }
    const onKey = (e) => { if (e.key === 'Enter') { e.preventDefault(); lookup() } }
    const lookAnother = () => { setInput(''); setError(''); resetCard(); setTimeout(() => inputRef.current?.focus(), 0) }
    const redeemable = !!voucher && voucher.state === 'redeemable' && voucher.canRedeem !== false

    return {
        input, setInput, voucher, looking, error, setError, blocked, blockedUntil, now,
        guests, changeGuests, note, setNote, guestErr, confirming, setConfirming, redeeming, done,
        last4, setLast4, last4Err, needLast4,
        inputRef, minGuests, redeemable, lookup, askConfirm, redeem, onKey, lookAnother, applyVoucher,
    }
}
