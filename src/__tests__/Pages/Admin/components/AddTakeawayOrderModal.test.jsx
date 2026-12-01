/**
 * Staff takeaway order (Admin OrdersDashboard → AddTakeawayOrderModal).
 *
 * The staff discount is sent IN the create call as `manualDiscount`
 * (POST /orders stamps it at creation for staff callers: ≥ 0, ≤ total,
 * paise). There is no follow-up PATCH /orders/:id/status for it, and
 * order.total still carries the full server bill.
 */
import { describe, test, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { QueryClientProvider } from '@tanstack/react-query'
import { makeQueryClient } from '../../../_helpers/queryWrapper'

vi.mock('react-hot-toast', () => {
  const toast = Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() })
  return { default: toast, toast }
})
vi.mock('@/hooks/useSocketEvent', () => ({
  default: () => {},
  useSocketConnected: () => true,
  useSocketReconnect: () => {},
}))
vi.mock('@/Context/AdminBranchContext', () => ({
  useAdminBranch: () => ({ selectedBranchId: 'b1', branches: [{ _id: 'b1', name: 'MG Road' }], isLocked: false }),
}))
// Default operations profile (tables on); no AuthProvider in this test.
vi.mock('@/hooks/useOperations', () => ({ default: () => null, useOperations: () => null }))
const DINE = { data: [], isLoading: false, isError: false, refetch: vi.fn() }
const PAST = { data: undefined, isLoading: false, isError: false, refetch: vi.fn() }
vi.mock('@/hooks/queries/adminQueries', () => ({
  useAdminDineInArchive: () => DINE,
  usePastOrdersPage: () => PAST,
}))
vi.mock('@/Pages/Admin/components/OrderDetailsModal', () => ({ default: () => null }))
vi.mock('@/utils/api', () => {
  const api = { get: vi.fn(), post: vi.fn(), patch: vi.fn() }
  return { default: api, settingsAPI: { getSettings: vi.fn() } }
})

import api, { settingsAPI } from '@/utils/api'
import OrdersDashboard from '@/Pages/Admin/OrdersDashboard'
import AddTakeawayOrderModal from '@/Pages/Admin/components/AddTakeawayOrderModal'

const THALI = { _id: 'm1', name: 'Thali', finalPrice: 500, status: 'active' }

beforeEach(() => {
  vi.clearAllMocks()
  api.get.mockImplementation((url) => (String(url).startsWith('/menu')
    ? Promise.resolve({ data: { data: [THALI] } })
    : Promise.resolve({ data: { success: true } })))
  settingsAPI.getSettings.mockResolvedValue({ data: { taxes: { gst: { enabled: true, value: 5 } } } })
  api.post.mockResolvedValue({ data: { success: true, order: { _id: 'oid1', orderId: 'ORD-TK-1' } } })
  api.patch.mockResolvedValue({ data: { success: true } })
})

async function buildOrder(user, { discount }) {
  await user.type(await screen.findByPlaceholderText('Search by item name'), 'Tha')
  await user.click(await screen.findByText('Thali'))
  if (discount) {
    const select = screen.getAllByRole('combobox').find((s) => [...s.options].some((o) => o.value === String(discount)))
    await user.selectOptions(select, String(discount))
  }
  await user.click(screen.getByRole('button', { name: 'Place Order' }))
}

describe('AddTakeawayOrderModal — payload', () => {
  test('carries manualDiscount (paise) with the full server bill as total', async () => {
    const onPlaceOrder = vi.fn()
    const user = userEvent.setup()
    render(<AddTakeawayOrderModal onClose={() => {}} onPlaceOrder={onPlaceOrder} adminBranches={[{ _id: 'b1', name: 'MG Road' }]} activeBranchId="b1" />)
    await waitFor(() => expect(settingsAPI.getSettings).toHaveBeenCalled())
    await buildOrder(user, { discount: 100 })
    expect(onPlaceOrder).toHaveBeenCalledTimes(1)
    const payload = onPlaceOrder.mock.calls[0][0]
    // ₹500 + 5% GST = ₹525; the discount is outside order.total.
    expect(payload).toMatchObject({ type: 'takeaway', branchId: 'b1', total: 525, manualDiscount: 100 })
    expect(payload.items).toEqual([expect.objectContaining({ menuItem: 'm1', price: 500, quantity: 1 })])
  })

  test('no discount → no manualDiscount field', async () => {
    const onPlaceOrder = vi.fn()
    const user = userEvent.setup()
    render(<AddTakeawayOrderModal onClose={() => {}} onPlaceOrder={onPlaceOrder} adminBranches={[{ _id: 'b1', name: 'MG Road' }]} activeBranchId="b1" />)
    await waitFor(() => expect(settingsAPI.getSettings).toHaveBeenCalled())
    await buildOrder(user, { discount: 0 })
    expect(onPlaceOrder.mock.calls[0][0]).not.toHaveProperty('manualDiscount')
  })
})

