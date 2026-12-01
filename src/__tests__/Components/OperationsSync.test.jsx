import { describe, test, expect, vi, beforeEach } from 'vitest'
import React from 'react'
import { render, act } from '@testing-library/react'

const auth = vi.hoisted(() => ({ value: {} }))
vi.mock('@/Context/AuthContext', () => ({ useAuth: () => auth.value }))
const sock = vi.hoisted(() => {
  const handlers = {}
  return {
    handlers,
    socket: {
      on: (e, h) => { handlers[e] = h },
      off: (e) => { delete handlers[e] },
    },
  }
})
const getSocket = vi.hoisted(() => vi.fn())
vi.mock('@/utils/socket', () => ({
  getSocket: () => { getSocket(); return sock.socket },
  subscribeSocketState: () => () => {},
  isSocketConnected: () => true,
  onSocketReconnect: () => () => {},
}))

const toastErr = vi.hoisted(() => vi.fn())
vi.mock('react-hot-toast', () => ({ default: Object.assign(vi.fn(), { error: toastErr, success: vi.fn() }), toast: { error: toastErr } }))

import OperationsSync from '@/Components/OperationsSync'

beforeEach(() => {
  getSocket.mockReset()
  for (const k of Object.keys(sock.handlers)) delete sock.handlers[k]
})

describe('OperationsSync', () => {
  test('tenant staff: refetches /auth/me when its restaurant\'s profile changes', () => {
    const refreshUser = vi.fn()
    auth.value = { user: { role: 'admin', tenant: { _id: 'r1' } }, refreshUser }
    render(<OperationsSync />)
    act(() => sock.handlers['tenant:operations-updated']({ restaurant: 'r1' }))
    expect(refreshUser).toHaveBeenCalledTimes(1)
    act(() => sock.handlers['tenant:operations-updated']({ restaurant: 'other' }))
    expect(refreshUser).toHaveBeenCalledTimes(1)
  })

  test('a per-branch change (payload with branchId) refreshes too — no filtering on branch', () => {
    const refreshUser = vi.fn()
    auth.value = { user: { role: 'waiter', tenant: { _id: 'r1' }, branch: { _id: 'b1' } }, refreshUser }
    render(<OperationsSync />)
    act(() => sock.handlers['tenant:operations-updated']({ restaurant: 'r1', branchId: 'b2' }))
    act(() => sock.handlers['tenant:operations-updated']({ restaurant: 'r1', branchId: 'b1' }))
    act(() => sock.handlers['tenant:operations-updated']({ restaurant: 'r1', branchId: null }))
    expect(refreshUser).toHaveBeenCalledTimes(3)
  })

  test.each([
    ['guest', { user: null }],
    ['customer', { user: { role: 'customer', tenant: { _id: 'r1' } } }],
    ['super admin', { user: { role: 'superadmin' } }],
  ])('%s: no socket is opened', (_l, value) => {
    auth.value = { ...value, refreshUser: vi.fn() }
    render(<OperationsSync />)
    expect(getSocket).not.toHaveBeenCalled()
  })
})


describe('OperationsSync — a role switched off signs that role out', () => {
  const staff = (role, ops) => ({ role, tenant: { _id: 'r1', ...(ops ? { operations: ops } : {}) } })

  test('event naming my role: toast + logout at once, no refetch', () => {
    const logout = vi.fn(); const refreshUser = vi.fn()
    auth.value = { user: staff('chef'), refreshUser, logout }
    render(<OperationsSync />)
    act(() => sock.handlers['tenant:operations-updated']({ restaurant: 'r1', branchId: null, rolesRemoved: ['chef'] }))
    expect(logout).toHaveBeenCalledTimes(1)
    expect(refreshUser).not.toHaveBeenCalled()
    expect(toastErr).toHaveBeenCalled()
    expect(String(toastErr.mock.calls[0][0])).toMatch(/signed out/)
  })

  test('event naming another role: I just refetch and stay signed in', () => {
    const logout = vi.fn(); const refreshUser = vi.fn()
    auth.value = { user: staff('captain'), refreshUser, logout }
    render(<OperationsSync />)
    act(() => sock.handlers['tenant:operations-updated']({ restaurant: 'r1', branchId: null, rolesRemoved: ['chef'] }))
    expect(logout).not.toHaveBeenCalled()
    expect(refreshUser).toHaveBeenCalledTimes(1)
  })

  test('a per-branch removal does not sign out from the event alone (the refreshed profile decides)', () => {
    const logout = vi.fn(); const refreshUser = vi.fn()
    auth.value = { user: staff('chef'), refreshUser, logout }
    render(<OperationsSync />)
    act(() => sock.handlers['tenant:operations-updated']({ restaurant: 'r1', branchId: 'b2', rolesRemoved: ['chef'] }))
    expect(logout).not.toHaveBeenCalled()
    expect(refreshUser).toHaveBeenCalledTimes(1)
  })

  test('a removal for another restaurant is ignored', () => {
    const logout = vi.fn(); const refreshUser = vi.fn()
    auth.value = { user: staff('chef'), refreshUser, logout }
    render(<OperationsSync />)
    act(() => sock.handlers['tenant:operations-updated']({ restaurant: 'other', rolesRemoved: ['chef'] }))
    expect(logout).not.toHaveBeenCalled()
    expect(refreshUser).not.toHaveBeenCalled()
  })

  test('profile says my role is off (missed event / reload): signed out on mount', () => {
    const logout = vi.fn()
    auth.value = { user: staff('waiter', { roles: { waiter: false, captain: true, chef: true } }), refreshUser: vi.fn(), logout }
    render(<OperationsSync />)
    expect(logout).toHaveBeenCalledTimes(1)
  })

  test('profile says my role is on: no sign-out; admin is never signed out by this', () => {
    const logout = vi.fn()
    auth.value = { user: staff('waiter', { roles: { waiter: true, captain: false, chef: false } }), refreshUser: vi.fn(), logout }
    const { unmount } = render(<OperationsSync />)
    unmount()
    auth.value = { user: staff('admin', { roles: { waiter: false, captain: false, chef: false } }), refreshUser: vi.fn(), logout }
    render(<OperationsSync />)
    expect(logout).not.toHaveBeenCalled()
  })

  test('a server 403 ROLE_NOT_IN_USE (window event) re-reads the profile', () => {
    const refreshUser = vi.fn()
    auth.value = { user: staff('chef'), refreshUser, logout: vi.fn() }
    render(<OperationsSync />)
    act(() => { window.dispatchEvent(new CustomEvent('bd:role-not-in-use')) })
    expect(refreshUser).toHaveBeenCalledTimes(1)
  })
})
