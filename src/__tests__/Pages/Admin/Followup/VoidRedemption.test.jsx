import { describe, test, expect, vi, beforeEach } from 'vitest'
import React from 'react'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'

const mocks = vi.hoisted(() => ({ followupAPI: { lookupVoucher: vi.fn(), redeemVoucher: vi.fn(), listVouchers: vi.fn(), voidRedemption: vi.fn() } }))
vi.mock('@/utils/api', () => ({ default: { get: vi.fn() }, followupAPI: mocks.followupAPI }))
let auth
vi.mock('@/Context/AuthContext', () => ({ useAuth: () => auth }))

import RedeemTab from '@/Pages/Admin/Followup/RedeemTab'
const { followupAPI } = mocks

const mkV = (over = {}) => ({
  id: 'v1', code: 'ABCD-2345', state: 'redeemed', canRedeem: false,
  refusal: { code: 'ALREADY_REDEEMED', message: 'Already redeemed by Meena.' },
  offer: { id: 'o1', title: 'Free dessert', terms: { minGuests: 1 } }, customer: { firstName: 'Asha', lastDigitsRequired: false },
  redeemedAt: '2026-12-01T10:00:00Z', redeemedBy: { name: 'Meena' }, redemptionsVoided: 0, ...over,
})
const row = { id: 'r1', code: 'WXYZ6789', offerTitle: 'Free dessert', customerFirstName: 'Ravi', status: 'redeemed', redeemedAt: '2026-12-01T10:00:00Z', redeemedByName: 'Meena', guests: 3, note: 'T4', redemptionsVoided: 2 }
const ok = (v) => ({ data: { success: true, voucher: v } })

const lookup = async () => {
  fireEvent.change(screen.getByLabelText('Customer code'), { target: { value: 'ABCD2345' } })
  fireEvent.click(screen.getByRole('button', { name: 'Lookup' }))
  return screen.findByTestId('voucher-card')
}

beforeEach(() => {
  vi.clearAllMocks()
  auth = { user: { role: 'admin', isTenantOwner: true } }
  followupAPI.listVouchers.mockResolvedValue({ data: { success: true, items: [row], total: 1 } })
  followupAPI.lookupVoucher.mockResolvedValue(ok(mkV()))
})

describe('Void redemption (owner only)', () => {
  test('non-owner admin/manager sees no void controls', async () => {
    auth = { user: { role: 'manager' } }
    render(<RedeemTab />)
    await screen.findByText('WXYZ-6789')
    await lookup()
    expect(screen.queryByTestId('void-card-btn')).not.toBeInTheDocument()
    expect(screen.queryByTestId('void-row-r1')).not.toBeInTheDocument()
  })

  test('owner sees the button on a redeemed card and on recent rows', async () => {
    render(<RedeemTab />)
    expect(await screen.findByTestId('void-row-r1')).toBeInTheDocument()
    await lookup()
    expect(screen.getByTestId('void-card-btn')).toBeInTheDocument()
  })

  test('no void button on a card that is not redeemed', async () => {
    followupAPI.lookupVoucher.mockResolvedValue(ok(mkV({ state: 'redeemable', canRedeem: true, refusal: null })))
    render(<RedeemTab />)
    await lookup()
    expect(screen.queryByTestId('void-card-btn')).not.toBeInTheDocument()
  })

  test('reason is required (3-200 chars) before submit is enabled', async () => {
    render(<RedeemTab />)
    await lookup()
    fireEvent.click(screen.getByTestId('void-card-btn'))
    const btn = screen.getAllByRole('button', { name: 'Void redemption' }).find(b => b.type === 'submit')
    expect(btn).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Reason (required)'), { target: { value: 'ab' } })
    expect(btn).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Reason (required)'), { target: { value: '   ab   ' } })
    expect(btn).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Reason (required)'), { target: { value: 'Wrong table' } })
    expect(btn).toBeEnabled()
  })

  test('success from the card: calls API with trimmed reason, refreshes list, shows message, card is redeemable again', async () => {
    followupAPI.voidRedemption.mockResolvedValue(ok(mkV({ state: 'redeemable', canRedeem: true, refusal: null, redemptionsVoided: 1 })))
    render(<RedeemTab />)
    await lookup()
    const before = followupAPI.listVouchers.mock.calls.length
    fireEvent.click(screen.getByTestId('void-card-btn'))
    fireEvent.change(screen.getByLabelText('Reason (required)'), { target: { value: '  Wrong table  ' } })
    fireEvent.click(screen.getAllByRole('button', { name: 'Void redemption' }).find(b => b.type === 'submit'))
    expect(await screen.findByTestId('void-success')).toHaveTextContent('Redemption voided. The code can be redeemed again.')
    expect(followupAPI.voidRedemption).toHaveBeenCalledWith('v1', 'Wrong table')
    await waitFor(() => expect(followupAPI.listVouchers.mock.calls.length).toBeGreaterThan(before))
    expect(screen.queryByTestId('void-modal')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Mark as redeemed' })).toBeInTheDocument()
    expect(screen.getByTestId('voided-note')).toHaveTextContent('Redemption voided 1 time before')
  })

  test('void from a recent row, and the row shows the voided-before note', async () => {
    followupAPI.voidRedemption.mockResolvedValue(ok(mkV({ id: 'r1', state: 'redeemable' })))
    render(<RedeemTab />)
    expect(await screen.findByText('Voided 2 times before')).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('void-row-r1'))
    fireEvent.change(screen.getByLabelText('Reason (required)'), { target: { value: 'Typed wrong code' } })
    fireEvent.click(screen.getAllByRole('button', { name: 'Void redemption' }).find(b => b.type === 'submit'))
    await screen.findByTestId('void-success')
    expect(followupAPI.voidRedemption).toHaveBeenCalledWith('r1', 'Typed wrong code')
  })

  test('server error (409 NOT_REDEEMED) stays in the modal', async () => {
    followupAPI.voidRedemption.mockRejectedValue(Object.assign(new Error('x'), { response: { status: 409, data: { code: 'NOT_REDEEMED', message: 'This code is not redeemed.' } } }))
    render(<RedeemTab />)
    await lookup()
    fireEvent.click(screen.getByTestId('void-card-btn'))
    fireEvent.change(screen.getByLabelText('Reason (required)'), { target: { value: 'Mistake' } })
    fireEvent.click(screen.getAllByRole('button', { name: 'Void redemption' }).find(b => b.type === 'submit'))
    expect(await screen.findByTestId('void-error')).toHaveTextContent('not redeemed')
    expect(screen.getByTestId('void-modal')).toBeInTheDocument()
  })

  test('Cancel closes the modal without calling the API', async () => {
    render(<RedeemTab />)
    await lookup()
    fireEvent.click(screen.getByTestId('void-card-btn'))
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByTestId('void-modal')).not.toBeInTheDocument()
    expect(followupAPI.voidRedemption).not.toHaveBeenCalled()
  })
})
