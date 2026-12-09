/**
 * Loggedin/Payment — customer checkout (online / wallet / pay-at-counter).
 *
 * Two entry shapes:
 *   dine-in           location.state = { orderId, total }   (order exists)
 *   deferred takeaway location.state = { orderPayload, total } (order is
 *                     created only after the money moves)
 */
import { describe, test, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, fireEvent, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'

const auth = { user: { name: 'Asha', email: 'a@x.in', mobile: '9876543210' }, isLoggedIn: true, isGuest: false }
vi.mock('@/Context/AuthContext', () => ({ useAuth: () => auth }))
// Cart store — the pay-first dine-in flow empties the cart once the order
// exists (the cart page hands the draft over without clearing it).
const cart = vi.hoisted(() => ({ clearCart: vi.fn() }))
vi.mock('@/Context/CartContext', () => ({ useCart: () => cart }))
vi.mock('react-hot-toast', () => {
  const toast = Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() })
  return { default: toast, toast }
})
// Customer-side operations profile (null → DEFAULT_PUBLIC_OPERATIONS).
let opsProfile = null
vi.mock('@/utils/operations', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, getCustomerOperations: () => opsProfile || actual.DEFAULT_PUBLIC_OPERATIONS }
})
vi.mock('@/utils/dineInSession', () => ({ markDineInBillSettled: vi.fn() }))
vi.mock('@/utils/customerOrderIds', () => ({ rememberOrderIds: vi.fn(), getCustomerOrderSession: vi.fn(() => 'sess') }))
const socket = { on: vi.fn(), off: vi.fn() }
vi.mock('@/utils/socket', () => ({ getSocket: () => socket, joinRoom: vi.fn() }))
vi.mock('@/utils/api', () => {
  const api = { get: vi.fn(), post: vi.fn(), patch: vi.fn() }
  return {
    default: api,
    razorpayAPI: { createOrder: vi.fn(), verifyPayment: vi.fn(), orphanRefund: vi.fn() },
    walletAPI: { getWallet: vi.fn(), payWithWallet: vi.fn() },
    settingsAPI: { getSettings: vi.fn() },
  }
})

import toast from 'react-hot-toast'
import api, { razorpayAPI, walletAPI, settingsAPI } from '@/utils/api'
import { markDineInBillSettled } from '@/utils/dineInSession'
import { rememberOrderIds } from '@/utils/customerOrderIds'
import Payment from '@/Pages/Loggedin/Payment'

let landed = null
function Probe({ name }) { landed = { name, state: useLocation().state }; return <div>{name}</div> }

function renderPayment(state) {
  render(
    <MemoryRouter initialEntries={[{ pathname: '/customer/payment', state }]}>
      <Routes>
        <Route path="/customer/payment" element={<Payment />} />
        <Route path="/customer/orders" element={<Probe name="orders-page" />} />
        <Route path="/customer/bill" element={<Probe name="bill-page" />} />
        <Route path="/customer/order-confirmed" element={<Probe name="order-confirmed" />} />
      </Routes>
    </MemoryRouter>,
  )
  return userEvent.setup()
}
const payBtn = () => screen.getByRole('button', { name: /pay ₹|send request|choose a payment|processing/i })
const UPI = { success: true, orderId: 'ORD-20261003-0042', amount: 1249.5, payee: { name: 'Hotel Tip Top', upiIdMasked: 'ti***@okaxis' }, upiUri: 'upi://pay?pa=tiptop@okaxis&am=1249.50', qrDataUrl: 'data:image/png;base64,AAAA' }
let upiAvailable = true
const getWithUpi = (extra) => (url, ...rest) => {
  if (url === '/orders/upi-available') return Promise.resolve({ data: { success: true, available: upiAvailable } })
  if (url.endsWith('/upi-checkout')) return Promise.resolve({ data: UPI })
  return extra ? extra(url, ...rest) : Promise.resolve({ data: {} })
}
const DINE_IN = { orderId: 'ORD-20261003-0042', total: 1249.5 }
const TAKEAWAY_PAYLOAD = { items: [{ menuItem: 'm1', quantity: 2 }], total: 630.25, type: 'takeaway', pickupTime: '18:30', clientIdempotencyKey: 'web-fixed-key' }
const TAKEAWAY = { orderPayload: TAKEAWAY_PAYLOAD, cartItemsForStorage: [{ name: 'Wrap' }], total: 630.25 }

async function choose(user, title) {
  await user.click(screen.getByRole('button', { name: new RegExp(title) }))
}

