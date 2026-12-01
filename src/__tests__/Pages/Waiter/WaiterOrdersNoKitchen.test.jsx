/**
 * Waiter/WaiterOrders — with no kitchen screen (chef module off) nobody marks
 * an order Ready, so a NEW order must show up on the floor's Orders tab as
 * "To serve" with a Serve button (PATCH /orders/:id/pickup). With a kitchen
 * screen nothing changes: only READY orders are listed, labelled "Ready".
 */
import { describe, test, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

let auth
vi.mock('@/Context/AuthContext', () => ({ useAuth: () => auth }))
vi.mock('@/hooks/useSocketEvent', () => ({
  default: () => {},
  useSocketConnected: () => true,
  useSocketReconnect: () => {},
}))
vi.mock('@/hooks/useAutoRefresh', () => ({ default: () => {} }))
vi.mock('@/Components/Waiter/BottomNav', () => ({ default: () => null }))
vi.mock('@/Components/Waiter/Sidebar', () => ({ default: () => null }))
vi.mock('@/Components/Waiter/StaffProfileMenu', () => ({ default: () => null }))
vi.mock('@/Components/Waiter/NotificationBell', () => ({ default: () => null }))
vi.mock('react-hot-toast', () => {
  const toast = Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() })
  return { default: toast, toast }
})

const area = { _id: 'a1', name: 'Indoor' }
const order = (id, status) => ({
  id, status, tableId: 'TB-02', table: { _id: 't1', name: 'TB-02', area: 'a1' },
  items: [{ name: 'Lollypop', quantity: 1, price: 280 }], time: 'Just now', isUrgent: false,
  createdAt: new Date().toISOString(), user: 'Guest', note: '', totalItems: 1,
})
const live = vi.hoisted(() => ({ orders: [] }))
vi.mock('@/utils/api', () => {
  const ok = (data) => vi.fn(() => Promise.resolve({ data }))
  return {
    default: { patch: vi.fn(), get: vi.fn() },
    waiterAPI: {
      getAreas: ok({ success: true, areas: [{ _id: 'a1', name: 'Indoor' }] }),
      getLiveOrders: vi.fn(() => Promise.resolve({ data: { success: true, orders: live.orders } })),
      pickupOrder: vi.fn(() => Promise.resolve({ data: { success: true } })),
    },
    settingsAPI: { getSettings: ok({ general: { cafeName: 'Hotel' } }) },
  }
})

import WaiterOrders from '@/Pages/Waiter/WaiterOrders'
import { waiterAPI } from '@/utils/api'

const renderIt = () => render(<MemoryRouter><WaiterOrders /></MemoryRouter>)

beforeEach(() => {
  vi.clearAllMocks()
  auth = { user: { _id: 'u1', role: 'waiter', name: 'W' }, operations: null }
})

describe('WaiterOrders — kitchen screen off', () => {
  test('a NEW order is listed under "To serve" and Serve hands it over', async () => {
    live.orders = [order('o-new', 'new')]
    auth.operations = { orderFlow: { kitchenDisplay: false } }
    renderIt()
    expect(await screen.findByText('To serve')).toBeInTheDocument()
    const serve = await screen.findByRole('button', { name: 'Serve' })
    fireEvent.click(serve)
    await waitFor(() => expect(waiterAPI.pickupOrder).toHaveBeenCalledWith('o-new'))
  })

  test('a held (awaiting-payment) order is NOT offered to serve', async () => {
    live.orders = [order('o-held', 'awaiting-payment')]
    auth.operations = { orderFlow: { kitchenDisplay: false } }
    renderIt()
    await screen.findByText('To serve')
    expect(screen.queryByRole('button', { name: 'Serve' })).not.toBeInTheDocument()
  })
})

describe('WaiterOrders — with a kitchen screen (unchanged)', () => {
  test('a NEW order is not listed; READY orders are, under "Ready" with Pick up', async () => {
    live.orders = [order('o-new', 'new'), order('o-ready', 'ready')]
    auth.operations = { orderFlow: { kitchenDisplay: true } }
    renderIt()
    expect(await screen.findByText('Ready')).toBeInTheDocument()
    const pick = await screen.findAllByRole('button', { name: 'Pick up' })
    expect(pick).toHaveLength(1)
    expect(screen.queryByText('To serve')).not.toBeInTheDocument()
  })
})
