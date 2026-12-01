/**
 * Customer Follow-up consent at takeaway checkout (Cart > ContactPhoneSection
 * + usePlaceOrder). The offers checkbox is unticked, separate from the
 * order-call phone number, takeaway only, and only a ticked box puts
 * followupConsent in the order payload.
 */
import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest'
import React, { useSyncExternalStore } from 'react'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'

const cartStore = (() => {
  let items = {}
  const subs = new Set()
  return {
    set(lines) { items = Object.fromEntries(lines.map((l) => [l.id, { ...l }])); subs.forEach((f) => f()) },
    get: () => items,
    subscribe: (f) => { subs.add(f); return () => subs.delete(f) },
    updateQuantity: vi.fn(), updateCartItem: vi.fn(), clearCart: vi.fn(),
  }
})()
const auth = { user: { name: 'Asha', mobile: '9876543210' }, isGuest: false, isLoggedIn: true }
vi.mock('@/Context/AuthContext', () => ({ useAuth: () => auth }))
vi.mock('@/Context/CartContext', () => ({
  useCart: () => ({
    cartItems: useSyncExternalStore(cartStore.subscribe, cartStore.get),
    updateQuantity: cartStore.updateQuantity, updateCartItem: cartStore.updateCartItem, clearCart: cartStore.clearCart,
  }),
}))
vi.mock('@/Context/MenuContext', () => ({ useMenu: () => ({ menuItems: [] }) }))
vi.mock('@/utils/favorites', () => ({ useFavorites: () => ({ has: () => false, toggle: () => {} }) }))
vi.mock('@/Components/Loggedin/ProductDetailsModal', () => ({ default: () => null }))
vi.mock('@/Components/Waiter/SpecialInstructionsPopup', () => ({ default: () => null }))
vi.mock('@/utils/tenant', () => ({
  getActiveTenant: vi.fn(() => null),
  getActiveBranch: vi.fn(() => ({ _id: 'br1', name: 'MG Road' })),
  getActiveTenantSlug: () => 'cafe-uno',
  activeRestaurantPath: () => '/cafe-uno',
}))
vi.mock('@/utils/geo', () => ({ geocodeAddress: vi.fn(), reverseGeocode: vi.fn(), getCurrentPosition: vi.fn() }))
vi.mock('@/utils/dineInSession', () => ({ useDineInLock: () => false }))
vi.mock('@/utils/guestSession', () => ({ isGuestSessionExpired: () => false, clearGuestSession: vi.fn() }))
vi.mock('@/utils/customerOrderIds', () => ({ rememberOrderIds: vi.fn(), getCustomerOrderSession: () => 'sess' }))
vi.mock('react-hot-toast', () => {
  const toast = Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() })
  return { default: toast, toast }
})
vi.mock('@/utils/api', () => {
  const api = { get: vi.fn(), post: vi.fn() }
  return { default: api, walletAPI: { getWallet: vi.fn() }, promotionsAPI: { getActiveCoupons: vi.fn(), applyCoupon: vi.fn() }, settingsAPI: { getSettings: vi.fn() } }
})

import api, { walletAPI, promotionsAPI, settingsAPI } from '@/utils/api'
import Cart from '@/Pages/Loggedin/Cart'

const CHAI = { id: 'm2', _id: 'm2', title: 'Masala Chai', name: 'Masala Chai', finalPrice: 100, price: 100, quantity: 2 }
const CONSENT = 'Send me offers from Cafe Uno on WhatsApp. Reply STOP to opt out.'
let landed = null
// eslint-disable-next-line react-hooks/globals
function Probe({ name }) { landed = { name, state: useLocation().state }; return <div>{name}</div> }

function renderCart(orderType) {
  cartStore.set([CHAI])
  localStorage.setItem('orderType', orderType)
  if (orderType === 'dine-in') localStorage.setItem('dineInTable', JSON.stringify({ _id: 'tbl1', name: '7' }))
  walletAPI.getWallet.mockResolvedValue({ data: { success: true, balance: 0 } })
  promotionsAPI.getActiveCoupons.mockResolvedValue({ data: { success: true, coupons: [] } })
  render(
    <MemoryRouter initialEntries={['/customer/cart']}>
      <Routes>
        <Route path="/customer/cart" element={<Cart />} />
        <Route path="/customer/orders" element={<Probe name="orders-page" />} />
        <Route path="/bill-preview" element={<Probe name="bill-preview" />} />
      </Routes>
    </MemoryRouter>,
  )
  return userEvent.setup()
}

async function proceed(user) {
  await user.click(screen.getByRole('button', { name: /^9:00 AM/ }))
  await user.click(screen.getByRole('button', { name: /Proceed to Pay/ }))
  await screen.findByText('bill-preview')
  return landed.state.orderPayload
}

beforeEach(() => {
  landed = null
  vi.clearAllMocks()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 9, 3, 8, 0, 0))
  settingsAPI.getSettings.mockResolvedValue({ data: { taxes: { gst: { enabled: true, value: 5 } } } })
  api.get.mockImplementation((url) => {
    if (url === '/followup/consent-text') return Promise.resolve({ data: { success: true, version: 'v1', text: CONSENT } })
    if (url.startsWith('/orders/active-list')) return Promise.resolve({ data: { orders: [] } })
    if (url.startsWith('/menu?')) return Promise.resolve({ data: {} })
    return Promise.reject({ response: { status: 503 } })
  })
  api.post.mockResolvedValue({ data: { success: true, order: { orderId: 'ORD-1' } } })
})
afterEach(() => { vi.useRealTimers() })

describe('Takeaway checkout - follow-up consent', () => {
  test('checkbox is unticked, separate from the phone, and the payload omits consent when left unticked', async () => {
    const user = renderCart('takeaway')
    const box = await screen.findByRole('checkbox', { name: CONSENT })
    expect(box).not.toBeChecked()
    expect(screen.getByLabelText('Contact number for this order')).toHaveValue('9876543210')
    const payload = await proceed(user)
    expect(payload).toMatchObject({ type: 'takeaway', phone: '9876543210' })
    expect(payload).not.toHaveProperty('followupConsent')
    expect(payload).not.toHaveProperty('followupConsentVersion')
  })

  test('ticked: payload carries followupConsent:true and the server version', async () => {
    const user = renderCart('takeaway')
    await user.click(await screen.findByRole('checkbox', { name: CONSENT }))
    const payload = await proceed(user)
    expect(payload).toMatchObject({ followupConsent: true, followupConsentVersion: 'v1' })
  })

  test('guests get the checkbox and it is sent when ticked', async () => {
    Object.assign(auth, { isGuest: true, isLoggedIn: false, user: null })
    const user = renderCart('takeaway')
    await user.type(screen.getByLabelText('Contact number for this order'), '9123456780')
    await user.click(await screen.findByRole('checkbox', { name: CONSENT }))
    const payload = await proceed(user)
    expect(payload).toMatchObject({ phone: '9123456780', followupConsent: true, followupConsentVersion: 'v1' })
    Object.assign(auth, { isGuest: false, isLoggedIn: true, user: { name: 'Asha', mobile: '9876543210' } })
  })

  test('dine-in: no consent checkbox is rendered', async () => {
    renderCart('dine-in')
    await waitFor(() => expect(settingsAPI.getSettings).toHaveBeenCalled())
    expect(screen.queryByRole('checkbox', { name: CONSENT })).not.toBeInTheDocument()
  })
})
