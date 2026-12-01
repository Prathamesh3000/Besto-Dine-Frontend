import { describe, test, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('react-hot-toast', () => ({ default: toast, toast }))
vi.mock('@/utils/followupConsentApi', () => ({ getMyOffers: vi.fn() }))

import { getMyOffers } from '@/utils/followupConsentApi'
import MyOffers from '@/Pages/Loggedin/MyOffers'
import { termLines } from '@/Pages/Loggedin/myOffersUtils'

const offer = (over = {}) => ({
  voucherId: 'v1', code: 'ABCD2345', title: 'Free dessert', description: 'On any main course',
  validFrom: '2026-12-01', validTo: '2026-12-31', terms: { minGuests: 2, daysOfWeek: [5, 6], note: 'Dine in only' },
  restaurantName: 'Cafe Uno', ...over,
})
const renderPage = () => render(<MemoryRouter><MyOffers /></MemoryRouter>)

beforeEach(() => { vi.clearAllMocks() })

describe('MyOffers', () => {
  test('shows each code big, title, description, validity, terms in words and restaurant; no phone', async () => {
    getMyOffers.mockResolvedValue({ success: true, offers: [offer(), offer({ voucherId: 'v2', code: 'WXYZ6789', title: 'Free drink', terms: { minGuests: 0, daysOfWeek: [], note: '' } })] })
    renderPage()
    expect(await screen.findByText('Free dessert')).toBeInTheDocument()
    expect(screen.getByText('ABCD-2345')).toBeInTheDocument()
    expect(screen.getAllByText('Show this code to our staff')).toHaveLength(2)
    expect(screen.getAllByText('On any main course')).toHaveLength(2)
    expect(screen.getAllByText('Cafe Uno')).toHaveLength(2)
    expect(screen.getAllByText(/1 Dec to 31 Dec 2026/)[0]).toBeInTheDocument()
    expect(screen.getByText('At least 2 guests')).toBeInTheDocument()
    expect(screen.getByText('Valid on Friday, Saturday')).toBeInTheDocument()
    expect(screen.getByText('Dine in only')).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/deliver/i)
  })

  test('copy button writes the code to the clipboard', async () => {
    getMyOffers.mockResolvedValue({ success: true, offers: [offer()] })
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Free dessert')
    const spy = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue()
    await user.click(screen.getByRole('button', { name: /Copy code/ }))
    expect(spy).toHaveBeenCalledWith('ABCD-2345')
    expect(await screen.findByRole('button', { name: /Copied/ })).toBeInTheDocument()
  })

  test('empty state', async () => {
    getMyOffers.mockResolvedValue({ success: true, offers: [] })
    renderPage()
    expect(await screen.findByText('No offers right now')).toBeInTheDocument()
  })

  test('error state with retry', async () => {
    getMyOffers.mockRejectedValueOnce(new Error('x')).mockResolvedValueOnce({ success: true, offers: [offer()] })
    renderPage()
    expect(await screen.findByRole('alert')).toHaveTextContent('could not load')
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Free dessert')).toBeInTheDocument()
  })

  test('termLines handles all days and empty terms', () => {
    expect(termLines({ minGuests: 1, daysOfWeek: [0, 1, 2, 3, 4, 5, 6] })).toEqual(['At least 1 guest'])
    expect(termLines(undefined)).toEqual([])
  })
})
