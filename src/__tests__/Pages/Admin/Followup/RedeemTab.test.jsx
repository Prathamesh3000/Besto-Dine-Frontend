import { describe, test, expect, vi, beforeEach } from 'vitest'
import React from 'react'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'

const mocks = vi.hoisted(() => ({ followupAPI: { lookupVoucher: vi.fn(), redeemVoucher: vi.fn(), listVouchers: vi.fn() } }))
vi.mock('@/utils/api', () => ({ default: { get: vi.fn() }, followupAPI: mocks.followupAPI }))

let auth = { user: { role: 'admin' } }
vi.mock('@/Context/AuthContext', () => ({ useAuth: () => auth }))

import RedeemTab from '@/Pages/Admin/Followup/RedeemTab'
import { daysLabel, validityLabel } from '@/Pages/Admin/Followup/redeemUtils'

const { followupAPI } = mocks

const mkV = (over = {}) => ({
  id: 'v1', code: 'ABCD-2345', state: 'redeemable', canRedeem: true, refusal: null,
  offer: { id: 'o1', title: 'Free dessert', description: 'One dessert per table', occasion: 'birthday',
    validFrom: '2026-12-01T12:00:00Z', validTo: '2026-12-31T12:00:00Z', terms: { minGuests: 2, daysOfWeek: [5, 6, 0], note: 'Dine in only' } },
  customer: { firstName: 'Asha', lastDigitsRequired: false }, issuedAt: '2026-11-30T10:00:00Z', redeemedAt: null, redeemedBy: null, guests: null, note: null, ...over,
})
const ok = (v) => ({ data: { success: true, voucher: v } })
const fail = (status, data) => Object.assign(new Error('x'), { response: { status, data: { success: false, ...data } } })
const recentRow = { id: 'r1', code: 'WXYZ6789', offerId: 'o1', offerTitle: 'Free dessert', customerFirstName: 'Ravi', status: 'redeemed', redeemedAt: '2026-12-01T10:00:00Z', redeemedByName: 'Meena', guests: 3, note: 'T4' }

const lookup = async (text = 'ABCD2345') => {
  fireEvent.change(screen.getByLabelText('Customer code'), { target: { value: text } })
  fireEvent.click(screen.getByRole('button', { name: 'Lookup' }))
  return screen.findByTestId('voucher-card')
}

beforeEach(() => {
  vi.clearAllMocks()
  auth = { user: { role: 'admin' } }
  followupAPI.listVouchers.mockResolvedValue({ data: { success: true, items: [], total: 0, page: 1, limit: 10 } })
})

