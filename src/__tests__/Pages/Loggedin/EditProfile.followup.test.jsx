/**
 * Loggedin/EditProfile - "Offers from this restaurant" (per-restaurant
 * follow-up consent). Separate from the global dob / anniversary fields.
 */
import { describe, test, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k) => k }) }))
vi.mock('@/Context/AuthContext', () => ({ useAuth: () => ({ user: { name: 'Asha', mobile: '9876543210' }, updateProfile: vi.fn() }) }))
vi.mock('@/utils/api', () => ({ default: { get: vi.fn(), post: vi.fn() } }))
let slug = 'cafe-uno'
vi.mock('@/utils/tenant', () => ({ getActiveTenantSlug: () => slug }))
vi.mock('@/utils/followupConsentApi', () => ({ getMyFollowup: vi.fn(), updateMyFollowup: vi.fn() }))
vi.mock('react-hot-toast', () => {
  const toast = Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() })
  return { default: toast, toast }
})

import toast from 'react-hot-toast'
import { getMyFollowup, updateMyFollowup } from '@/utils/followupConsentApi'
import EditProfile from '@/Pages/Loggedin/EditProfile'

const TEXT = 'Send me offers from Cafe Uno on WhatsApp. Reply STOP to opt out.'
const me = (over = {}) => ({
  success: true, restaurant: { name: 'Cafe Uno' },
  consent: { status: 'none', since: null }, birthday: null, anniversary: null,
  consentText: { version: 'v1', text: TEXT }, ...over,
})

function renderPage() {
  render(<MemoryRouter><EditProfile /></MemoryRouter>)
  return userEvent.setup()
}

beforeEach(() => {
  vi.clearAllMocks()
  slug = 'cafe-uno'
  updateMyFollowup.mockResolvedValue({ success: true })
})

describe('EditProfile - offers from this restaurant', () => {
  test('shows the section with an unticked opt-in and disabled date pickers when not opted in', async () => {
    getMyFollowup.mockResolvedValue(me())
    renderPage()
    expect(await screen.findByText('Offers from this restaurant')).toBeInTheDocument()
    expect(screen.getByRole('switch', { name: TEXT })).not.toBeChecked()
    expect(screen.getByLabelText('Birthday month')).toBeDisabled()
    expect(screen.getByLabelText('Anniversary day')).toBeDisabled()
    // the global profile fields are untouched
    expect(document.getElementById('dob')).toBeInTheDocument()
    expect(document.getElementById('anniversary')).toBeInTheDocument()
  })

  test('opting in enables the pickers; save sends granted, the server version and the month and day', async () => {
    getMyFollowup.mockResolvedValue(me())
    const user = renderPage()
    await user.click(await screen.findByRole('switch'))
    await user.selectOptions(screen.getByLabelText('Birthday month'), '3')
    await user.selectOptions(screen.getByLabelText('Birthday day'), '14')
    await user.click(screen.getByRole('button', { name: 'Save offer preferences' }))
    await waitFor(() => expect(updateMyFollowup).toHaveBeenCalledTimes(1))
    expect(updateMyFollowup).toHaveBeenCalledWith({ granted: true, version: 'v1', birthday: { month: 3, day: 14 }, anniversary: null })
    await waitFor(() => expect(toast.success).toHaveBeenCalled())
  })

  test('opted-in customer sees saved values and can opt out (only granted:false is sent)', async () => {
    getMyFollowup.mockResolvedValue(me({ consent: { status: 'granted', since: '2026-11-01T00:00:00Z' }, birthday: { month: 3, day: 14 }, anniversary: { month: 11, day: 2 } }))
    const user = renderPage()
    const sw = await screen.findByRole('switch')
    expect(sw).toBeChecked()
    expect(screen.getByLabelText('Birthday month')).toHaveValue('3')
    expect(screen.getByLabelText('Birthday day')).toHaveValue('14')
    expect(screen.getByLabelText('Anniversary month')).toHaveValue('11')
    await user.click(sw)
    expect(screen.getByLabelText('Birthday month')).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Save offer preferences' }))
    await waitFor(() => expect(updateMyFollowup).toHaveBeenCalledWith({ granted: false }))
  })

  test('a month without a day is rejected before any request', async () => {
    getMyFollowup.mockResolvedValue(me({ consent: { status: 'granted', since: null } }))
    const user = renderPage()
    await screen.findByRole('switch')
    await user.selectOptions(screen.getByLabelText('Birthday month'), '5')
    await user.click(screen.getByRole('button', { name: 'Save offer preferences' }))
    expect(updateMyFollowup).not.toHaveBeenCalled()
    expect(toast.error).toHaveBeenCalled()
  })

  test('hidden when there is no active restaurant slug', async () => {
    slug = ''
    getMyFollowup.mockResolvedValue(me())
    renderPage()
    await new Promise((r) => setTimeout(r, 20))
    expect(getMyFollowup).not.toHaveBeenCalled()
    expect(screen.queryByText('Offers from this restaurant')).not.toBeInTheDocument()
  })

  test('hidden when /followup/me fails', async () => {
    getMyFollowup.mockRejectedValue(new Error('down'))
    renderPage()
    await waitFor(() => expect(getMyFollowup).toHaveBeenCalled())
    await new Promise((r) => setTimeout(r, 20))
    expect(screen.queryByText('Offers from this restaurant')).not.toBeInTheDocument()
  })
})
