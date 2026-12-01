/**
 * Loggedin/OrderConfirmed — pay-first dine-in variants (operations
 * profile): pay-at-counter note, collect-at-counter (no tracking) note,
 * and the Track Order button only when there is live status to follow.
 */
import { describe, test, expect, vi, beforeEach } from 'vitest'
import { render, screen, act } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'

vi.mock('@/hooks/useBlockBackNav', () => ({ default: () => {} }))
vi.mock('qrcode.react', () => ({ QRCodeSVG: () => null }))
vi.mock('@/utils/api', () => {
  const api = { get: vi.fn() }
  return { default: api, settingsAPI: { getSettings: vi.fn() } }
})

import api, { settingsAPI } from '@/utils/api'
import OrderConfirmed from '@/Pages/Loggedin/OrderConfirmed'

function renderPage(state) {
  render(
    <MemoryRouter initialEntries={[{ pathname: '/customer/order-confirmed', state }]}>
      <Routes>
        <Route path="/customer/order-confirmed" element={<OrderConfirmed />} />
      </Routes>
    </MemoryRouter>,
  )
}
const BASE = { orderId: 'ORD-DI-7', items: [{ name: 'Thali', price: 240.25, quantity: 2 }], total: 480.5, isTakeaway: false }
const track = () => screen.queryByRole('button', { name: 'Track Order' })

beforeEach(() => {
  settingsAPI.getSettings.mockResolvedValue({ data: {} })
  api.get.mockRejectedValue(new Error('offline')) // keep the state fallback
})

describe('OrderConfirmed — pay-first dine-in', () => {
  test('payAtCounter: "Please pay at the counter" + note with the order id, no Track Order', () => {
    renderPage({ ...BASE, payFirstDineIn: true, payAtCounter: true, tracking: true, paymentMethod: 'cash' })
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Please pay at the counter')
    expect(screen.getByTestId('pay-at-counter-note')).toHaveTextContent('#ORD-DI-7')
    expect(screen.queryByTestId('collect-note')).not.toBeInTheDocument()
    expect(track()).not.toBeInTheDocument()
  })

  test('payAtCounter wins over tracking:false (counter note, not collect note)', () => {
    renderPage({ ...BASE, payFirstDineIn: true, payAtCounter: true, tracking: false })
    expect(screen.getByTestId('pay-at-counter-note')).toBeInTheDocument()
    expect(screen.queryByTestId('collect-note')).not.toBeInTheDocument()
  })

  test('paid, tracking:false: "Order Confirmed!" + collect note, no Track Order', () => {
    renderPage({ ...BASE, payFirstDineIn: true, payAtCounter: false, tracking: false, paymentMethod: 'online' })
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Order Confirmed!')
    expect(screen.getByTestId('collect-note')).toHaveTextContent('#ORD-DI-7')
    expect(screen.queryByTestId('pay-at-counter-note')).not.toBeInTheDocument()
    expect(track()).not.toBeInTheDocument()
  })

  test('paid, tracking:true: normal confirmation with Track Order', () => {
    renderPage({ ...BASE, payFirstDineIn: true, payAtCounter: false, tracking: true })
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Order Confirmed!')
    expect(screen.queryByTestId('collect-note')).not.toBeInTheDocument()
    expect(track()).toBeInTheDocument()
  })

  test('legacy state (no pay-first flags): unchanged — Track Order shown, no notes', () => {
    renderPage({ ...BASE, isTakeaway: true })
    expect(screen.getByText(/takeaway order has been/)).toBeInTheDocument()
    expect(screen.queryByTestId('pay-at-counter-note')).not.toBeInTheDocument()
    expect(screen.queryByTestId('collect-note')).not.toBeInTheDocument()
    expect(track()).toBeInTheDocument()
  })

  test('tracking:false without payFirstDineIn does not show the collect note', () => {
    renderPage({ ...BASE, tracking: false })
    expect(screen.queryByTestId('collect-note')).not.toBeInTheDocument()
    expect(track()).not.toBeInTheDocument()
  })
})

