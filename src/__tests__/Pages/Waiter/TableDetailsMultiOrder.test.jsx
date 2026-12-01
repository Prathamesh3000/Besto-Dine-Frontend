/**
 * Waiter/TableDetails — a table can hold several unpaid orders (appending to a
 * READY order, or a repeat, creates a separate order). The screen must list the
 * items of ALL of them, each with its own order's status, not just the most
 * recent order's.
 */
import { describe, test, expect, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'

vi.mock('@/Context/AuthContext', () => ({
  useAuth: () => ({ user: { _id: 'u1', role: 'captain', name: 'Cap' }, operations: null, hasPermission: () => true, isCaptain: true }),
  CAPTAIN_ROLES: ['captain', 'admin', 'manager'],
}))
vi.mock('@/Context/CartContext', () => ({
  useCart: () => ({ cartItems: {}, totalItems: 0, totalPrice: 0, clearCart: vi.fn(), setActiveTable: vi.fn(), updateQuantity: vi.fn() }),
}))
vi.mock('@/hooks/useSocketEvent', () => ({ default: () => {} }))
vi.mock('@/Components/Waiter/ProductDetailsPopup', () => ({ default: () => null }))
vi.mock('react-hot-toast', () => {
  const toast = Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() })
  return { default: toast, toast }
})

const { readyOrder, newOrder } = vi.hoisted(() => {
  const t0 = new Date('2026-12-01T08:00:00Z').toISOString()
  const t1 = new Date('2026-12-01T08:10:00Z').toISOString()
  return {
    readyOrder: { _id: 'o1', orderId: 'ORD-1', status: 'ready', createdAt: t0, table: { name: 'T4' }, items: [{ _id: 'i1', name: 'Lollypop', quantity: 1, price: 280, addedAt: t0 }] },
    newOrder: { _id: 'o2', orderId: 'ORD-2', status: 'new', createdAt: t1, table: { name: 'T4' }, items: [{ _id: 'i2', name: 'Chang Soup', quantity: 1, price: 70, addedAt: t1 }] },
  }
})

vi.mock('@/utils/api', () => {
  const ok = (data) => vi.fn(() => Promise.resolve({ data }))
  return {
    waiterAPI: {
      getAreas: ok({ areas: [] }),
      // the single-order endpoint returns only the most recent order
      getActiveOrderByTable: ok({ success: true, order: newOrder }),
      getActiveOrdersByTable: ok({ success: true, orders: [newOrder, readyOrder] }),
      getRequests: ok({ requests: [] }),
      updateRequestStatus: ok({}),
      repeatItem: ok({}),
      appendItems: ok({}),
      createOrder: ok({}),
    },
    settingsAPI: { getSettings: ok({ taxes: {} }) },
  }
})

import TableDetails from '@/Pages/Waiter/TableDetails'
import { waiterAPI } from '@/utils/api'

const renderPage = () => render(
  <MemoryRouter initialEntries={[{ pathname: '/waiter/details', state: { tableId: 't1', tableName: 'T4' } }]}>
    <Routes>
      <Route path="/waiter/details" element={<TableDetails />} />
    </Routes>
  </MemoryRouter>,
)

describe('TableDetails — several unpaid orders on one table', () => {
  test('lists the items of every order, each with its own status', async () => {
    renderPage()
    await waitFor(() => expect(waiterAPI.getActiveOrdersByTable).toHaveBeenCalledWith('t1'))
    // the READY order's item is not hidden by the newer order
    expect(await screen.findByText('Lollypop')).toBeInTheDocument()
    expect(await screen.findByText('Chang Soup')).toBeInTheDocument()
    expect(screen.getByText('ready')).toBeInTheDocument()
    expect(screen.getByText('New')).toBeInTheDocument()
  })
})