describe('Redeem tab - lookup', () => {
  test('input is focused, formats the code, and says lookup does not consume', async () => {
    render(<RedeemTab />)
    const input = screen.getByLabelText('Customer code')
    expect(input).toHaveFocus()
    fireEvent.change(input, { target: { value: 'abcd 2345' } })
    expect(input.value).toBe('ABCD-2345')
    expect(screen.getByText(/never uses it/)).toBeInTheDocument()
    await screen.findByTestId('recent-empty')
  })

  test.each(['abcd2345', 'abcd-2345', ' ab cd 23 45 ', 'ABCD-2345'])('lookup sends the normalised code for %s', async (typed) => {
    followupAPI.lookupVoucher.mockResolvedValue(ok(mkV()))
    render(<RedeemTab />)
    await lookup(typed)
    expect(followupAPI.lookupVoucher).toHaveBeenCalledWith('ABCD-2345')
    expect(followupAPI.redeemVoucher).not.toHaveBeenCalled()
  })

  test('Enter key submits', async () => {
    followupAPI.lookupVoucher.mockResolvedValue(ok(mkV()))
    render(<RedeemTab />)
    const input = screen.getByLabelText('Customer code')
    fireEvent.change(input, { target: { value: 'abcd2345' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    await screen.findByTestId('voucher-card')
    expect(followupAPI.lookupVoucher).toHaveBeenCalledTimes(1)
  })

  test('card shows offer, validity, terms in words, the customer name, and no phone', async () => {
    followupAPI.lookupVoucher.mockResolvedValue(ok(mkV({ customer: { firstName: 'Asha', name: 'Asha Verma', phone: '+919876543210', lastDigitsRequired: false } })))
    const { container } = render(<RedeemTab />)
    await lookup()
    expect(screen.getByText('Free dessert')).toBeInTheDocument()
    expect(screen.getByText('One dessert per table')).toBeInTheDocument()
    expect(screen.getByTestId('customer-info')).toHaveTextContent('Issued toAsha Verma')
    expect(screen.getByText(/1 Dec to 31 Dec 2026/)).toBeInTheDocument()
    expect(screen.getByText(/minimum 2 guests, Fri to Sun, Dine in only/)).toBeInTheDocument()
    expect(container.textContent).not.toMatch(/9876543210|\+91/)
  })

  test.each([
    ['redeemable', 'Ready to redeem', null],
    ['redeemed', 'Already redeemed', 'Already redeemed by Meena.'],
    ['expired', 'Expired', 'This offer has expired.'],
    ['not_started', 'Not started yet', 'This offer starts on 1 Dec.'],
    ['offer_paused', 'Offer paused', 'This offer is paused.'],
    ['offer_archived', 'Offer archived', 'This offer is archived.'],
    ['offer_draft', 'Offer not active yet (draft)', 'This offer is a draft.'],
    ['wrong_day', 'Not valid today', 'Only valid Fri to Sun.'],
    ['void', 'Cancelled code', 'This code was cancelled.'],
  ])('state %s shows chip %s and refusal; Redeem button only when redeemable', async (state, chip, msg) => {
    const redeemable = state === 'redeemable'
    followupAPI.lookupVoucher.mockResolvedValue(ok(mkV({
      state, canRedeem: redeemable, refusal: msg ? { code: 'X', message: msg } : null,
      ...(state === 'redeemed' ? { redeemedAt: '2026-12-01T10:00:00Z', redeemedBy: { name: 'Meena' } } : {}),
    })))
    render(<RedeemTab />)
    await lookup()
    expect(screen.getByTestId('state-chip')).toHaveTextContent(chip)
    if (msg) expect(screen.getByTestId('refusal')).toHaveTextContent(msg)
    else expect(screen.queryByTestId('refusal')).toBeNull()
    if (redeemable) expect(screen.getByRole('button', { name: 'Mark as redeemed' })).toBeInTheDocument()
    else {
      expect(screen.queryByRole('button', { name: 'Mark as redeemed' })).toBeNull()
      expect(screen.queryByLabelText('Guests')).toBeNull()
    }
    if (state === 'redeemed') expect(screen.getByTestId('redeemed-info')).toHaveTextContent('by Meena')
    if (state === 'wrong_day') expect(screen.getByText('Valid on Fri to Sun.')).toBeInTheDocument()
  })

  test('NOT_FOUND shows the friendly message', async () => {
    followupAPI.lookupVoucher.mockRejectedValue(fail(404, { code: 'VOUCHER_NOT_FOUND', message: 'nope' }))
    render(<RedeemTab />)
    fireEvent.change(screen.getByLabelText('Customer code'), { target: { value: 'ZZZZ9999' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lookup' }))
    expect(await screen.findByTestId('redeem-error')).toHaveTextContent('We could not find that code. Check it and try again.')
  })

  test('LOOKUP_RATE_LIMITED shows minutes and disables lookup', async () => {
    followupAPI.lookupVoucher.mockRejectedValue(fail(429, { code: 'LOOKUP_RATE_LIMITED', message: 'slow', retryAfterSeconds: 600 }))
    render(<RedeemTab />)
    fireEvent.change(screen.getByLabelText('Customer code'), { target: { value: 'ZZZZ9999' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lookup' }))
    expect(await screen.findByTestId('redeem-error')).toHaveTextContent('Too many attempts. Try again in 10 minutes.')
    expect(screen.getByRole('button', { name: 'Lookup' })).toBeDisabled()
    fireEvent.keyDown(screen.getByLabelText('Customer code'), { key: 'Enter' })
    expect(followupAPI.lookupVoucher).toHaveBeenCalledTimes(1)
  })

  test('incomplete code is not sent', async () => {
    render(<RedeemTab />)
    fireEvent.change(screen.getByLabelText('Customer code'), { target: { value: 'AB' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lookup' }))
    expect(await screen.findByTestId('redeem-error')).toHaveTextContent('Enter the full code')
    expect(followupAPI.lookupVoucher).not.toHaveBeenCalled()
  })
})

describe('Redeem tab - redeem', () => {
  const ready = async () => {
    followupAPI.lookupVoucher.mockResolvedValue(ok(mkV()))
    render(<RedeemTab />)
    await lookup()
  }

  test('guests below the minimum is blocked client side', async () => {
    await ready()
    fireEvent.change(screen.getByLabelText('Guests'), { target: { value: '1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Mark as redeemed' }))
    expect(screen.getByTestId('guests-error')).toHaveTextContent('at least 2 guests')
    expect(screen.queryByTestId('confirm-box')).toBeNull()
    expect(followupAPI.redeemVoucher).not.toHaveBeenCalled()
  })

  test('customer-specific: asks for the last 4 digits, blocks without them, sends them, shows a mismatch', async () => {
    followupAPI.lookupVoucher.mockResolvedValue(ok(mkV({ customer: { firstName: 'Asha', name: 'Asha Verma', lastDigitsRequired: true } })))
    render(<RedeemTab />)
    await lookup()
    expect(screen.getByLabelText(/last 4 digits/i)).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Guests'), { target: { value: '3' } })
    fireEvent.click(screen.getByRole('button', { name: 'Mark as redeemed' }))
    expect(screen.getByTestId('last4-error')).toHaveTextContent(/last 4 digits/i)
    expect(screen.queryByTestId('confirm-box')).toBeNull()
    fireEvent.change(screen.getByLabelText(/last 4 digits/i), { target: { value: '12ab3456' } })
    expect(screen.getByLabelText(/last 4 digits/i)).toHaveValue('1234')
    fireEvent.click(screen.getByRole('button', { name: 'Mark as redeemed' }))
    followupAPI.redeemVoucher.mockRejectedValue(fail(403, { code: 'PHONE_MISMATCH', message: 'no' }))
    fireEvent.click(screen.getByRole('button', { name: 'Yes, redeem' }))
    expect(await screen.findByTestId('last4-error')).toHaveTextContent(/only for the customer it was sent to/i)
    expect(followupAPI.redeemVoucher).toHaveBeenCalledWith('v1', { guests: 3, note: '', phoneLast4: '1234' })
  })

  test('confirm step, then redeem with trimmed note, success panel and refreshed recent list', async () => {
    await ready()
    expect(screen.getByLabelText('Guests')).toHaveAttribute('min', '2')
    fireEvent.change(screen.getByLabelText('Guests'), { target: { value: '3' } })
    fireEvent.change(screen.getByLabelText(/Table or bill note/), { target: { value: '  Table 4  ' } })
    expect(screen.getByTestId('note-count')).toHaveTextContent('11/120')
    fireEvent.click(screen.getByRole('button', { name: 'Mark as redeemed' }))
    expect(screen.getByTestId('confirm-box')).toHaveTextContent('This code can only be used once.')
    expect(followupAPI.redeemVoucher).not.toHaveBeenCalled()
    followupAPI.redeemVoucher.mockResolvedValue(ok(mkV({ state: 'redeemed', guests: 3 })))
    followupAPI.listVouchers.mockResolvedValue({ data: { success: true, items: [recentRow], total: 1 } })
    fireEvent.click(screen.getByRole('button', { name: 'Yes, redeem' }))
    expect(await screen.findByTestId('success-panel')).toHaveTextContent('Redeemed for Asha. 3 guests.')
    expect(followupAPI.redeemVoucher).toHaveBeenCalledWith('v1', { guests: 3, note: 'Table 4' })
    await waitFor(() => expect(followupAPI.listVouchers).toHaveBeenCalledTimes(2))
    expect(followupAPI.listVouchers).toHaveBeenLastCalledWith({ status: 'redeemed', page: 1, limit: 10 })
    expect(await screen.findByText('WXYZ-6789')).toBeInTheDocument()
    expect(screen.getByText('Ravi')).toBeInTheDocument()
    expect(screen.getByText('Meena')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Look up another code' }))
    expect(screen.getByLabelText('Customer code').value).toBe('')
    expect(screen.queryByTestId('success-panel')).toBeNull()
    expect(screen.queryByTestId('voucher-card')).toBeNull()
  })

  test('ALREADY_REDEEMED race shows who and when and refreshes the card state', async () => {
    await ready()
    fireEvent.click(screen.getByRole('button', { name: 'Mark as redeemed' }))
    followupAPI.redeemVoucher.mockRejectedValue(fail(409, { code: 'ALREADY_REDEEMED', message: 'Already redeemed.', redeemedAt: '2026-12-01T10:00:00Z', redeemedBy: { name: 'Kiran' } }))
    fireEvent.click(screen.getByRole('button', { name: 'Yes, redeem' }))
    await waitFor(() => expect(screen.getByTestId('state-chip')).toHaveTextContent('Already redeemed'))
    expect(screen.getByTestId('redeemed-info')).toHaveTextContent('by Kiran')
    expect(screen.queryByRole('button', { name: 'Mark as redeemed' })).toBeNull()
    expect(screen.getByTestId('redeem-error')).toBeInTheDocument()
  })

  test.each([
    ['MIN_GUESTS', 'not enough guests'], ['WRONG_DAY', 'not valid today'], ['OFFER_EXPIRED', 'has expired'], ['OFFER_PAUSED', 'paused'],
    ['OFFER_ARCHIVED', 'archived'], ['OFFER_DRAFT', 'not active yet'], ['OFFER_NOT_STARTED', 'not started'], ['VOUCHER_VOID', 'cancelled'],
    ['INVALID_GUESTS', 'whole number'], ['INVALID_NOTE', 'too long'], ['SOMETHING_ELSE', 'Something went wrong'],
  ])('redeem error %s shows a friendly message', async (code, text) => {
    await ready()
    fireEvent.click(screen.getByRole('button', { name: 'Mark as redeemed' }))
    followupAPI.redeemVoucher.mockRejectedValue(fail(code.startsWith('INVALID') ? 400 : 409, { code }))
    fireEvent.click(screen.getByRole('button', { name: 'Yes, redeem' }))
    expect((await screen.findByTestId('redeem-error')).textContent.toLowerCase()).toContain(text.toLowerCase())
  })
})

describe('redeemUtils', () => {
  test('daysLabel and validityLabel', () => {
    expect(daysLabel([5, 6, 0])).toBe('Fri to Sun')
    expect(daysLabel([1, 3])).toBe('Mon, Wed')
    expect(daysLabel([0, 1, 2, 3, 4, 5, 6])).toBe('')
    expect(validityLabel('2026-12-01T12:00:00Z', '2026-12-31T12:00:00Z')).toBe('1 Dec to 31 Dec 2026')
  })
})
