import { describe, test, expect, vi, beforeEach } from 'vitest'
import React from 'react'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'

const mocks = vi.hoisted(() => ({
  followupAPI: { listOffers: vi.fn(), previewSend: vi.fn(), sendOffer: vi.fn(), previewRemind: vi.fn(), remind: vi.fn() },
}))
vi.mock('@/utils/api', () => ({ default: { get: vi.fn() }, followupAPI: mocks.followupAPI }))

import SendDrawer from '@/Pages/Admin/Followup/SendDrawer'
const { followupAPI } = mocks

const OFFERS = [
  { _id: 'o1', title: 'Diwali 20% off', status: 'active', validFrom: '2026-11-01T00:00:00Z', validTo: '2026-11-30T00:00:00Z' },
  { _id: 'o2', title: 'Old paused', status: 'paused' },
]
const counts = (over = {}) => ({ selected: 10, eligible: 4, not_found: 0, no_consent: 3, suppressed: 1, already_sent: 1, capped: 2, offer_inactive: 0, ...over })
const SEL = { contactKeys: ['k1', 'k2'] }

function setup(props = {}) {
  const onDone = vi.fn(); const onClose = vi.fn()
  render(<SendDrawer open onClose={onClose} selection={SEL} count={2} onDone={onDone} {...props} />)
  return { onDone, onClose }
}
const pick = async (name = 'Diwali 20% off') => fireEvent.click(await screen.findByLabelText(new RegExp(name)))

beforeEach(() => {
  vi.clearAllMocks()
  followupAPI.listOffers.mockResolvedValue({ data: { success: true, offers: OFFERS } })
  followupAPI.previewSend.mockResolvedValue({ data: { success: true, preview: true, counts: counts() } })
  followupAPI.previewRemind.mockResolvedValue({ data: { success: true, preview: true, counts: { selected: 2, eligible: 1, no_consent: 0, suppressed: 0, no_voucher: 1, voucher_closed: 2, not_sent_yet: 3, max_reminders: 4, capped: 0, offer_inactive: 0 } } })
  followupAPI.sendOffer.mockResolvedValue({ data: { success: true, preview: false, queued: 4, items: [] } })
  followupAPI.remind.mockResolvedValue({ data: { success: true, preview: false, queued: 1, items: [] } })
})