describe('OrderConfirmed — token-number mode (§12.2) and tracking off (§12.3)', () => {
  test('tokenNumber from navigation state is shown big with the collect note', () => {
    renderPage({ ...BASE, tokenNumber: 'T-042', tracking: true })
    const token = screen.getByTestId('token-number')
    expect(token).toHaveTextContent('Your token')
    expect(token).toHaveTextContent('T-042')
    expect(token).toHaveTextContent(/collect your order at the counter/i)
    expect(screen.getByText(/Listen for token/)).toHaveTextContent('T-042')
    expect(track()).toBeInTheDocument() // tracking still on
  })

  test('tokenNumber from the authoritative detail fetch; trackingDisabled hides Track Order and shows the collapsed status', async () => {
    api.get.mockResolvedValue({
      data: {
        success: true,
        order: {
          orderId: 'ORD-DI-7', tokenNumber: 'T-007', trackingDisabled: true, status: 'confirmed',
          items: [{ name: 'Thali', price: 240.25, quantity: 2 }], total: 480.5, type: 'dine-in',
        },
      },
    })
    renderPage({ ...BASE })
    expect(await screen.findByTestId('token-number')).toHaveTextContent('T-007')
    expect(screen.getByTestId('collapsed-status')).toHaveTextContent('Status: Confirmed')
    expect(track()).not.toBeInTheDocument()
  })

  test('completed collapsed status reads "Completed"', async () => {
    api.get.mockResolvedValue({
      data: { success: true, order: { orderId: 'ORD-DI-7', trackingDisabled: true, status: 'completed', items: [], total: 10 } },
    })
    renderPage({ ...BASE })
    expect(await screen.findByTestId('collapsed-status')).toHaveTextContent('Status: Completed')
    expect(screen.queryByTestId('token-number')).not.toBeInTheDocument()
    expect(track()).not.toBeInTheDocument()
  })

  test('no token / tracking on: nothing token-related is rendered', () => {
    renderPage({ ...BASE })
    expect(screen.queryByTestId('token-number')).not.toBeInTheDocument()
    expect(screen.queryByTestId('collapsed-status')).not.toBeInTheDocument()
    expect(screen.getByText(/arrive at the pickup location/)).toBeInTheDocument()
  })
})

describe('OrderConfirmed — mixed cart split into kitchen + counter orders', () => {
  const KITCHEN = {
    orderId: 'ORD-K', type: 'dine-in', total: 148.6, status: 'awaiting-payment', paymentMethod: 'cash', paymentStatus: 'Pending',
    items: [{ name: 'Garlic Naan', price: 60, quantity: 1 }],
    gst: 39.6, gstPercentage: 18, serviceCharge: 33, serviceChargePercentage: 15,
    additionalCharges: [{ name: 'Rohit Tax', type: 'Flat', value: 16, amount: 16 }], additionalChargesTotal: 16,
  }
  const COUNTER = {
    orderId: 'ORD-C', type: 'dine-in', total: 160, status: 'awaiting-payment', paymentMethod: 'cash', paymentStatus: 'Pending',
    items: [{ name: 'Cold Coffee', price: 120, quantity: 1 }, { name: 'Masala Chai', price: 40, quantity: 1 }],
  }

  test('shows ONE combined bill: subtotal 220, taxes, total 308.60, both order ids', async () => {
    settingsAPI.getSettings.mockResolvedValue({ data: { taxes: { gst: { enabled: true, value: 18 }, serviceCharge: { enabled: true, value: 15 } } } })
    api.get.mockImplementation((url) => Promise.resolve({
      data: { success: true, order: url.includes('ORD-K') ? KITCHEN : COUNTER },
    }))
    renderPage({ orderId: 'ORD-K', splitOrderId: 'ORD-C', items: [], total: 0, payFirstDineIn: true, payAtCounter: true })
    expect(await screen.findByText('₹308.60')).toBeInTheDocument()   // Total Payment
    expect(screen.getByText('₹220.00')).toBeInTheDocument()          // Subtotal of all three items
    expect(screen.getByText('₹39.60')).toBeInTheDocument()           // GST — now on a ₹220 subtotal
    expect(screen.getByText('Cold Coffee')).toBeInTheDocument()
    expect(screen.getByText('Garlic Naan')).toBeInTheDocument()
    expect(screen.getByTestId('pay-at-counter-note')).toHaveTextContent('#ORD-C')
  })
})


describe('OrderConfirmed — pay at the counter ends when the counter takes the money', () => {
  const held = { ...BASE, status: 'awaiting-payment', paymentStatus: 'Pending', type: 'dine-in', items: BASE.items, total: BASE.total }
  const paid = { ...held, status: 'served', paymentStatus: 'Paid' }

  test('while held: keeps asking for payment; once the server says paid it switches to "Order Confirmed!"', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      let current = held
      api.get.mockImplementation(() => Promise.resolve({ data: { success: true, order: current } }))
      renderPage({ ...BASE, payFirstDineIn: true, payAtCounter: true, tracking: false })
      await act(async () => { await vi.advanceTimersByTimeAsync(100) })
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Please pay at the counter')

      current = paid // the counter marks it paid; the page polls every few seconds
      await act(async () => { await vi.advanceTimersByTimeAsync(4500) })
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Order Confirmed!')
      expect(screen.queryByTestId('pay-at-counter-note')).not.toBeInTheDocument()
      expect(screen.getByTestId('collect-note')).toHaveTextContent('#ORD-DI-7')
    } finally {
      vi.useRealTimers()
    }
  })

  test('a held order that is still unpaid keeps the counter note', async () => {
    api.get.mockResolvedValue({ data: { success: true, order: held } })
    renderPage({ ...BASE, payFirstDineIn: true, payAtCounter: true, tracking: false })
    await act(async () => { await Promise.resolve() })
    expect(screen.getByTestId('pay-at-counter-note')).toBeInTheDocument()
  })
})
