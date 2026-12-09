import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest'
import React from 'react'
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react'

const mocks = vi.hoisted(() => ({
  followupAPI: { listOutbox: vi.fn(), openLink: vi.fn(), markSent: vi.fn(), cancelOutbox: vi.fn(), requeueOutbox: vi.fn(), usage: vi.fn(), getConfig: vi.fn(), listOffers: vi.fn() },
}))
vi.mock('@/utils/api', () => ({ default: { get: vi.fn() }, followupAPI: mocks.followupAPI }))

import LogTab from '@/Pages/Admin/Followup/LogTab'
const { followupAPI } = mocks

const row = (id, over = {}) => ({
  id, offerId: 'o1', offerTitle: 'Diwali 20% off', key: `k${id}`, name: `Cust ${id}`, phone: '+91 ******1234', channel: 'whatsapp_link',
  kind: 'send', reminderNumber: 0, status: 'ready', skipReason: null, createdAt: '2026-11-30T10:00:00Z', openedAt: null, sentAt: null, ...over,
})
const list = (items) => ({ data: { success: true, items, total: items.length, page: 1, limit: 25 } })
const err409 = (code, extra = {}) => ({ response: { status: 409, data: { success: false, code, message: 'raw server text', ...extra } } })
const cfg = (open, extra = {}) => ({ data: { success: true, config: {}, window: { open, nextOpenAt: '2026-12-02T03:30:00Z', opensAtLabel: '9:00 AM tomorrow', timezone: 'Asia/Kolkata' }, ...extra } })

let openSpy
beforeEach(() => {
  vi.clearAllMocks()
  openSpy = vi.spyOn(window, 'open').mockImplementation(() => null)
  followupAPI.listOutbox.mockResolvedValue(list([row(1), row(2, { status: 'opened', openedAt: '2026-11-30T11:00:00Z' }), row(3, { status: 'sent', kind: 'reminder', reminderNumber: 2, sentAt: '2026-11-30T12:00:00Z' })]))
  followupAPI.getConfig.mockResolvedValue(cfg(true))
  followupAPI.usage.mockResolvedValue({ data: { success: true, usage: { day: '2026-12-01', waLinkOpened: 7, dailyCap: 200, remaining: 193, windowOpen: true } } })
  followupAPI.listOffers.mockResolvedValue({ data: { success: true, offers: [{ _id: 'o1', title: 'Diwali 20% off' }] } })
})
afterEach(() => { openSpy.mockRestore(); vi.restoreAllMocks() })

