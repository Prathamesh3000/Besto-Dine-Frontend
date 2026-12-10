import { describe, test, expect, vi, beforeEach } from 'vitest'
import React from 'react'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'

const mocks = vi.hoisted(() => ({ followupAPI: { lookupVoucher: vi.fn(), redeemVoucher: vi.fn(), listVouchers: vi.fn() } }))
vi.mock('@/utils/api', () => ({ default: { get: vi.fn() }, followupAPI: mocks.followupAPI }))
let auth
vi.mock('@/Context/AuthContext', () => ({ useAuth: () => auth }))

import RedeemOffer from '@/Pages/Waiter/RedeemOffer'
const { followupAPI } = mocks

const setAuth = ({ role = 'waiter', perms = { followupRedeem: true }, features = true } = {}) => {
  auth = { user: { role, name: 'Ravi' }, hasPermission: (k) => role === 'admin' || perms[k] === true, hasFeature: () => features }
}
const mkV = (over = {}) => ({
  id: 'v1', code: 'ABCD-2345', state: 'redeemable', canRedeem: true, refusal: null,
  offer: { id: 'o1', title: 'Free dessert', description: 'One dessert per table', validFrom: '2026-12-01T12:00:00Z', validTo: '2026-12-31T12:00:00Z', terms: { minGuests: 2, note: 'Dine in only' } },
  customer: { firstName: 'Asha', phone: '+919876543210', lastDigitsRequired: false }, redeemedAt: null, redeemedBy: null, ...over,
})
const ok = (v) => ({ data: { success: true, voucher: v } })
const fail = (status, data) => Object.assign(new Error('x'), { response: { status, data: { success: false, ...data } } })
const renderPage = () => render(
  <MemoryRouter initialEntries={['/waiter/redeem']}>
    <Routes>
      <Route path="/waiter/redeem" element={<RedeemOffer />} />
      <Route path="/waiter/home" element={<div data-testid="home">home</div>} />
    </Routes>
  </MemoryRouter>)
const lookup = async (text = 'abcd 2345') => {
  fireEvent.change(screen.getByLabelText('Customer code'), { target: { value: text } })
  fireEvent.click(screen.getByRole('button', { name: 'Lookup' }))
  return screen.findByTestId('voucher-card')
}

beforeEach(() => { vi.clearAllMocks(); setAuth() })

