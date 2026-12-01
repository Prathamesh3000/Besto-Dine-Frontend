/**
 * Admin/components/CustomerDetailView - birthday and anniversary arrive as
 * display strings ("14 March" or "Not shared") and the phone may be masked.
 */
import { describe, test, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'

vi.mock('@/utils/api', () => ({ default: { get: vi.fn() } }))
vi.mock('@/Pages/Admin/components/CRMOrderDetailsModal', () => ({ default: () => null }))
vi.mock('@/Pages/Admin/components/CRMBookingDetailsModal', () => ({ default: () => null }))

import api from '@/utils/api'
import CustomerDetailView from '@/Pages/Admin/components/CustomerDetailView'

const detail = (c) => ({ data: { success: true, customer: { name: 'Asha', tag: 'Regular', email: 'a@x.in', ...c }, orders: [], bookings: [], visits: [] } })
const mount = () => render(<CustomerDetailView customer={{ id: 'c1' }} onBack={() => {}} />)

beforeEach(() => { vi.clearAllMocks() })

describe('CustomerDetailView - important dates and phone', () => {
  test('shows month and day strings as given', async () => {
    api.get.mockResolvedValue(detail({ phone: '98XXXXX210', phoneMasked: true, dob: '14 March', anniversary: '2 November' }))
    mount()
    expect(await screen.findByText('14 March')).toBeInTheDocument()
    expect(screen.getByText('2 November')).toBeInTheDocument()
    expect(screen.queryByText('N/A')).not.toBeInTheDocument()
  })

  test.each([['Not shared'], ['N/A'], [''], [undefined]])('%s renders as a muted "Not shared"', async (v) => {
    api.get.mockResolvedValue(detail({ phone: '9876543210', dob: v, anniversary: v }))
    mount()
    const els = await screen.findAllByText('Not shared')
    expect(els).toHaveLength(2)
    expect(els[0].className).toMatch(/text-gray-400/)
    expect(screen.queryByText('N/A')).not.toBeInTheDocument()
  })

  test('labels the phone as masked when the API says so', async () => {
    api.get.mockResolvedValue(detail({ phone: '98XXXXX210', phoneMasked: true, dob: 'Not shared', anniversary: 'Not shared' }))
    mount()
    expect(await screen.findByText('Phone Number (masked)')).toBeInTheDocument()
    expect(screen.getByText('98XXXXX210')).toBeInTheDocument()
  })

  test('no masked label for a full number', async () => {
    api.get.mockResolvedValue(detail({ phone: '9876543210', phoneMasked: false, dob: 'Not shared', anniversary: 'Not shared' }))
    mount()
    expect(await screen.findByText('Phone Number')).toBeInTheDocument()
    expect(screen.queryByText(/masked/)).not.toBeInTheDocument()
  })
})