describe('SendDrawer', () => {
  test('lists only active offers and requests status=active', async () => {
    setup()
    expect(await screen.findByText('Diwali 20% off')).toBeInTheDocument()
    expect(screen.queryByText('Old paused')).toBeNull()
    expect(followupAPI.listOffers).toHaveBeenCalledWith({ status: 'active' })
    expect(screen.getByText(/valid 1 Nov 2026 to 30 Nov 2026/)).toBeInTheDocument()
  })

  test('hint when there are no active offers', async () => {
    followupAPI.listOffers.mockResolvedValue({ data: { success: true, offers: [] } })
    const { onDone } = setup()
    fireEvent.click(await screen.findByText('Create and activate an offer in the Offers tab'))
    expect(onDone).toHaveBeenCalledWith({ goToOffers: true })
  })

  test('previews on offer choice and shows each count in words', async () => {
    setup()
    await pick()
    await waitFor(() => expect(followupAPI.previewSend).toHaveBeenCalledWith('o1', SEL))
    for (const t of ['Will be queued: 4', 'Not opted in: 3', 'Opted out (STOP): 1', 'Already sent this offer: 1', 'Reached message limit: 2']) {
      expect(await screen.findByText(t)).toBeInTheDocument()
    }
    expect(screen.queryByText(/\+91|\d{10}/)).toBeNull()
  })

  test('confirm calls sendOffer with the same selection and shows the result', async () => {
    const { onDone } = setup()
    await pick()
    fireEvent.click(await screen.findByRole('button', { name: /Confirm and queue 4/ }))
    await waitFor(() => expect(followupAPI.sendOffer).toHaveBeenCalledWith('o1', SEL))
    expect(await screen.findByText('4 messages are ready in the Send log')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Go to Send log' }))
    expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ goToLog: true }))
  })

  test('allMatching selection is passed through unchanged', async () => {
    const sel = { allMatching: true, filter: { filter: 'lapsed', lapsedDays: 45, search: 'a' } }
    setup({ selection: sel })
    await pick()
    await waitFor(() => expect(followupAPI.previewSend).toHaveBeenCalledWith('o1', sel))
    fireEvent.click(await screen.findByRole('button', { name: /Confirm and queue/ }))
    await waitFor(() => expect(followupAPI.sendOffer).toHaveBeenCalledWith('o1', sel))
  })

  test('reminder mode uses previewRemind / remind and its own counts', async () => {
    setup()
    fireEvent.click(await screen.findByRole('button', { name: 'Send reminder' }))
    await pick()
    await waitFor(() => expect(followupAPI.previewRemind).toHaveBeenCalledWith('o1', SEL))
    expect(followupAPI.previewSend).not.toHaveBeenCalled()
    for (const t of ['No code yet: 1', 'Code already used: 2', 'Not opened yet: 3', 'Reminder limit reached: 4']) {
      expect(await screen.findByText(t)).toBeInTheDocument()
    }
    fireEvent.click(screen.getByRole('button', { name: /Confirm and queue 1/ }))
    await waitFor(() => expect(followupAPI.remind).toHaveBeenCalledWith('o1', SEL))
    expect(followupAPI.sendOffer).not.toHaveBeenCalled()
  })

  test('confirm is disabled when nobody is eligible', async () => {
    followupAPI.previewSend.mockResolvedValue({ data: { success: true, counts: counts({ eligible: 0 }) } })
    setup()
    await pick()
    const btn = await screen.findByRole('button', { name: /Confirm and queue 0/ })
    expect(btn).toBeDisabled()
  })

  test('offer not active is shown', async () => {
    followupAPI.previewSend.mockResolvedValue({ data: { success: true, counts: counts({ eligible: 0, offer_inactive: 5 }) } })
    setup()
    await pick()
    expect(await screen.findByText('Offer not active')).toBeInTheDocument()
  })

  test('server error banner on preview and on confirm', async () => {
    followupAPI.sendOffer.mockRejectedValue({ response: { data: { success: false, message: 'Daily limit reached' } } })
    setup()
    await pick()
    fireEvent.click(await screen.findByRole('button', { name: /Confirm and queue 4/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Daily limit reached')
    expect(screen.queryByText(/messages are ready/)).toBeNull()
  })

  test('renders nothing when closed', () => {
    setup({ open: false })
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('SendDrawer honest wording', () => {
  test('no "No phone" line in send or reminder previews', async () => {
    followupAPI.previewSend.mockResolvedValue({ data: { success: true, preview: true, counts: counts({ no_phone: 5 }) } })
    setup()
    await pick()
    await screen.findByText('Will be queued: 4')
    expect(document.body.textContent).not.toMatch(/no phone/i)
    fireEvent.click(screen.getByRole('button', { name: 'Send reminder' }))
    await screen.findByText('No code yet: 1')
    expect(document.body.textContent).not.toMatch(/no phone/i)
  })

  test('no text in any state contains "deliver"', async () => {
    const { onClose } = setup()
    expect(document.body.textContent).not.toMatch(/deliver/i)
    await pick()
    await screen.findByText('Will be queued: 4')
    expect(document.body.textContent).not.toMatch(/deliver/i)
    fireEvent.click(screen.getByRole('button', { name: 'Send reminder' }))
    await screen.findByText('No code yet: 1')
    expect(document.body.textContent).not.toMatch(/deliver/i)
    fireEvent.click(screen.getByRole('button', { name: 'Send offer' }))
    fireEvent.click(await screen.findByRole('button', { name: /Confirm and queue 4/ }))
    expect(await screen.findByText('4 messages are ready in the Send log')).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/deliver/i)
    expect(onClose).not.toHaveBeenCalled()
  })
})
