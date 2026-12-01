import { describe, test, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

let auth
vi.mock('@/Context/AuthContext', () => ({ useAuth: () => auth }))

import Sidebar from '@/Components/Waiter/Sidebar'

const setAuth = ({ role = 'waiter', perms = {}, features = true } = {}) => {
  auth = { user: { role, name: 'Ravi' }, isCaptain: role === 'captain', hasPermission: (k) => perms[k] === true, hasFeature: () => features, logout: vi.fn(), operations: null }
}
const renderSidebar = () => render(<MemoryRouter initialEntries={['/waiter/home']}><Sidebar isOpen onClose={() => {}} /></MemoryRouter>)

describe('Waiter Sidebar - Redeem offer link', () => {
  test('waiter with followupRedeem sees it', () => {
    setAuth({ perms: { followupRedeem: true } }); renderSidebar()
    expect(screen.getByText('Redeem offer')).toBeInTheDocument()
  })
  test('captain with followupRedeem sees it', () => {
    setAuth({ role: 'captain', perms: { followupRedeem: true } }); renderSidebar()
    expect(screen.getByText('Redeem offer')).toBeInTheDocument()
  })
  test('waiter without the permission does not', () => {
    setAuth(); renderSidebar()
    expect(screen.queryByText('Redeem offer')).not.toBeInTheDocument()
  })
  test('captain with only the admin follow-up permission does not', () => {
    setAuth({ role: 'captain', perms: { followup: true } }); renderSidebar()
    expect(screen.queryByText('Redeem offer')).not.toBeInTheDocument()
  })
  test('hidden when the plan module is off', () => {
    setAuth({ perms: { followupRedeem: true }, features: false }); renderSidebar()
    expect(screen.queryByText('Redeem offer')).not.toBeInTheDocument()
  })
  test('manager with the followup permission sees it', () => {
    setAuth({ role: 'manager', perms: { followup: true } }); renderSidebar()
    expect(screen.getByText('Redeem offer')).toBeInTheDocument()
  })
})
