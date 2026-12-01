import { describe, test, expect, vi, beforeEach } from 'vitest'
import React from 'react'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'

let auth
vi.mock('@/Context/AuthContext', () => ({ useAuth: () => auth }))
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('react-hot-toast', () => ({ default: toast, toast }))
const dl = vi.hoisted(() => ({ downloadBlob: vi.fn() }))

const mocks = vi.hoisted(() => ({
  followupAPI: {
    listCustomers: vi.fn(), getCustomer: vi.fn(), due: vi.fn(), exportCustomers: vi.fn(), eraseContact: vi.fn(),
    getConsentText: vi.fn(), listOffers: vi.fn(), getConfig: vi.fn(), usage: vi.fn(),
  },
}))
vi.mock('@/utils/api', () => ({ default: { get: vi.fn() }, followupAPI: mocks.followupAPI }))
vi.mock('@/Pages/Admin/Followup/followupUtils', async (orig) => ({ ...(await orig()), downloadBlob: dl.downloadBlob }))

import FollowupPage from '@/Pages/Admin/Followup/FollowupPage'
import DueSoonTab from '@/Pages/Admin/Followup/DueSoonTab'
import { groupByDay, dayLabel } from '@/Pages/Admin/Followup/dueUtils'
import { exportFilename } from '@/Pages/Admin/Followup/followupUtils'

const { followupAPI } = mocks
const cust = { key: 'k1', name: 'Asha', phone: '+91 ******1001', phoneMasked: true, lastVisit: '2026-11-01T10:00:00Z', visits: 2, totalSpent: 100,
  birthday: null, anniversary: null, consent: { status: 'granted', since: '2026-10-01T00:00:00Z', source: 'staff_entry' }, canSend: true }
const listReply = (extra = {}) => ({ data: { success: true, customers: [cust], total: 1, page: 1, limit: 25, canViewFullPhone: false, ...extra } })
const setAuth = (user = { role: 'admin', isTenantOwner: true }) => { auth = { hasPermission: () => true, hasFeature: () => true, user } }
const renderPage = () => render(<MemoryRouter><FollowupPage /></MemoryRouter>)

beforeEach(() => {
  vi.clearAllMocks()
  setAuth()
  followupAPI.listCustomers.mockResolvedValue(listReply())
  followupAPI.getCustomer.mockResolvedValue({ data: { customer: { ...cust, consentHistory: [] } } })
})