beforeEach(() => {
  landed = null
  opsProfile = null
  cart.clearCart.mockReset()
  Object.assign(auth, { isLoggedIn: true, isGuest: false })
  upiAvailable = true
  api.get.mockReset()
  api.get.mockImplementation(getWithUpi())
  walletAPI.getWallet.mockResolvedValue({ data: { balance: 5000 } })
  settingsAPI.getSettings.mockResolvedValue({ data: { general: { cafeName: 'Cafe Uno' } } })
  api.post.mockResolvedValue({ data: { success: true, order: { orderId: 'ORD-TK-9' } } })
  api.patch.mockResolvedValue({ data: { success: true } })
})

describe('Payment — amount display', () => {
  test('hero shows the total exact to the paisa', () => {
    renderPayment(DINE_IN)
    expect(screen.getByText('₹1,249.50')).toBeInTheDocument()
  })

  // Regression (fixed 2026-10): pay button label (and wallet toast) show the amount to the paisa, matching what is charged.
  test('the Pay button label shows the amount to the paisa', async () => {
    const user = renderPayment(DINE_IN)
    await waitFor(() => expect(screen.getByRole('button', { name: /Pay by UPI/ })).toBeInTheDocument())
    await choose(user, 'Pay by UPI')
    expect(payBtn()).toHaveTextContent('1249.50')
  })

  test('wallet card is disabled with the exact shortfall when balance is insufficient', async () => {
    walletAPI.getWallet.mockResolvedValue({ data: { balance: 1000.2 } })
    renderPayment(DINE_IN)
    expect(await screen.findByText('Only ₹1000.20 available · need ₹249.30 more')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Pay from Wallet/ })).toBeDisabled()
  })

  test('guest (not logged in) cannot pick wallet and no wallet fetch happens', () => {
    Object.assign(auth, { isLoggedIn: false, isGuest: true })
    renderPayment(DINE_IN)
    expect(screen.getByRole('button', { name: /Pay from Wallet/ })).toBeDisabled()
    expect(walletAPI.getWallet).not.toHaveBeenCalled()
  })

  test('Pay is disabled until a method is chosen', () => {
    renderPayment(DINE_IN)
    expect(payBtn()).toBeDisabled()
    expect(payBtn()).toHaveTextContent('Choose a payment method')
  })
})

const claimCalls = () => api.post.mock.calls.filter(([url]) => url.endsWith('/request-counter-payment'))