describe('LogTab', () => {
  test('renders rows with masked phone, offer, kind and status', async () => {
    render(<LogTab />)
    expect(await screen.findByText('Cust 1')).toBeInTheDocument()
    expect(screen.getAllByText('+91 ******1234')).toHaveLength(3)
    expect(screen.getAllByText('Diwali 20% off').length).toBeGreaterThan(0)
    expect(screen.getByText('Reminder 2')).toBeInTheDocument()
    expect(screen.getByTestId('status-1')).toHaveTextContent('Queued')
    expect(screen.getByTestId('status-3')).toHaveTextContent('Marked sent')
    expect(screen.getByText(/Opening a link does not send anything/)).toBeInTheDocument()
  })

  test('usage strip: open and closed', async () => {
    const { unmount } = render(<LogTab />)
    const strip = await screen.findByTestId('usage-strip')
    await waitFor(() => expect(strip).toHaveTextContent('Messages can go out now'))
    await waitFor(() => expect(strip).toHaveTextContent('Opened today: 7 of 200'))
    unmount()
    followupAPI.getConfig.mockResolvedValue(cfg(false))
    render(<LogTab />)
    await waitFor(() => expect(screen.getByTestId('usage-strip')).toHaveTextContent('Opens at 9:00 AM tomorrow (Asia/Kolkata)'))
  })

  test('the real server label already names the time zone: it is shown once', async () => {
    followupAPI.getConfig.mockResolvedValue({ data: { success: true, config: { dailyCap: 200 }, window: { open: false, nextOpenAt: '2026-12-02T03:30:00.000Z', opensAtLabel: '09:00 (Asia/Kolkata)', timezone: 'Asia/Kolkata' }, usage: { waLinkOpened: 1, dailyCap: 200 } } })
    followupAPI.usage.mockResolvedValue({ data: { success: true, usage: { waLinkOpened: 1, dailyCap: 200, windowOpen: false } } })
    render(<LogTab />)
    await waitFor(() => expect(screen.getByTestId('usage-strip')).toHaveTextContent('Opens at 09:00 (Asia/Kolkata)'))
    expect(screen.getByTestId('usage-strip').textContent).not.toMatch(/Asia\/Kolkata\).*Asia\/Kolkata/)
  })

  test('filters call listOutbox with params', async () => {
    render(<LogTab />)
    await screen.findByText('Cust 1')
    expect(followupAPI.listOutbox.mock.calls[0][0]).toEqual({ page: 1, limit: 25 })
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'opened' } })
    await waitFor(() => expect(followupAPI.listOutbox.mock.calls.at(-1)[0]).toMatchObject({ status: 'opened', page: 1 }))
    fireEvent.change(await screen.findByLabelText('Kind'), { target: { value: 'reminder' } })
    await waitFor(() => expect(followupAPI.listOutbox.mock.calls.at(-1)[0]).toMatchObject({ status: 'opened', kind: 'reminder' }))
    await waitFor(() => expect(screen.getByRole('option', { name: 'Diwali 20% off' })).toBeInTheDocument())
    fireEvent.change(screen.getByLabelText('Offer'), { target: { value: 'o1' } })
    await waitFor(() => expect(followupAPI.listOutbox.mock.calls.at(-1)[0]).toMatchObject({ offerId: 'o1' }))
  })

  test('Open WhatsApp calls openLink then window.open and the row becomes Opened', async () => {
    followupAPI.openLink.mockResolvedValue({ data: { success: true, url: 'https://wa.me/919876543210?text=hi', item: row(1, { status: 'opened', openedAt: '2026-11-30T11:30:00Z' }) } })
    render(<LogTab />)
    await screen.findByText('Cust 1')
    fireEvent.click(within(screen.getByTestId('row-1')).getByRole('button', { name: 'Open WhatsApp' }))
    await waitFor(() => expect(openSpy).toHaveBeenCalledWith('https://wa.me/919876543210?text=hi', '_blank', 'noopener,noreferrer'))
    expect(followupAPI.openLink).toHaveBeenCalledWith(1)
    await waitFor(() => expect(screen.getByTestId('status-1')).toHaveTextContent('Opened'))
    expect(within(screen.getByTestId('row-1')).getByRole('button', { name: 'Mark sent' })).toBeInTheDocument()
    // the url / phone is never rendered in the page
    expect(screen.queryByText(/wa\.me/)).toBeNull()
  })

  test('409 OUTSIDE_QUIET_HOURS shows the opening time and does not open a window', async () => {
    followupAPI.openLink.mockRejectedValue(err409('OUTSIDE_QUIET_HOURS', { nextOpenAt: '2026-12-02T03:30:00Z', opensAtLabel: '9:00 AM tomorrow' }))
    render(<LogTab />)
    await screen.findByText('Cust 1')
    fireEvent.click(within(screen.getByTestId('row-1')).getByRole('button', { name: 'Open WhatsApp' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Messages can go out from 9:00 AM tomorrow')
    expect(openSpy).not.toHaveBeenCalled()
    expect(screen.getByTestId('status-1')).toHaveTextContent('Queued')
  })

  test.each([
    ['DAILY_CAP', /daily limit/i],
    ['CONTACT_CAP_DAY', /already got a message today/i],
    ['CONTACT_CAP_MONTH', /monthly message limit/i],
    ['NO_CONSENT', /not agreed to receive offers/i],
    ['SUPPRESSED', /This customer opted out/],
    ['OFFER_INACTIVE', /offer is not active/i],
    ['VOUCHER_CLOSED', /code was already used/i],
    ['FOLLOWUP_UNAVAILABLE', /not available/i],
  ])('409 %s shows friendly text', async (code, re) => {
    followupAPI.openLink.mockRejectedValue(err409(code))
    render(<LogTab />)
    await screen.findByText('Cust 1')
    fireEvent.click(within(screen.getByTestId('row-1')).getByRole('button', { name: 'Open WhatsApp' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(re)
    expect(openSpy).not.toHaveBeenCalled()
  })

  test('Mark sent updates the row', async () => {
    followupAPI.markSent.mockResolvedValue({ data: { success: true, item: row(2, { status: 'sent', sentAt: '2026-11-30T12:30:00Z' }) } })
    render(<LogTab />)
    await screen.findByText('Cust 2')
    fireEvent.click(within(screen.getByTestId('row-2')).getByRole('button', { name: 'Mark sent' }))
    await waitFor(() => expect(screen.getByTestId('status-2')).toHaveTextContent('Marked sent'))
    expect(followupAPI.markSent).toHaveBeenCalledWith(2)
    expect(within(screen.getByTestId('row-2')).queryByRole('button', { name: 'Mark sent' })).toBeNull()
  })

  test('Cancel asks for confirmation; declining does nothing, accepting cancels', async () => {
    followupAPI.cancelOutbox.mockResolvedValue({ data: { success: true, item: row(1, { status: 'cancelled' }) } })
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    render(<LogTab />)
    await screen.findByText('Cust 1')
    const btn = () => within(screen.getByTestId('row-1')).getByRole('button', { name: 'Cancel' })
    fireEvent.click(btn())
    expect(followupAPI.cancelOutbox).not.toHaveBeenCalled()
    fireEvent.click(btn())
    await waitFor(() => expect(followupAPI.cancelOutbox).toHaveBeenCalledWith(1))
    await waitFor(() => expect(screen.getByTestId('status-1')).toHaveTextContent('Cancelled'))
    confirmSpy.mockRestore()
  })

  test('sent rows have no actions', async () => {
    render(<LogTab />)
    await screen.findByText('Cust 3')
    expect(within(screen.getByTestId('row-3')).queryByRole('button')).toBeNull()
  })
})

describe('LogTab honest labels and re-queue', () => {
  const cancelledList = () => list([row(1), row(4, { status: 'cancelled' }), row(5, { status: 'sent', sentAt: '2026-11-30T12:00:00Z' })])
  const msg = 'This puts the message back in the queue with the same code. We check again that the customer still agrees to receive offers.'

  test('filter options, chips and column header say Marked sent, never Sent', async () => {
    render(<LogTab />)
    await screen.findByText('Cust 1')
    const opts = within(screen.getByLabelText('Status')).getAllByRole('option').map(o => o.textContent)
    expect(opts).toEqual(['All statuses', 'Queued for test sending', 'Queued', 'Sending', 'Opened', 'Sent or marked sent', 'Delivered', 'Read', 'Cancelled', 'Skipped', 'Failed'])
    expect(screen.getByTestId('status-3').textContent).toBe('Marked sent')
    expect(screen.getByRole('columnheader', { name: 'Marked sent' })).toBeInTheDocument()
    expect(screen.queryByRole('columnheader', { name: 'Sent' })).toBeNull()
  })

  test('no rendered text contains "deliver" in any status', async () => {
    followupAPI.listOutbox.mockResolvedValue(list(['ready', 'opened', 'sent', 'cancelled', 'skipped', 'failed'].map((s, i) => row(i + 1, { status: s }))))
    const { container } = render(<LogTab />)
    await screen.findByText('Cust 1')
    // Only the status filter may offer 'Delivered' (real WhatsApp receipts); no wa.me row text may.
    const tableText = container.querySelector('table').textContent
    expect(tableText).not.toMatch(/deliver/i)
    expect(tableText).not.toMatch(/delivery/i)
    expect(container.textContent.replace(tableText, '')).not.toMatch(/delivery/i)
  })

  test('Re-queue shows only on cancelled rows with a named label', async () => {
    followupAPI.listOutbox.mockResolvedValue(cancelledList())
    render(<LogTab />)
    await screen.findByText('Cust 4')
    expect(screen.getAllByRole('button', { name: /Re-queue/ })).toHaveLength(1)
    expect(within(screen.getByTestId('row-4')).getByRole('button', { name: 'Re-queue message to Cust 4' })).toBeInTheDocument()
    expect(within(screen.getByTestId('row-1')).queryByRole('button', { name: /Re-queue/ })).toBeNull()
  })

  test('Re-queue asks first; declining does nothing; accepting calls the API, patches the row and toasts', async () => {
    followupAPI.listOutbox.mockResolvedValue(cancelledList())
    followupAPI.requeueOutbox.mockResolvedValue({ data: { success: true, item: row(4, { status: 'ready' }) } })
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    render(<LogTab />)
    await screen.findByText('Cust 4')
    const btn = () => screen.getByRole('button', { name: 'Re-queue message to Cust 4' })
    fireEvent.click(btn())
    expect(confirmSpy).toHaveBeenCalledWith(msg)
    expect(followupAPI.requeueOutbox).not.toHaveBeenCalled()
    fireEvent.click(btn())
    await waitFor(() => expect(followupAPI.requeueOutbox).toHaveBeenCalledWith(4))
    await waitFor(() => expect(screen.getByTestId('status-4')).toHaveTextContent('Queued'))
    expect(screen.getByText('Back in the queue')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Re-queue/ })).toBeNull()
    confirmSpy.mockRestore()
  })

  test.each([
    ['NOT_CANCELLED', /not cancelled/i],
    ['NO_CONSENT', 'This customer has not agreed to receive offers'],
    ['SUPPRESSED', 'This customer opted out'],
    ['OFFER_INACTIVE', 'This offer is not active any more'],
    ['VOUCHER_CLOSED', 'This code was already used'],
    ['FOLLOWUP_UNAVAILABLE', /not available/i],
  ])('Re-queue %s shows a friendly message and refreshes the list', async (code, expected) => {
    followupAPI.listOutbox.mockResolvedValue(cancelledList())
    followupAPI.requeueOutbox.mockRejectedValue(err409(code, { code: code }))
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<LogTab />)
    await screen.findByText('Cust 4')
    const before = followupAPI.listOutbox.mock.calls.length
    fireEvent.click(screen.getByRole('button', { name: 'Re-queue message to Cust 4' }))
    const alert = await screen.findByRole('alert')
    if (expected instanceof RegExp) expect(alert).toHaveTextContent(expected)
    else expect(alert.textContent).toBe(expected)
    expect(alert.textContent).not.toMatch(/raw server text/)
    await waitFor(() => expect(followupAPI.listOutbox.mock.calls.length).toBeGreaterThan(before))
  })

  test('Re-queue 403 is also friendly', async () => {
    followupAPI.listOutbox.mockResolvedValue(cancelledList())
    followupAPI.requeueOutbox.mockRejectedValue({ response: { status: 403, data: { success: false, code: 'FOLLOWUP_UNAVAILABLE', message: 'raw' } } })
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<LogTab />)
    await screen.findByText('Cust 4')
    fireEvent.click(screen.getByRole('button', { name: 'Re-queue message to Cust 4' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/not available/i)
  })
})

describe('LogTab real WhatsApp rows', () => {
  const waRow = (id, status, over = {}) => row(id, { channel: 'whatsapp', status, providerStatusAt: '2026-12-01T12:00:00Z', ...over })

  test('labels per channel: whatsapp sent/delivered/read/failed, wa.me and mock never say Delivered', async () => {
    followupAPI.listOutbox.mockResolvedValue(list([
      waRow(1, 'sent'), waRow(2, 'delivered'), waRow(3, 'read'), waRow(4, 'failed', { lastError: 'Number not on WhatsApp', errorCode: '131026' }),
      waRow(5, 'pending'), waRow(6, 'claimed'), waRow(7, 'failed', { errorCode: '131047' }),
      row(8, { status: 'sent' }), row(9, { status: 'sent', channel: 'mock' }),
      row(10, { status: 'delivered' }), row(11, { status: 'delivered', channel: 'mock' }),
    ]))
    render(<LogTab />)
    await screen.findByText('Cust 1')
    const t = (id) => screen.getByTestId(`status-${id}`).textContent
    expect([1, 2, 3, 4, 5, 6].map(t)).toEqual(['Sent', 'Delivered', 'Read', 'Failed', 'Queued', 'Sending'])
    expect(screen.getByTestId('detail-4')).toHaveTextContent('Number not on WhatsApp')
    expect(screen.getByTestId('detail-7')).toHaveTextContent('WhatsApp error 131047')
    expect(screen.getByTestId('channel-1')).toHaveTextContent('WhatsApp')
    expect(screen.getByTestId('channel-1').textContent).toBe('WhatsApp')
    expect(t(8)).toBe('Marked sent')
    expect(t(9)).toBe('Sent (test)')
    for (const id of [8, 9, 10, 11]) expect(screen.getByTestId(`row-${id}`).textContent).not.toMatch(/deliver|read/i)
  })

  test('whatsapp rows hide Open and Mark sent, keep Cancel while queued, show the last status time', async () => {
    followupAPI.listOutbox.mockResolvedValue(list([waRow(1, 'ready'), waRow(2, 'opened'), waRow(3, 'delivered'), row(4, { status: 'opened' })]))
    render(<LogTab />)
    await screen.findByText('Cust 1')
    for (const id of [1, 2]) {
      const r = within(screen.getByTestId(`row-${id}`))
      expect(r.queryByRole('button', { name: 'Open WhatsApp' })).toBeNull()
      expect(r.queryByRole('button', { name: 'Mark sent' })).toBeNull()
    }
    expect(within(screen.getByTestId('row-1')).getByRole('button', { name: 'Cancel' })).toBeInTheDocument()
    expect(screen.getByTestId('laststatus-3')).not.toHaveTextContent(/^-$/)
    expect(screen.getByTestId('laststatus-3').textContent).toMatch(/Dec/)
    expect(screen.getByTestId('laststatus-4')).toHaveTextContent('-')
    expect(within(screen.getByTestId('row-4')).getByRole('button', { name: 'Open WhatsApp' })).toBeInTheDocument()
  })

  test('filter has Delivered and Read and passes them through', async () => {
    render(<LogTab />)
    await screen.findByText('Cust 1')
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'delivered' } })
    await waitFor(() => expect(followupAPI.listOutbox).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'delivered' })))
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'read' } })
    await waitFor(() => expect(followupAPI.listOutbox).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'read' })))
  })

  test('whatsapp mode banner', async () => {
    followupAPI.getConfig.mockResolvedValue({ data: { success: true, config: { mode: 'whatsapp' }, window: { open: true } } })
    render(<LogTab />)
    expect(await screen.findByText(/messages go out automatically from your own WhatsApp number/)).toBeInTheDocument()
  })
})

describe('Log tab - automation rows', () => {
  test('an automation row without an offer shows the automation name instead of a blank', async () => {
    followupAPI.listOutbox.mockResolvedValue({ data: { success: true, items: [{ id: 'a1', key: 'k1', kind: 'automation', automationType: 'first_visit', offerTitle: '', name: 'Fiona', phone: '+91 ******0015', channel: 'whatsapp', status: 'sent', createdAt: '2026-12-02T07:00:00Z', sentAt: '2026-12-02T07:00:00Z' }], total: 1, page: 1, limit: 25 } })
    render(<LogTab />)
    expect(await screen.findByText('Automation: First visit')).toBeInTheDocument()
    expect(screen.getAllByText('First visit').length).toBeGreaterThan(0)
  })
})
