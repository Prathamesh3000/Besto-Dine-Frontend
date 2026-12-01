import { describe, test, expect, vi, beforeEach } from 'vitest'
import React from 'react'
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react'

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('react-hot-toast', () => ({ default: toast, toast }))
const mocks = vi.hoisted(() => ({
  followupAPI: { listOffers: vi.fn(), createOffer: vi.fn(), updateOffer: vi.fn(), setOfferStatus: vi.fn() },
}))
vi.mock('@/utils/api', () => ({ default: { get: vi.fn() }, followupAPI: mocks.followupAPI }))

import OffersTab from '@/Pages/Admin/Followup/OffersTab'
import { termsSummary, formatValidity } from '@/Pages/Admin/Followup/offerUtils'

const { followupAPI } = mocks
const mk = (id, over = {}) => ({
  id, title: `Offer ${id}`, description: 'd', occasion: 'anniversary', validFrom: '2026-12-01', validTo: '2026-12-31',
  terms: { minGuests: 2, daysOfWeek: [5, 6, 0], note: '' }, status: 'active', state: 'live', createdAt: '2026-11-30T00:00:00Z',
  counts: { queued: 10, opened: 4, markedSent: 6, redeemed: 2 }, ...over,
})
const LIVE = mk('o1')
const DRAFT = mk('o2', { status: 'draft', state: 'draft', occasion: 'birthday', terms: { minGuests: 0, daysOfWeek: [], note: '' } })
const PAUSED = mk('o3', { status: 'paused', state: 'paused' })
const ARCH = mk('o4', { status: 'archived', state: 'archived' })
const reply = (offers) => ({ data: { success: true, offers, total: offers.length, page: 1, limit: 100 } })

beforeEach(() => {
  vi.clearAllMocks()
  followupAPI.listOffers.mockResolvedValue(reply([LIVE, DRAFT, PAUSED, ARCH]))
  followupAPI.setOfferStatus.mockResolvedValue({ data: { success: true, offer: LIVE } })
})

const fillValid = () => {
  fireEvent.change(screen.getByLabelText(/^Title/), { target: { value: 'Dessert for couples' } })
  fireEvent.change(screen.getByLabelText(/Valid from/), { target: { value: '2999-01-01' } })
  fireEvent.change(screen.getByLabelText(/Valid to/), { target: { value: '2999-01-31' } })
}
const openNew = async () => {
  render(<OffersTab />)
  await screen.findByText('Offer o1')
  fireEvent.click(screen.getByRole('button', { name: /New offer/ }))
}

describe('Offers tab - list', () => {
  test('test-mode sends show as "Sent (test)" only when there are some, never as delivered', async () => {
    followupAPI.listOffers.mockResolvedValue(reply([mk('o1', { counts: { queued: 3, opened: 0, markedSent: 0, sent: 2, redeemed: 0 } }), mk('o2')]))
    render(<OffersTab />)
    await screen.findByText('Offer o1')
    expect(within(screen.getByTestId('offer-o1')).getByText('Sent (test)')).toBeInTheDocument()
    expect(within(screen.getByTestId('offer-o2')).queryByText('Sent (test)')).toBeNull()
    expect(document.body.textContent).not.toMatch(/deliver/i)
  })

  test('renders state chips, counts, validity and terms', async () => {
    render(<OffersTab />)
    await screen.findByText('Offer o1')
    expect(screen.getByTestId('state-o1')).toHaveTextContent('Live')
    expect(screen.getByTestId('state-o2')).toHaveTextContent('Draft')
    expect(screen.getByTestId('state-o3')).toHaveTextContent('Paused')
    expect(screen.getByTestId('state-o4')).toHaveTextContent('Archived')
    const card = within(screen.getByTestId('offer-o1'))
    expect(card.getByText('Anniversary')).toBeInTheDocument()
    expect(card.getByText('1 Dec to 31 Dec 2026')).toBeInTheDocument()
    expect(card.getByText('min 2 guests, Fri to Sun')).toBeInTheDocument()
    expect(card.getByText('10')).toBeInTheDocument()
    expect(card.getByText('4')).toBeInTheDocument()
    expect(card.getByText('2')).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/\+91|\d{10}/)
  })

  test('helpers', () => {
    expect(termsSummary({ minGuests: 0, daysOfWeek: [], note: '' })).toBe('No special terms')
    expect(termsSummary({ minGuests: 1, daysOfWeek: [1, 3], note: 'dine-in' })).toBe('min 1 guest, Mon, Wed, dine-in')
    expect(formatValidity('2026-12-01', '2027-01-05')).toBe('1 Dec 2026 to 5 Jan 2027')
  })

  test('status filter calls the API with status', async () => {
    render(<OffersTab />)
    await screen.findByText('Offer o1')
    expect(followupAPI.listOffers.mock.calls[0][0]).not.toHaveProperty('status')
    fireEvent.click(screen.getByRole('button', { name: 'Paused' }))
    await waitFor(() => expect(followupAPI.listOffers.mock.calls.at(-1)[0]).toMatchObject({ status: 'paused' }))
  })

  test('empty state explains offers and has a create button', async () => {
    followupAPI.listOffers.mockResolvedValue(reply([]))
    render(<OffersTab />)
    expect(await screen.findByTestId('offers-empty')).toHaveTextContent(/An offer is a deal/)
    fireEvent.click(screen.getByRole('button', { name: /Create your first offer/ }))
    expect(screen.getByRole('dialog', { name: 'New offer' })).toBeInTheDocument()
  })

  test('loading skeleton then error banner with retry', async () => {
    followupAPI.listOffers.mockRejectedValueOnce({ response: { data: { message: 'Boom' } } })
    render(<OffersTab />)
    expect(screen.getByTestId('offers-skeleton')).toBeInTheDocument()
    expect(await screen.findByRole('alert')).toHaveTextContent('Boom')
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByText('Offer o1')).toBeInTheDocument()
  })
})

