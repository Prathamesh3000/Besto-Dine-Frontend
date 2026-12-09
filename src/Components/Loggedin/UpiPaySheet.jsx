import React, { useEffect, useState } from 'react'
import api from '../../utils/api'

/**
 * Pay the restaurant directly by UPI. The app cannot know whether money arrived, so "I have paid" only asks
 * the staff to check: the order is marked paid when they confirm it.
 */
export default function UpiPaySheet({ orderId, onPaid, onClose }) {
    const [data, setData] = useState(null)
    const [error, setError] = useState('')
    const [busy, setBusy] = useState(false)

    useEffect(() => {
        let alive = true
        api.get(`/orders/${orderId}/upi-checkout`, { _silent: true })
            .then((r) => { if (alive) setData(r.data) })
            .catch((e) => { if (alive) setError(e?.response?.data?.message || 'Could not prepare the UPI payment. Please pay at the counter.') })
        return () => { alive = false }
    }, [orderId])

    const claim = async () => {
        setBusy(true); setError('')
        try {
            await api.post(`/orders/${orderId}/request-counter-payment`, { method: 'upi' })
            onPaid()
        } catch (e) {
            setError(e?.response?.data?.message || 'Could not tell the staff. Please show them your payment.')
            setBusy(false)
        }
    }

    return (
        <div className="fixed inset-0 z-[110] bg-black/55 flex items-end md:items-center justify-center md:p-4" role="dialog" aria-label="Pay by UPI">
            <div className="bg-white rounded-t-[28px] md:rounded-[28px] w-full max-w-[420px] max-h-[92vh] overflow-y-auto px-6 pt-6 pb-6 text-center">
                <h2 className="text-[19px] font-nunito font-bold text-[#1A181B]">Pay by UPI</h2>
                {!data && !error && <div className="mx-auto my-10 w-8 h-8 border-2 border-[#FE8301] border-t-transparent rounded-full animate-spin" data-testid="upi-loading" />}
                {data && (
                    <>
                        <p className="mt-1 text-[13px] text-[#645E66]">to <span className="font-semibold text-[#1A181B]">{data.payee.name}</span> ({data.payee.upiIdMasked})</p>
                        <p className="mt-2 text-[30px] font-nunito font-bold text-[#1A181B]">₹{Number(data.amount).toFixed(2)}</p>
                        <a href={data.upiUri} className="mt-3 flex items-center justify-center w-full h-[48px] rounded-2xl bg-[#FE8301] text-white font-nunito font-semibold text-[15px]">
                            Open UPI app
                        </a>
                        <p className="mt-4 text-[12px] text-[#8D848F]">or scan from another phone</p>
                        <img src={data.qrDataUrl} alt={`UPI QR for ₹${data.amount}`} className="mx-auto mt-2 w-[190px] h-[190px]" />
                        <p className="mt-3 text-[12px] text-[#645E66]">After paying, tap the button below. Your order is confirmed once the staff see the money.</p>
                        <button type="button" onClick={claim} disabled={busy} className="mt-3 w-full h-[48px] rounded-2xl bg-[#1A181B] text-white font-nunito font-semibold text-[14px] disabled:opacity-50">
                            {busy ? 'Telling the staff…' : 'I have paid'}
                        </button>
                    </>
                )}
                {error && <p className="mt-4 text-[13px] text-red-600" role="alert">{error}</p>}
                <button type="button" onClick={onClose} className="mt-3 w-full h-[42px] rounded-2xl border border-gray-200 text-[#645E66] font-nunito font-semibold text-[13px]">
                    Change payment method
                </button>
            </div>
        </div>
    )
}
