/**
 * Captain settle screen. The customer pays the HOTEL's UPI ID, so the captain never "pays" anything:
 * for a UPI claim they check their own UPI app and confirm the money arrived. No Razorpay here.
 */
import { describe, test, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'

vi.mock('react-hot-toast', () => ({ default: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }))
vi.mock('@/utils/api', () => ({ default: { get: vi.fn(), patch: vi.fn() } }))

import api from '@/utils/api'
import toast from 'react-hot-toast'
import PaymentOption from '@/Pages/Waiter/PaymentOption'

let landed = null
function Probe() { landed = useLocation().state; return <div>confirmed</div> }
const QR = { success: true, amount: 66.5, payee: { name: 'Hotel Tip Top', upiIdMasked: 'ti***@okaxis' }, qrDataUrl: 'data:image/png;base64,AAAA' }
const STATE = { orderId: 'ORD-1', orderDisplayId: 'ORD-1', amount: 66.5, tableName: 'AC-06' }

function renderIt(state) {
  render(
    <MemoryRouter initialEntries={[{ pathname: '/waiter/payment', state }]}>
      <Routes>
        <Route path="/waiter/payment" element={<PaymentOption />} />
        <Route path="/waiter/qr-payment" element={<Probe />} />
      </Routes>
    </MemoryRouter>,
  )
  return userEvent.setup()
}

beforeEach(() => {
  vi.clearAllMocks()
  landed = null
  api.get.mockResolvedValue({ data: QR })
  api.patch.mockResolvedValue({ data: { success: true } })
})

describe('captain settle screen', () => {
  test('a UPI claim: says the customer paid, shows who was paid, never offers Razorpay or "Pay Now"', async () => {
    renderIt({ ...STATE, upiClaim: true })
    expect(await screen.findByTestId('upi-claim-note')).toHaveTextContent('check that ₹66.50 arrived')
    expect(screen.getByText('Customer says paid by UPI')).toBeInTheDocument()
    expect(await screen.findByText('Hotel Tip Top')).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/razorpay|pay now/i)
    expect(api.get).toHaveBeenCalledWith('/orders/ORD-1/upi-qr', expect.anything())
  })

  test('"Money received" records a manual UPI payment, nothing else', async () => {
    const user = renderIt({ ...STATE, upiClaim: true })
    await user.click(await screen.findByRole('button', { name: /Money received/ }))
    await waitFor(() => expect(api.patch).toHaveBeenCalledTimes(1))
    expect(api.patch.mock.calls[0][0]).toBe('/orders/ORD-1/status')
    expect(api.patch.mock.calls[0][1]).toEqual({ paymentStatus: 'Paid', paymentMethod: 'upi', manualConfirm: true, amountPaid: 66.5 })
    await screen.findByText('confirmed')
    expect(landed).toMatchObject({ paymentSuccess: true, method: 'upi' })
  })

  test('cash is the default when there is no UPI claim and it records cash', async () => {
    const user = renderIt(STATE)
    expect(screen.queryByTestId('upi-claim-note')).not.toBeInTheDocument()
    await user.click(await screen.findByRole('button', { name: /Cash received/ }))
    await waitFor(() => expect(api.patch.mock.calls[0][1]).toMatchObject({ paymentMethod: 'Cash' }))
    expect(api.get).not.toHaveBeenCalled()
  })

  test('no UPI ID set: the reason is shown and cash still works', async () => {
    api.get.mockRejectedValue({ response: { data: { message: 'No UPI ID is set up for this restaurant.' } } })
    const user = renderIt({ ...STATE, upiClaim: true })
    expect(await screen.findByRole('alert')).toHaveTextContent('No UPI ID')
    await user.click(screen.getByRole('button', { name: /^Cash/ }))
    expect(screen.getByRole('button', { name: /Cash received/ })).toBeEnabled()
  })

  test('a server refusal is shown and nothing navigates', async () => {
    api.patch.mockRejectedValue({ response: { data: { message: 'Only the captain settles bills' } } })
    const user = renderIt({ ...STATE, upiClaim: true })
    await user.click(await screen.findByRole('button', { name: /Money received/ }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Only the captain settles bills'))
    expect(screen.queryByText('confirmed')).not.toBeInTheDocument()
  })
})