describe('OrdersDashboard — staff takeaway create', () => {
  test('POST /orders body carries manualDiscount and no PATCH is issued for the discount', async () => {
    const user = userEvent.setup()
    render(
      <QueryClientProvider client={makeQueryClient()}>
        <MemoryRouter initialEntries={['/admin/orders?tab=takeaway']}>
          <OrdersDashboard />
        </MemoryRouter>
      </QueryClientProvider>,
    )
    await user.click(await screen.findByRole('button', { name: /Add Order/ }))
    await waitFor(() => expect(settingsAPI.getSettings).toHaveBeenCalled())
    await buildOrder(user, { discount: 100 })

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/orders', expect.objectContaining({ total: 525, manualDiscount: 100 }), expect.objectContaining({ headers: { 'Idempotency-Key': expect.any(String) } })))
    // Let the handler finish before checking nothing else was sent.
    await waitFor(() => expect(DINE.refetch).toHaveBeenCalled())
    expect(api.patch).not.toHaveBeenCalled()
  })
})

describe('AddTakeawayOrderModal - offers consent (staff entry)', () => {
  const OFFERS = 'Send offers from Cafe Uno on WhatsApp. Reply STOP to opt out.'
  beforeEach(() => {
    api.get.mockImplementation((url) => {
      if (String(url).startsWith('/menu')) return Promise.resolve({ data: { data: [THALI] } })
      if (url === '/followup/consent-text') return Promise.resolve({ data: { success: true, version: 'v1', text: OFFERS } })
      return Promise.resolve({ data: { success: true } })
    })
  })
  const mount = (onPlaceOrder) => render(<AddTakeawayOrderModal onClose={() => {}} onPlaceOrder={onPlaceOrder} adminBranches={[{ _id: 'b1', name: 'MG Road' }]} activeBranchId="b1" />)

  test('unticked by default, disabled until a valid 10-digit mobile is entered', async () => {
    const user = userEvent.setup()
    mount(vi.fn())
    const box = await screen.findByRole('checkbox', { name: 'Customer agreed to receive offers' })
    expect(box).not.toBeChecked()
    expect(box).toBeDisabled()
    expect(screen.getByText(OFFERS)).toBeInTheDocument()
    await user.type(screen.getByPlaceholderText('Enter number'), '98765')
    expect(box).toBeDisabled()
    await user.type(screen.getByPlaceholderText('Enter number'), '43210')
    expect(box).toBeEnabled()
    expect(box).not.toBeChecked()
  })

  test('payload omits consent unless ticked', async () => {
    const onPlaceOrder = vi.fn()
    const user = userEvent.setup()
    mount(onPlaceOrder)
    await screen.findByRole('checkbox', { name: 'Customer agreed to receive offers' })
    await user.type(screen.getByPlaceholderText('Enter number'), '9876543210')
    await waitFor(() => expect(settingsAPI.getSettings).toHaveBeenCalled())
    await buildOrder(user, { discount: 0 })
    const payload = onPlaceOrder.mock.calls[0][0]
    expect(payload).toMatchObject({ phone: '9876543210' })
    expect(payload).not.toHaveProperty('followupConsent')
  })

  test('ticked with a valid mobile: payload carries followupConsent and the server version', async () => {
    const onPlaceOrder = vi.fn()
    const user = userEvent.setup()
    mount(onPlaceOrder)
    await user.type(screen.getByPlaceholderText('Enter number'), '9876543210')
    await user.click(await screen.findByRole('checkbox', { name: 'Customer agreed to receive offers' }))
    await waitFor(() => expect(settingsAPI.getSettings).toHaveBeenCalled())
    await buildOrder(user, { discount: 0 })
    expect(onPlaceOrder.mock.calls[0][0]).toMatchObject({ phone: '9876543210', followupConsent: true, followupConsentVersion: 'v1' })
  })

  test('ticking then clearing the mobile does not send consent', async () => {
    const onPlaceOrder = vi.fn()
    const user = userEvent.setup()
    mount(onPlaceOrder)
    const phone = screen.getByPlaceholderText('Enter number')
    await user.type(phone, '9876543210')
    await user.click(await screen.findByRole('checkbox', { name: 'Customer agreed to receive offers' }))
    await user.clear(phone)
    await waitFor(() => expect(settingsAPI.getSettings).toHaveBeenCalled())
    await buildOrder(user, { discount: 0 })
    expect(onPlaceOrder.mock.calls[0][0]).not.toHaveProperty('followupConsent')
  })
})