describe('Offers tab - actions', () => {
  test('archived has no Edit, activate only on draft/paused, pause only on live', async () => {
    render(<OffersTab />)
    await screen.findByText('Offer o1')
    const c = (id) => within(screen.getByTestId(`offer-${id}`))
    expect(c('o4').queryByRole('button', { name: 'Edit' })).toBeNull()
    expect(c('o4').queryByRole('button', { name: 'Archive' })).toBeNull()
    expect(c('o1').getByRole('button', { name: 'Edit' })).toBeInTheDocument()
    expect(c('o1').queryByRole('button', { name: 'Activate' })).toBeNull()
    expect(c('o1').getByRole('button', { name: 'Pause' })).toBeInTheDocument()
    expect(c('o2').getByRole('button', { name: 'Activate' })).toBeInTheDocument()
    expect(c('o3').getByRole('button', { name: 'Activate' })).toBeInTheDocument()
  })

  test('activate and pause call setOfferStatus', async () => {
    render(<OffersTab />)
    await screen.findByText('Offer o1')
    fireEvent.click(within(screen.getByTestId('offer-o2')).getByRole('button', { name: 'Activate' }))
    await waitFor(() => expect(followupAPI.setOfferStatus).toHaveBeenCalledWith('o2', 'activate'))
    fireEvent.click(within(screen.getByTestId('offer-o1')).getByRole('button', { name: 'Pause' }))
    await waitFor(() => expect(followupAPI.setOfferStatus).toHaveBeenCalledWith('o1', 'pause'))
  })

  test('archive asks to confirm and warns codes stop working', async () => {
    render(<OffersTab />)
    await screen.findByText('Offer o1')
    fireEvent.click(within(screen.getByTestId('offer-o1')).getByRole('button', { name: 'Archive' }))
    expect(followupAPI.setOfferStatus).not.toHaveBeenCalled()
    const dlg = screen.getByRole('dialog', { name: 'Archive offer' })
    expect(dlg).toHaveTextContent(/stop working/)
    fireEvent.click(within(dlg).getByRole('button', { name: 'Archive offer' }))
    await waitFor(() => expect(followupAPI.setOfferStatus).toHaveBeenCalledWith('o1', 'archive'))
  })

  test('cancelling the archive dialog does not call the API', async () => {
    render(<OffersTab />)
    await screen.findByText('Offer o1')
    fireEvent.click(within(screen.getByTestId('offer-o1')).getByRole('button', { name: 'Archive' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }))
    expect(followupAPI.setOfferStatus).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('Offers tab - modal', () => {
  test('create sends the exact payload as a draft', async () => {
    followupAPI.createOffer.mockResolvedValue({ data: { success: true, offer: mk('n1', { status: 'draft', state: 'draft' }) } })
    await openNew()
    fillValid()
    fireEvent.change(screen.getByLabelText(/^Description/), { target: { value: 'Free sweet' } })
    fireEvent.change(screen.getByLabelText(/^Occasion/), { target: { value: 'anniversary' } })
    fireEvent.change(screen.getByLabelText(/Minimum guests/), { target: { value: '2' } })
    fireEvent.click(screen.getByLabelText('Sat'))
    fireEvent.click(screen.getByLabelText('Fri'))
    fireEvent.change(screen.getByLabelText(/Terms note/), { target: { value: 'dine-in' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save as draft' }))
    await waitFor(() => expect(followupAPI.createOffer).toHaveBeenCalledTimes(1))
    expect(followupAPI.createOffer).toHaveBeenCalledWith({
      title: 'Dessert for couples', description: 'Free sweet', occasion: 'anniversary',
      validFrom: '2999-01-01', validTo: '2999-01-31', terms: { minGuests: 2, daysOfWeek: [5, 6], note: 'dine-in' },
    })
    expect(followupAPI.setOfferStatus).not.toHaveBeenCalled()
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  test('Save and activate creates then activates', async () => {
    followupAPI.createOffer.mockResolvedValue({ data: { success: true, offer: mk('n1') } })
    await openNew()
    fillValid()
    fireEvent.click(screen.getByRole('button', { name: 'Save and activate' }))
    await waitFor(() => expect(followupAPI.setOfferStatus).toHaveBeenCalledWith('n1', 'activate'))
    expect(followupAPI.createOffer.mock.calls[0][0].terms).toEqual({ minGuests: 0, daysOfWeek: [], note: '' })
  })

  test('empty title and reversed dates block the call', async () => {
    await openNew()
    fireEvent.change(screen.getByLabelText(/Valid from/), { target: { value: '2999-02-01' } })
    fireEvent.change(screen.getByLabelText(/Valid to/), { target: { value: '2999-01-01' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save as draft' }))
    expect(await screen.findByText('Enter a title for the offer.')).toBeInTheDocument()
    expect(screen.getByText(/last day must be on or after/)).toBeInTheDocument()
    expect(followupAPI.createOffer).not.toHaveBeenCalled()
  })

  test('new offers cannot start in the past; description counter works', async () => {
    await openNew()
    fireEvent.change(screen.getByLabelText(/^Title/), { target: { value: 'x' } })
    fireEvent.change(screen.getByLabelText(/Valid from/), { target: { value: '2020-01-01' } })
    fireEvent.change(screen.getByLabelText(/Valid to/), { target: { value: '2020-01-31' } })
    fireEvent.change(screen.getByLabelText(/^Description/), { target: { value: 'abc' } })
    expect(screen.getByTestId('desc-count')).toHaveTextContent('3/500')
    fireEvent.click(screen.getByRole('button', { name: 'Save and activate' }))
    expect(await screen.findByText(/cannot end in the past/)).toBeInTheDocument()
    expect(followupAPI.createOffer).not.toHaveBeenCalled()
  })

  test('shows the server message under the form', async () => {
    followupAPI.createOffer.mockRejectedValue({ response: { data: { success: false, code: 'OFFER_INVALID', message: 'Title is too long.' } } })
    await openNew()
    fillValid()
    fireEvent.click(screen.getByRole('button', { name: 'Save as draft' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Title is too long.')
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  test('edit prefills and calls updateOffer; no past-date rule for existing offers', async () => {
    followupAPI.updateOffer.mockResolvedValue({ data: { success: true, offer: LIVE } })
    render(<OffersTab />)
    await screen.findByText('Offer o1')
    fireEvent.click(within(screen.getByTestId('offer-o1')).getByRole('button', { name: 'Edit' }))
    expect(screen.getByLabelText(/^Title/)).toHaveValue('Offer o1')
    expect(screen.getByLabelText(/Valid from/)).toHaveValue('2026-12-01')
    expect(screen.getByLabelText(/Minimum guests/)).toHaveValue(2)
    expect(screen.getByLabelText('Fri')).toBeChecked()
    expect(screen.getByLabelText('Mon')).not.toBeChecked()
    fireEvent.change(screen.getByLabelText(/^Title/), { target: { value: 'Renamed' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save as draft' }))
    await waitFor(() => expect(followupAPI.updateOffer).toHaveBeenCalledWith('o1', expect.objectContaining({ title: 'Renamed', validFrom: '2026-12-01' })))
  })
})

describe('Offers tab - honest labels', () => {
  test('card shows Queued, Opened, Marked sent and Redeemed from the new count keys', async () => {
    render(<OffersTab />)
    await screen.findByText('Offer o1')
    const card = within(screen.getByTestId('offer-o1'))
    expect(card.getByText('Queued').closest('span')).toHaveTextContent('Queued 10')
    expect(card.getByText('Opened').closest('span')).toHaveTextContent('Opened 4')
    expect(card.getByText('Marked sent').closest('span')).toHaveTextContent('Marked sent 6')
    expect(card.getByText('Redeemed').closest('span')).toHaveTextContent('Redeemed 2')
  })

  test('counts.sent is the provider (test-mode) count: shown as Sent (test), never as Queued or Marked sent', async () => {
    followupAPI.listOffers.mockResolvedValue(reply([mk('o9', { counts: { sent: 99, opened: 1, redeemed: 1 } })]))
    render(<OffersTab />)
    await screen.findByText('Offer o9')
    expect(screen.getByText('Sent (test)').closest('span')).toHaveTextContent('Sent (test) 99')
    expect(screen.getByText('Queued').closest('span')).toHaveTextContent('Queued 0')
    expect(screen.getByText('Marked sent').closest('span')).toHaveTextContent('Marked sent 0')
  })

  test('no text in any offer state contains "deliver"', async () => {
    const { container } = render(<OffersTab />)
    await screen.findByText('Offer o1')
    expect(container.textContent).not.toMatch(/deliver/i)
    fireEvent.click(screen.getByRole('button', { name: /New offer/ }))
    expect(document.body.textContent).not.toMatch(/deliver/i)
  })
})