describe('Payment — pay by UPI to the restaurant', () => {
  async function openSheet(state = DINE_IN) {
    const user = renderPayment(state)
    await waitFor(() => expect(screen.getByRole('button', { name: /Pay by UPI/ })).toBeInTheDocument())
    await choose(user, 'Pay by UPI')
    await user.click(payBtn())
    return user
  }

  test('no UPI ID configured → no online option at all', async () => {
    upiAvailable = false
    renderPayment(DINE_IN)
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/orders/upi-available', expect.anything()))
    expect(screen.queryByRole('button', { name: /Pay by UPI/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Pay at Counter/ })).toBeInTheDocument()
  })

  test('shows the restaurant QR and app link, and never touches Razorpay', async () => {
    await openSheet()
    expect(await screen.findByRole('link', { name: 'Open UPI app' })).toHaveAttribute('href', UPI.upiUri)
    expect(screen.getByText('Hotel Tip Top')).toBeInTheDocument()
    expect(screen.getByRole('img')).toHaveAttribute('src', UPI.qrDataUrl)
    expect(razorpayAPI.createOrder).not.toHaveBeenCalled()
    expect(claimCalls()).toHaveLength(0)
  })

  test('"I have paid" only asks staff to check: it claims UPI and waits, nothing is marked paid', async () => {
    const user = await openSheet()
    await user.click(await screen.findByRole('button', { name: 'I have paid' }))
    await waitFor(() => expect(claimCalls()).toHaveLength(1))
    expect(claimCalls()[0][1]).toEqual({ method: 'upi' })
    expect(await screen.findByText(/staff are checking your UPI payment/i)).toBeInTheDocument()
    expect(api.patch).not.toHaveBeenCalled()
    expect(markDineInBillSettled).not.toHaveBeenCalled()
  })

  test('closing the sheet sends nothing', async () => {
    const user = await openSheet()
    await screen.findByRole('link', { name: 'Open UPI app' })
    await user.click(screen.getByRole('button', { name: 'Change payment method' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(claimCalls()).toHaveLength(0)
  })

  test('takeaway: the order is created once, marked as UPI, even if the sheet is reopened', async () => {
    const user = await openSheet(TAKEAWAY)
    await screen.findByRole('dialog')
    await user.click(screen.getByRole('button', { name: 'Change payment method' }))
    await user.click(payBtn())
    await screen.findByRole('dialog')
    const creates = api.post.mock.calls.filter(([url]) => url === '/orders')
    expect(creates).toHaveLength(1)
    expect(creates[0][1].paymentMethod).toBe('upi')
    expect(creates[0][1].razorpayPayment).toBeUndefined()
  })

  test('the draft is persisted so a refresh can resume, with a stable idempotency key', () => {
    renderPayment(TAKEAWAY)
    expect(JSON.stringify(sessionStorage)).toContain('web-fixed-key')
  })
})

describe('Payment — wallet', () => {
  test('pays exactly the server-side outstanding amount for the order', async () => {
    api.get.mockResolvedValue({ data: { order: { _id: 'mongo42', total: 1249.5, amountPaid: 200.25 } } })
    walletAPI.payWithWallet.mockResolvedValue({ data: { newBalance: 3950.75 } })
    const user = renderPayment(DINE_IN)
    await waitFor(() => expect(screen.getByRole('button', { name: /Pay from Wallet/ })).toBeEnabled())
    await choose(user, 'Pay from Wallet')
    await user.click(payBtn())
    await screen.findByText('orders-page')
    expect(api.get).toHaveBeenCalledWith('/orders/ORD-20261003-0042/detail')
    expect(walletAPI.payWithWallet).toHaveBeenCalledWith(1049.25, 'mongo42', expect.any(String))
    expect(api.patch).toHaveBeenCalledWith('/orders/ORD-20261003-0042/payment', { paymentStatus: 'Paid', paymentMethod: 'wallet' }, { _silent: true, headers: { 'Idempotency-Key': expect.any(String) } })
  })

  test('wallet rejection surfaces the server message and stays on the page', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    api.get.mockResolvedValue({ data: { order: { _id: 'mongo42', total: 1249.5, amountPaid: 0 } } })
    walletAPI.payWithWallet.mockRejectedValue({ response: { data: { message: 'Wallet frozen' } } })
    const user = renderPayment(DINE_IN)
    await waitFor(() => expect(screen.getByRole('button', { name: /Pay from Wallet/ })).toBeEnabled())
    await choose(user, 'Pay from Wallet')
    await user.click(payBtn())
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Wallet frozen', expect.anything()))
    expect(screen.queryByText('orders-page')).not.toBeInTheDocument()
    expect(payBtn()).toBeEnabled()
  })
})

describe('Payment — pay at counter', () => {
  test('dine-in: requests counter payment, waits, and completes when the 5s poll sees Paid', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    renderPayment(DINE_IN)
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    await choose(user, 'Pay at Counter')
    expect(payBtn()).toHaveTextContent('Send Request to Counter')
    await user.click(payBtn())
    expect(api.post).toHaveBeenCalledWith('/orders/ORD-20261003-0042/request-counter-payment')
    expect(await screen.findByText('Waiting for staff…')).toBeInTheDocument()
    expect(screen.getByText('₹1249.50')).toBeInTheDocument()

    api.get.mockResolvedValue({ data: { order: { paymentStatus: 'Pending' } } })
    await act(async () => { await vi.advanceTimersByTimeAsync(5000) })
    expect(api.get).toHaveBeenCalledWith('/orders/ORD-20261003-0042/detail', { _isBackground: true })
    expect(screen.getByText('Waiting for staff…')).toBeInTheDocument()

    api.get.mockResolvedValue({ data: { order: { paymentStatus: 'Paid', paymentMethod: 'cash' } } })
    await act(async () => { await vi.advanceTimersByTimeAsync(5000) })
    expect(await screen.findByText('orders-page')).toBeInTheDocument()
    expect(markDineInBillSettled).toHaveBeenCalled()
  })

  test('"Change payment method" closes the waiting overlay without settling anything', async () => {
    const user = renderPayment(DINE_IN)
    await choose(user, 'Pay at Counter')
    await user.click(payBtn())
    await user.click(await screen.findByRole('button', { name: 'Change payment method' }))
    expect(screen.queryByText('Waiting for staff…')).not.toBeInTheDocument()
    expect(markDineInBillSettled).not.toHaveBeenCalled()
  })

  test('takeaway cash creates the order with paymentMethod "cash" and confirms', async () => {
    const user = renderPayment(TAKEAWAY)
    await choose(user, 'Pay at Counter')
    await user.click(payBtn())
    expect(await screen.findByText('order-confirmed')).toBeInTheDocument()
    expect(api.post).toHaveBeenCalledWith('/orders', expect.objectContaining({ paymentMethod: 'cash' }), expect.anything())
  })
})


describe('Payment — pay-first dine-in (operations profile)', () => {
  const DINE_PAYLOAD = { items: [{ menuItem: 'm1', quantity: 2 }], total: 480.5, type: 'dine-in', tableId: 'tbl1', clientIdempotencyKey: 'web-dine-key' }
  const PAY_FIRST = { payFirstDineIn: true, orderPayload: DINE_PAYLOAD, total: 480.5, cartItemsForStorage: [{ name: 'Thali', quantity: 2 }] }
  const ops = ({ online = true, wallet = true, counterCash = true, customerTracking = true } = {}) => ({
    payment: { dineIn: 'payFirst', methods: { online, wallet, counterCash } },
    orderFlow: { customerSelfOrder: true, customerTracking },
    customerApp: { callWaiter: false, tips: false },
  })
  const orderCreate = () => api.post.mock.calls.find(([url]) => url === '/orders')

  beforeEach(() => {
    api.post.mockResolvedValue({ data: { success: true, order: { orderId: 'ORD-DI-7' } } })
  })

  test.each([
    [{ online: true, wallet: false, counterCash: false }, ['Pay by UPI'], ['Pay from Wallet', 'Pay at Counter']],
    [{ online: false, wallet: true, counterCash: true }, ['Pay from Wallet', 'Pay at Counter'], ['Pay by UPI']],
    [{ online: true, wallet: true, counterCash: false }, ['Pay by UPI', 'Pay from Wallet'], ['Pay at Counter']],
  ])('methods %o → only the allowed cards are offered', async (methods, shown, hidden) => {
    opsProfile = ops(methods)
    renderPayment(PAY_FIRST)
    await act(async () => {})
    shown.forEach((t) => expect(screen.getByRole('button', { name: new RegExp(t) })).toBeInTheDocument())
    hidden.forEach((t) => expect(screen.queryByRole('button', { name: new RegExp(t) })).not.toBeInTheDocument())
  })

  test('without payFirstDineIn the method filter does not apply (all three cards)', async () => {
    opsProfile = ops({ online: true, wallet: false, counterCash: false })
    renderPayment(DINE_IN)
    await act(async () => {})
    ;['Pay by UPI', 'Pay from Wallet', 'Pay at Counter'].forEach((t) =>
      expect(screen.getByRole('button', { name: new RegExp(t) })).toBeInTheDocument())
  })

  test('cash: creates the order with paymentIntent counterCash → pay-at-counter confirmation, no bill settle', async () => {
    opsProfile = ops()
    const user = renderPayment(PAY_FIRST)
    await choose(user, 'Pay at Counter')
    await user.click(payBtn())
    expect(await screen.findByText('order-confirmed')).toBeInTheDocument()
    const [, body, opts] = orderCreate()
    expect(body).toMatchObject({ ...DINE_PAYLOAD, paymentMethod: 'cash', paymentIntent: 'counterCash' })
    expect(opts).toEqual({ headers: { 'Idempotency-Key': 'web-dine-key' } })
    expect(api.post).not.toHaveBeenCalledWith(expect.stringMatching(/request-counter-payment/))
    expect(landed.state).toMatchObject({
      orderId: 'ORD-DI-7', total: 480.5, isTakeaway: false, payFirstDineIn: true, payAtCounter: true, tracking: true, paymentMethod: 'cash',
    })
    expect(markDineInBillSettled).not.toHaveBeenCalled()
  })

  test('wallet: paymentIntent wallet, pays the server order, confirmation without counter note; tracking follows the profile', async () => {
    opsProfile = ops({ customerTracking: false })
    api.get.mockImplementation(getWithUpi(() => Promise.resolve({ data: { order: { _id: 'mongo7', total: 480.5, amountPaid: 0 } } })))
    walletAPI.payWithWallet.mockResolvedValue({ data: { newBalance: 4519.5 } })
    const user = renderPayment(PAY_FIRST)
    await waitFor(() => expect(screen.getByRole('button', { name: /Pay from Wallet/ })).toBeEnabled())
    await choose(user, 'Pay from Wallet')
    await user.click(payBtn())
    expect(await screen.findByText('order-confirmed')).toBeInTheDocument()
    expect(orderCreate()[1]).toMatchObject({ paymentMethod: 'wallet', paymentIntent: 'wallet' })
    expect(walletAPI.payWithWallet).toHaveBeenCalledWith(480.5, 'mongo7', expect.any(String))
    expect(landed.state).toMatchObject({ payFirstDineIn: true, payAtCounter: false, tracking: false, paymentMethod: 'wallet' })
    expect(markDineInBillSettled).not.toHaveBeenCalled()
  })

  test('UPI: creates the order with paymentIntent upi and opens the QR (no confirmation yet)', async () => {
    opsProfile = ops()
    const user = renderPayment(PAY_FIRST)
    await waitFor(() => expect(screen.getByRole('button', { name: /Pay by UPI/ })).toBeInTheDocument())
    await choose(user, 'Pay by UPI')
    await user.click(payBtn())
    await screen.findByRole('dialog')
    expect(orderCreate()[1]).toMatchObject({ paymentIntent: 'upi', paymentMethod: 'upi' })
    expect(screen.queryByText('order-confirmed')).not.toBeInTheDocument()
  })

  test('the draft records payFirstDineIn so a refresh resumes the pay-first flow', () => {
    opsProfile = ops()
    renderPayment(PAY_FIRST)
    expect(JSON.parse(sessionStorage.getItem('payment_draft_v1'))).toMatchObject({ payFirstDineIn: true, idempotencyKey: 'web-dine-key' })
  })

  test('takeaway (not pay-first) cash create sends no paymentIntent', async () => {
    opsProfile = ops()
    const user = renderPayment(TAKEAWAY)
    await choose(user, 'Pay at Counter')
    await user.click(payBtn())
    await screen.findByText('order-confirmed')
    expect(orderCreate()[1]).not.toHaveProperty('paymentIntent')
    expect(landed.state).not.toHaveProperty('payFirstDineIn')
  })

  // A2: Cart.jsx hands the draft over WITHOUT clearing the cart (a failed
  // payment must keep it). The cart is emptied, and the cart's checkout
  // idempotency key retired, exactly once the order has been created.
  describe('cart clean-up once the pay-first order exists', () => {
    const IDEM = 'checkout_idem_v1'
    beforeEach(() => {
      opsProfile = ops()
      sessionStorage.setItem(IDEM, JSON.stringify({ key: 'web-dine-key', fp: 'fp' }))
    })

    test('cash: order created → clearCart once + checkout key cleared', async () => {
      const user = renderPayment(PAY_FIRST)
      await choose(user, 'Pay at Counter')
      await user.click(payBtn())
      await screen.findByText('order-confirmed')
      expect(cart.clearCart).toHaveBeenCalledTimes(1)
      expect(sessionStorage.getItem(IDEM)).toBeNull()
    })

    test('wallet: order created → clearCart once + checkout key cleared', async () => {
      api.get.mockResolvedValue({ data: { order: { _id: 'mongo7', total: 480.5, amountPaid: 0 } } })
      walletAPI.payWithWallet.mockResolvedValue({ data: { newBalance: 4519.5 } })
      const user = renderPayment(PAY_FIRST)
      await waitFor(() => expect(screen.getByRole('button', { name: /Pay from Wallet/ })).toBeEnabled())
      await choose(user, 'Pay from Wallet')
      await user.click(payBtn())
      await screen.findByText('order-confirmed')
      expect(cart.clearCart).toHaveBeenCalledTimes(1)
      expect(sessionStorage.getItem(IDEM)).toBeNull()
    })

    test('order create rejected → cart and key left intact', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      api.post.mockRejectedValue({ response: { status: 409, data: { message: 'Table is closed' } } })
      const user = renderPayment(PAY_FIRST)
      await choose(user, 'Pay at Counter')
      await user.click(payBtn())
      await waitFor(() => expect(toast.error).toHaveBeenCalled())
      expect(screen.queryByText('order-confirmed')).not.toBeInTheDocument()
      expect(cart.clearCart).not.toHaveBeenCalled()
      expect(sessionStorage.getItem(IDEM)).not.toBeNull()
    })

    test('deferred takeaway create leaves the cart to Cart.jsx (unchanged behaviour)', async () => {
      const user = renderPayment(TAKEAWAY)
      await choose(user, 'Pay at Counter')
      await user.click(payBtn())
      await screen.findByText('order-confirmed')
      expect(cart.clearCart).not.toHaveBeenCalled()
      expect(sessionStorage.getItem(IDEM)).not.toBeNull()
    })
  })
})
