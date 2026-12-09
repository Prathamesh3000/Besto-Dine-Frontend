import React, { useState, useRef, useEffect } from 'react';
import { ChevronLeft, Smartphone, Zap, IndianRupee, Wallet } from 'lucide-react';
import { useNavigate, useLocation } from 'react-router-dom';
import api from '../../utils/api';
import { orderPayConfig, resetOrderPayKey, createActionGuard } from '../../utils/idempotency';
import toast from 'react-hot-toast';

const PaymentOption = () => {
    const navigate = useNavigate();
    const location = useLocation();
    // upiClaim: the customer says they already paid the hotel's UPI ID (alert opened from a notification).
    const { tableId, tableName, orderId, orderDisplayId, amount: rawAmount, upiClaim } = location.state || {};

    const amount = Number(rawAmount) || 0;

    const [selectedMethod, setSelectedMethod] = useState(upiClaim ? 'upi' : 'cash');
    const [upi, setUpi] = useState(null);       // the hotel's own UPI QR for this order
    const [upiError, setUpiError] = useState('');
    const [isProcessing, setIsProcessing] = useState(false);
    // Synchronous guard: setIsProcessing is async, so two taps in one tick
    // could both start a payment. Released on every failure / dismiss path.
    const payGuardRef = useRef(null);
    if (!payGuardRef.current) payGuardRef.current = createActionGuard();
    const releasePay = () => { payGuardRef.current.leave(); setIsProcessing(false); };

    // Wallet is intentionally NOT offered as a staff-side payment method.
    // POST /wallet/pay only ever debits the CALLER's own wallet (and only
    // for the caller's own order), so from this screen it would either be
    // rejected (ORDER_NOT_YOURS) or — for a guest order — debit the
    // waiter's personal wallet. Customers pay from their wallet in their
    // own app (Loggedin/Payment.jsx).

    // The hotel's own UPI QR (never the platform's Razorpay): the customer pays the hotel directly, so
    // there is nothing to "pay" here. The captain only confirms the money arrived.
    useEffect(() => {
        if (selectedMethod !== 'upi' || !orderId || upi) return undefined;
        let alive = true;
        api.get(`/orders/${orderId}/upi-qr`, { _silent: true })
            .then((r) => { if (alive) setUpi(r.data); })
            .catch((e) => { if (alive) setUpiError(e?.response?.data?.message || 'No UPI ID is set up. Ask an admin to add it in Settings.'); });
        return () => { alive = false; };
    }, [selectedMethod, orderId, upi]);

    const handleUpiReceived = async () => {
        setIsProcessing(true);
        try {
            const payBody = { paymentStatus: 'Paid', paymentMethod: 'upi', manualConfirm: true, amountPaid: amount };
            await api.patch(`/orders/${orderId}/status`, payBody, orderPayConfig(orderId, payBody));
            resetOrderPayKey(orderId);
            toast.success('UPI payment recorded.');
            navigate('/waiter/qr-payment', {
                state: { tableId, tableName, orderId, orderDisplayId, amount, paymentSuccess: true, method: 'upi' },
                replace: true,
            });
        } catch (err) {
            console.error('UPI confirm error:', err);
            toast.error(err?.response?.data?.message || 'Failed to record payment.');
        } finally {
            releasePay();
        }
    };

    const handleCashPayment = async () => {
        setIsProcessing(true);
        try {
            const payBody = {
                paymentStatus: 'Paid',
                paymentMethod: 'Cash',
                amountPaid: amount,
            };
            await api.patch(`/orders/${orderId}/status`, payBody, orderPayConfig(orderId, payBody));
            resetOrderPayKey(orderId);
            toast.success('Cash payment recorded.');
            navigate('/waiter/qr-payment', {
                state: { tableId, tableName, orderId, orderDisplayId, amount, paymentSuccess: true, method: 'cash' },
                replace: true,
            });
        } catch (err) {
            console.error('Cash payment error:', err);
            // AMOUNT_TOO_LOW: marking Paid cannot reduce the bill — the
            // server says to use the Discount option; show its message.
            toast.error(err?.response?.data?.message || 'Failed to record payment.');
        } finally {
            releasePay();
        }
    };

    const handleConfirm = () => {
        if (isProcessing || !payGuardRef.current.enter()) return;
        if (selectedMethod === 'upi') {
            handleUpiReceived();
        } else {
            handleCashPayment();
        }
    };


    // Direct page load / refresh: router state is gone, so there is no order
    // to pay. Show an empty state instead of a ₹0 payment screen.
    if (!orderId) {
        return (
            <div className="min-h-screen bg-white text-[#1A1A1A] flex flex-col items-center justify-center gap-4 px-6 text-center">
                <p className="text-base font-semibold text-gray-700">No order selected for payment.</p>
                <button onClick={() => navigate('/waiter/home')} className="min-h-11 px-5 rounded-full bg-[#FE8301] text-white font-semibold text-sm">
                    Back to tables
                </button>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-white text-[#1A1A1A] flex flex-col">
            <div className="max-w-180 mx-auto w-full flex-1 flex flex-col">
                {/* Header — sticky so the back button stays reachable */}
                <header className="sticky top-0 z-10 bg-white/95 backdrop-blur px-4 sm:px-6 pt-6 pb-4 flex items-center justify-between border-b border-gray-100">
                    <div className="flex items-center gap-3 min-w-0">
                        <button
                            onClick={() => navigate('/waiter/bill', { state: { tableId, tableName } })}
                            aria-label="Back"
                            className="w-11 h-11 rounded-xl text-gray-600 hover:text-gray-900 hover:bg-gray-50 flex items-center justify-center transition shrink-0"
                        >
                            <ChevronLeft size={24} />
                        </button>
                        <h1 className="text-xl sm:text-2xl font-bold tracking-tight truncate">Payment Option</h1>
                    </div>
                    <span className="text-sm font-semibold text-gray-500 shrink-0">Table {tableName || '—'}</span>
                </header>

                {/* Amount Banner */}
                <div className="bg-[#FFF8F1] px-4 sm:px-6 py-5 flex justify-between items-center">
                    <span className="text-base font-medium text-[#1A181B]">{upiClaim ? 'Customer says paid by UPI' : 'To collect'}</span>
                    <span className="text-2xl font-extrabold text-[#101828] tabular-nums">₹{amount.toFixed ? amount.toFixed(2) : amount}</span>
                </div>

                {/* Selection Area */}
                <main className="px-4 sm:px-6 py-6 flex-1">
                    <div className="bg-white border border-[#E8E8E8] rounded-2xl p-4 sm:p-5">
                    <h2 className="text-[18px] font-[600] text-[#101828] mb-[16px]">Select one</h2>

                    <div>
                        {/* The hotel's own UPI ID */}
                        <button
                            onClick={() => setSelectedMethod('upi')}
                            className={`w-full mb-[16px] flex items-center gap-4 p-4 rounded-2xl ${selectedMethod === 'upi'
                                ? 'bg-[#FFF1E3] border-b-[1px] border-[#FF9B0B] border-t-0 border-l-0 border-r-0'
                                : 'bg-white border-[1px] border-[#E6E8F0CC]'
                                }`}
                        >
                            <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${selectedMethod === 'upi' ? 'bg-white shadow-sm' : 'bg-gray-50'}`}>
                                <Smartphone size={24} className="text-[#FF7A00]" />
                            </div>
                            <div className="flex-1 text-left">
                                <p className="font-[600] text-[#101828] text-[16px]">UPI to the hotel</p>
                                <p className="text-[14px] text-[#6A7282] font-400">Customer pays the hotel's UPI ID; you confirm it arrived</p>
                            </div>
                        </button>

                        {selectedMethod === 'upi' && (
                            <div className="mb-[16px] rounded-2xl border border-[#E6E8F0CC] bg-[#FAFAFA] p-4 text-center" data-testid="upi-panel">
                                {upiClaim && (
                                    <p className="mb-3 rounded-xl bg-[#FFF5F5] border border-[#FCC4C4] px-3 py-2 text-[13px] font-[600] text-[#B42318]" data-testid="upi-claim-note">
                                        The customer says they paid. Open your own UPI app or bank SMS and check that ₹{amount.toFixed(2)} arrived. Do not go by their screenshot.
                                    </p>
                                )}
                                {upiError && <p className="text-[13px] text-red-600" role="alert">{upiError}</p>}
                                {!upi && !upiError && <p className="text-[13px] text-[#6A7282]">Loading the hotel's UPI QR…</p>}
                                {upi && (
                                    <>
                                        <p className="text-[13px] text-[#6A7282]">{upiClaim ? 'Paid to' : 'Show this QR to the customer'}: <span className="font-[700] text-[#101828]">{upi.payee?.name}</span> ({upi.payee?.upiIdMasked})</p>
                                        <img src={upi.qrDataUrl} alt={`UPI QR for ₹${upi.amount}`} className="mx-auto mt-2 w-[170px] h-[170px]" />
                                    </>
                                )}
                            </div>
                        )}

                        {/* Cash Option */}
                        <button
                            onClick={() => setSelectedMethod('cash')}
                            className={`w-full mb-[16px] flex items-center gap-4 p-4 rounded-2xl ${selectedMethod === 'cash'
                                ? 'bg-[#FFF1E3] border-b-[1px] border-[#FF9B0B] border-t-0 border-l-0 border-r-0'
                                : 'bg-white border-[1px] border-[#E6E8F0CC]'
                                }`}
                        >
                            <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${selectedMethod === 'cash' ? 'bg-white shadow-sm' : 'bg-gray-50'}`}>
                                <Zap size={24} className="text-[#FF7A00]" />
                            </div>
                            <div className="flex-1 text-left">
                                <p className="font-[600] text-[#101828] text-[16px]">Cash</p>
                                <p className="text-[14px] text-[#6A7282] font-400">Customer pays cash at the counter</p>
                            </div>
                        </button>

                        {/* Wallet Option — disabled for staff (see note at top) */}
                        <div
                            aria-disabled="true"
                            className="w-full flex items-center gap-4 p-4 rounded-2xl bg-gray-50 border-[1px] border-[#E6E8F0CC] opacity-70 cursor-not-allowed"
                        >
                            <div className="w-12 h-12 rounded-xl flex items-center justify-center bg-white">
                                <Wallet size={24} className="text-gray-400" />
                            </div>
                            <div className="flex-1 text-left">
                                <p className="font-[600] text-[#6A7282] text-[16px]">Pay with Wallet</p>
                                <p className="text-[14px] text-[#6A7282] font-400">
                                    Not available here — the customer can pay from their wallet in their own BestoDine app.
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            </main>

                {/* Footer Action — sticky bottom, tablet-sized tap target */}
                <div className="sticky bottom-0 px-4 sm:px-6 pt-4 pb-6 bg-white/95 backdrop-blur border-t border-gray-100">
                    <button
                        onClick={handleConfirm}
                        disabled={isProcessing}
                        className={`w-full min-h-14 rounded-2xl px-4 flex items-center justify-center gap-3 text-base font-bold shadow-lg shadow-orange-200 active:scale-[0.98] transition-all ${
                            isProcessing ? 'bg-gray-300 cursor-not-allowed text-gray-500' : 'bg-[#FF7A00] text-white hover:bg-orange-600'
                        }`}
                    >
                        <IndianRupee size={20} />
                        <span>{isProcessing ? 'Processing…' : selectedMethod === 'upi' ? `Money received · mark paid ₹${amount.toFixed(2)}` : `Cash received · mark paid ₹${amount.toFixed(2)}`}</span>
                    </button>
                </div>
            </div>
        </div>
    );
};

export default PaymentOption;