describe('Customers tab - server CSV export', () => {
  test('calls the server export with the list filters (no paging), downloads with the header filename', async () => {
    const blob = new Blob(['a'])
    followupAPI.exportCustomers.mockResolvedValue({ data: blob, headers: { 'content-disposition': 'attachment; filename="customers-2026-12-01.csv"' } })
    renderPage()
    await screen.findByText('Asha')
    await userEvent.click(screen.getByRole('button', { name: /Export CSV/ }))
    await waitFor(() => expect(dl.downloadBlob).toHaveBeenCalledWith(blob, 'customers-2026-12-01.csv'))
    const p = followupAPI.exportCustomers.mock.calls[0][0]
    expect(p).toMatchObject({ filter: 'all', sort: 'lastVisit', order: 'desc' })
    expect(p.page).toBeUndefined(); expect(p.limit).toBeUndefined(); expect(p.unmask).toBeUndefined()
    expect(toast.success).toHaveBeenCalled()
  })

  test('full-phone checkbox is hidden without permission', async () => {
    renderPage()
    await screen.findByText('Asha')
    expect(screen.queryByLabelText('Include full phone numbers')).not.toBeInTheDocument()
  })

  test('full-phone checkbox shows with permission and sends unmask=1 only when ticked', async () => {
    followupAPI.listCustomers.mockResolvedValue(listReply({ canViewFullPhone: true }))
    followupAPI.exportCustomers.mockResolvedValue({ data: new Blob(['a']), headers: {} })
    renderPage()
    await screen.findByText('Asha')
    await userEvent.click(screen.getByRole('button', { name: /Export CSV/ }))
    await waitFor(() => expect(followupAPI.exportCustomers).toHaveBeenCalledTimes(1))
    expect(followupAPI.exportCustomers.mock.calls[0][0].unmask).toBeUndefined()
    await userEvent.click(screen.getByLabelText('Include full phone numbers'))
    await userEvent.click(screen.getByRole('button', { name: /Export CSV/ }))
    await waitFor(() => expect(followupAPI.exportCustomers).toHaveBeenCalledTimes(2))
    expect(followupAPI.exportCustomers.mock.calls[1][0].unmask).toBe(1)
  })

  test('shows a loading state while exporting', async () => {
    let resolve
    followupAPI.exportCustomers.mockReturnValue(new Promise(r => { resolve = r }))
    renderPage()
    await screen.findByText('Asha')
    await userEvent.click(screen.getByRole('button', { name: /Export CSV/ }))
    expect(screen.getByRole('button', { name: /Exporting/ })).toBeDisabled()
    resolve({ data: new Blob(['a']), headers: {} })
    await waitFor(() => expect(screen.getByRole('button', { name: /Export CSV/ })).toBeEnabled())
  })

  test('EXPORT_TOO_LARGE (413) shows the narrow-filters message', async () => {
    followupAPI.exportCustomers.mockRejectedValue({ response: { status: 413, data: { code: 'EXPORT_TOO_LARGE' } } })
    renderPage()
    await screen.findByText('Asha')
    await userEvent.click(screen.getByRole('button', { name: /Export CSV/ }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Too many customers to export at once. Narrow the filters.'))
    expect(dl.downloadBlob).not.toHaveBeenCalled()
  })

  test('413 returned as a blob body is still recognised', async () => {
    const body = new Blob([JSON.stringify({ code: 'EXPORT_TOO_LARGE' })])
    followupAPI.exportCustomers.mockRejectedValue({ response: { status: 413, data: body } })
    renderPage()
    await screen.findByText('Asha')
    await userEvent.click(screen.getByRole('button', { name: /Export CSV/ }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Too many customers to export at once. Narrow the filters.'))
  })

  test('other failures show a generic error', async () => {
    followupAPI.exportCustomers.mockRejectedValue({ response: { status: 500, data: {} } })
    renderPage()
    await screen.findByText('Asha')
    await userEvent.click(screen.getByRole('button', { name: /Export CSV/ }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Could not export customers. Please try again.'))
  })

  test('exportFilename parses the header and falls back to a dated name', () => {
    expect(exportFilename('attachment; filename="a b.csv"')).toBe('a b.csv')
    expect(exportFilename('attachment; filename=x.csv')).toBe('x.csv')
    expect(exportFilename(undefined)).toMatch(/^customers-\d{4}-\d{2}-\d{2}\.csv$/)
  })
})

describe('Customer drawer - erase', () => {
  const openDrawer = async () => { renderPage(); await userEvent.click(await screen.findByText('Asha')); await screen.findByRole('dialog', { name: 'Customer details' }) }

  test('owner sees the erase button; non-owner does not', async () => {
    await openDrawer()
    expect(await screen.findByRole('button', { name: "Erase this customer's data" })).toBeInTheDocument()
  })

  test('non-owner (admin pinned to a branch / manager) cannot see it', async () => {
    setAuth({ role: 'manager', isTenantOwner: false })
    await openDrawer()
    await screen.findByTestId('drawer-badge')
    expect(screen.queryByRole('button', { name: "Erase this customer's data" })).not.toBeInTheDocument()
  })

  test('reason is required (3-200 chars) before submit; explains erased and kept data', async () => {
    await openDrawer()
    await userEvent.click(await screen.findByRole('button', { name: "Erase this customer's data" }))
    const modal = screen.getByTestId('erase-modal')
    expect(within(modal).getByText(/hash-only record/)).toBeInTheDocument()
    expect(within(modal).getByText(/queued messages and unused codes/)).toBeInTheDocument()
    const submit = within(modal).getByRole('button', { name: 'Erase data' })
    expect(submit).toBeDisabled()
    await userEvent.type(within(modal).getByLabelText(/Reason/), 'ab')
    expect(submit).toBeDisabled()
    await userEvent.type(within(modal).getByLabelText(/Reason/), 'c')
    expect(submit).toBeEnabled()
  })

  test('erasing calls the API, toasts, closes the drawer and reloads the list', async () => {
    followupAPI.eraseContact.mockResolvedValue({ data: { success: true, erased: { contact: true, outboxCancelled: 1, vouchersVoided: 0 } } })
    await openDrawer()
    await userEvent.click(await screen.findByRole('button', { name: "Erase this customer's data" }))
    await userEvent.type(screen.getByLabelText(/Reason/), '  Customer asked by phone  ')
    const before = followupAPI.listCustomers.mock.calls.length
    await userEvent.click(screen.getByRole('button', { name: 'Erase data' }))
    await waitFor(() => expect(followupAPI.eraseContact).toHaveBeenCalledWith('k1', 'Customer asked by phone'))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Customer details' })).not.toBeInTheDocument())
    expect(toast.success).toHaveBeenCalledWith('Customer data erased')
    await waitFor(() => expect(followupAPI.listCustomers.mock.calls.length).toBeGreaterThan(before))
  })

  test('a 404 shows an inline message and keeps the modal open', async () => {
    followupAPI.eraseContact.mockRejectedValue({ response: { status: 404, data: {} } })
    await openDrawer()
    await userEvent.click(await screen.findByRole('button', { name: "Erase this customer's data" }))
    await userEvent.type(screen.getByLabelText(/Reason/), 'duplicate')
    await userEvent.click(screen.getByRole('button', { name: 'Erase data' }))
    expect(await screen.findByTestId('erase-error')).toHaveTextContent('already erased')
    expect(toast.success).not.toHaveBeenCalled()
  })
})

describe('Due soon tab', () => {
  const item = (key, kind, daysAway, name) => ({ key, name, kind, month: 12, day: 5, date: '2026-12-05', daysAway, phoneMasked: '+91 ******0001', marketingConsent: 'granted' })

  test('groupByDay / dayLabel', () => {
    expect(dayLabel(0)).toBe('Today'); expect(dayLabel(1)).toBe('Tomorrow'); expect(dayLabel(5)).toBe('in 5 days')
    const g = groupByDay([item('a', 'birthday', 3, 'A'), item('b', 'anniversary', 0, 'B'), item('c', 'birthday', 3, 'C')])
    expect(g.map(x => [x.label, x.items.length])).toEqual([['Today', 1], ['in 3 days', 2]])
  })

  test('is a tab after Customers, lists grouped items with masked phone and kind, and Send an offer goes to Offers', async () => {
    followupAPI.due.mockResolvedValue({ data: { success: true, windowDays: 7, total: 3, items: [
      item('a', 'birthday', 0, 'Asha'), item('b', 'anniversary', 1, 'Ben'), item('c', 'birthday', 4, 'Cara')] } })
    followupAPI.listOffers.mockResolvedValue({ data: { success: true, offers: [], total: 0 } })
    followupAPI.getConfig.mockResolvedValue({ data: { success: true, config: {} } })
    renderPage()
    const tabs = screen.getAllByRole('tab').map(t => t.textContent)
    expect(tabs.indexOf('Due soon')).toBe(tabs.indexOf('Customers') + 1)
    await userEvent.click(screen.getByRole('tab', { name: 'Due soon' }))
    expect(await screen.findByText('Asha')).toBeInTheDocument()
    expect(followupAPI.due).toHaveBeenCalledWith(7)
    expect(within(screen.getByTestId('due-group-0')).getByText('Today')).toBeInTheDocument()
    expect(within(screen.getByTestId('due-group-1')).getByText('Tomorrow')).toBeInTheDocument()
    expect(within(screen.getByTestId('due-group-4')).getByText('in 4 days')).toBeInTheDocument()
    expect(within(screen.getByTestId('due-group-1')).getByText(/Anniversary/)).toBeInTheDocument()
    expect(screen.getAllByText(/\+91 \*{6}0001/).length).toBe(3)
    await userEvent.click(within(screen.getByTestId('due-group-0')).getByRole('button', { name: 'Send an offer' }))
    expect(screen.getByRole('tab', { name: 'Offers' })).toHaveAttribute('aria-selected', 'true')
  })

  test('window selector refetches with 14 and 30', async () => {
    followupAPI.due.mockResolvedValue({ data: { success: true, items: [], total: 0 } })
    render(<DueSoonTab />)
    await screen.findByTestId('due-empty')
    await userEvent.click(screen.getByRole('button', { name: 'Next 14 days' }))
    await waitFor(() => expect(followupAPI.due).toHaveBeenLastCalledWith(14))
    await userEvent.click(screen.getByRole('button', { name: 'Next 30 days' }))
    await waitFor(() => expect(followupAPI.due).toHaveBeenLastCalledWith(30))
  })

  test('empty state explains who appears; error state alerts', async () => {
    followupAPI.due.mockResolvedValueOnce({ data: { success: true, items: [], total: 0 } })
    const { unmount } = render(<DueSoonTab />)
    expect(await screen.findByTestId('due-empty')).toHaveTextContent(/agreed to offers and shared a date/)
    unmount()
    followupAPI.due.mockRejectedValueOnce({ response: { data: { message: 'Nope' } } })
    render(<DueSoonTab />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Nope')
  })
})