describe('Waiter RedeemOffer', () => {
  test('formats the typed code, looks it up, shows offer, terms and first name only', async () => {
    followupAPI.lookupVoucher.mockResolvedValue(ok(mkV()))
    const { container } = renderPage()
    const input = screen.getByPlaceholderText('ABCD-2345')
    fireEvent.change(input, { target: { value: 'abcd 2345' } })
    expect(input.value).toBe('ABCD-2345')
    fireEvent.click(screen.getByRole('button', { name: 'Lookup' }))
    await screen.findByTestId('voucher-card')
    expect(followupAPI.lookupVoucher).toHaveBeenCalledWith('ABCD-2345')
    expect(screen.getByText('Free dessert')).toBeInTheDocument()
    expect(screen.getByTestId('customer-info')).toHaveTextContent('Asha')
    expect(screen.getByText(/minimum 2 guests, Dine in only/)).toBeInTheDocument()
    expect(container.textContent).not.toMatch(/9876543210|\+91|phone/i)
  })

  test('guests stepper starts at the offer minimum and cannot go below it', async () => {
    followupAPI.lookupVoucher.mockResolvedValue(ok(mkV()))
    renderPage(); await lookup()
    expect(screen.getByLabelText('Number of guests').value).toBe('2')
    expect(screen.getByRole('button', { name: 'Fewer guests' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'More guests' }))
    expect(screen.getByLabelText('Number of guests').value).toBe('3')
  })

  test.each([
    ['expired', 'This offer has expired.'],
    ['redeemed', 'Already redeemed by Meena.'],
    ['wrong_day', 'This offer is not valid today.'],
  ])('refusal state %s shows the reason and no Redeem button', async (state, msg) => {
    followupAPI.lookupVoucher.mockResolvedValue(ok(mkV({ state, canRedeem: false, refusal: { code: state.toUpperCase(), message: msg } })))
    renderPage(); await lookup()
    expect(screen.getByTestId('refusal')).toHaveTextContent(msg)
    expect(screen.queryByRole('button', { name: 'Redeem' })).not.toBeInTheDocument()
  })

  test('redeem: confirm, sends guests and trimmed note, shows Redeemed and Next code resets', async () => {
    followupAPI.lookupVoucher.mockResolvedValue(ok(mkV()))
    followupAPI.redeemVoucher.mockResolvedValue(ok(mkV({ state: 'redeemed' })))
    const { container } = renderPage(); await lookup()
    fireEvent.change(screen.getByLabelText('Table or bill note (optional)'), { target: { value: ' T4 ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Redeem' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Yes, redeem' }))
    const panel = await screen.findByTestId('success-panel')
    expect(panel).toHaveTextContent('Redeemed for Asha')
    expect(followupAPI.redeemVoucher).toHaveBeenCalledWith('v1', { guests: 2, note: 'T4' })
    expect(container.textContent).not.toMatch(/deliver/i)
    fireEvent.click(screen.getByRole('button', { name: 'Next code' }))
    await waitFor(() => expect(screen.queryByTestId('success-panel')).not.toBeInTheDocument())
    expect(screen.getByLabelText('Customer code').value).toBe('')
  })

  test('already-redeemed race shows the refusal', async () => {
    followupAPI.lookupVoucher.mockResolvedValue(ok(mkV()))
    followupAPI.redeemVoucher.mockRejectedValue(fail(409, { code: 'ALREADY_REDEEMED', message: 'x' }))
    renderPage(); await lookup()
    fireEvent.click(screen.getByRole('button', { name: 'Redeem' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Yes, redeem' }))
    expect(await screen.findByTestId('redeem-error')).toHaveTextContent('Someone else already redeemed')
    expect(screen.queryByRole('button', { name: 'Redeem' })).not.toBeInTheDocument()
  })

  test('404 shows not-found message', async () => {
    followupAPI.lookupVoucher.mockRejectedValue(fail(404, { code: 'VOUCHER_NOT_FOUND' }))
    renderPage()
    fireEvent.change(screen.getByLabelText('Customer code'), { target: { value: 'ABCD2345' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lookup' }))
    expect(await screen.findByTestId('redeem-error')).toHaveTextContent('could not find that code')
  })

  test('429 locks Lookup and shows minutes', async () => {
    followupAPI.lookupVoucher.mockRejectedValue(fail(429, { code: 'LOOKUP_RATE_LIMITED', retryAfterSeconds: 240 }))
    renderPage()
    fireEvent.change(screen.getByLabelText('Customer code'), { target: { value: 'ABCD2345' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lookup' }))
    expect(await screen.findByTestId('rate-limit')).toHaveTextContent('Too many attempts. Try again in 4 minutes.')
    expect(screen.getByRole('button', { name: 'Lookup' })).toBeDisabled()
  })

  test.each([
    ['waiter without permission', { role: 'waiter', perms: {} }],
    ['captain without permission', { role: 'captain', perms: {} }],
    ['plan module off', { role: 'waiter', features: false }],
  ])('%s is redirected to /waiter/home', (_n, cfg) => {
    setAuth(cfg)
    renderPage()
    expect(screen.getByTestId('home')).toBeInTheDocument()
  })

  test.each([
    ['admin', { role: 'admin', perms: {} }],
    ['manager with followup', { role: 'manager', perms: { followup: true } }],
    ['captain with followupRedeem', { role: 'captain' }],
  ])('%s may open the page', (_n, cfg) => {
    setAuth(cfg)
    renderPage()
    expect(screen.getByTestId('waiter-redeem')).toBeInTheDocument()
  })

  test('a manager without either permission is redirected', () => {
    setAuth({ role: 'manager', perms: {} })
    renderPage()
    expect(screen.getByTestId('home')).toBeInTheDocument()
  })
})
