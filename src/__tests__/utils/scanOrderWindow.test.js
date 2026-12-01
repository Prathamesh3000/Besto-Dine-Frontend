/**
 * Scan order window — once a table scan runs out of time without an order the
 * menu is browse-only until a fresh scan / deliberate new entry.
 */
import { describe, test, expect } from 'vitest'
import {
  needsTableScan,
  markScanOrderExpired,
  clearScanOrderExpired,
  isScanOrderExpired,
  getScanOrderWindowMinutes,
  markTablelessDineIn,
} from '@/utils/dineInSession'
import { readCustomerSession } from '@/hooks/useCustomerSession'
import { landingActionTarget } from '@/utils/enterRestaurant'

describe('scan order window — browse-only after expiry', () => {
  test('defaults to 5 minutes; the server value wins', () => {
    expect(getScanOrderWindowMinutes()).toBe(5)
    localStorage.setItem('scanOrderWindowMinutes', '8')
    expect(getScanOrderWindowMinutes()).toBe(8)
    localStorage.setItem('scanOrderWindowMinutes', 'junk')
    expect(getScanOrderWindowMinutes()).toBe(5)
  })

  test('a signed-out, non-guest visitor can add to a cart normally (no expiry)', () => {
    expect(needsTableScan()).toBe(false)
  })

  test('after expiry: ordering needs a scan, even for a signed-out visitor, and canOrder is false', () => {
    localStorage.setItem('orderType', 'takeaway')
    markScanOrderExpired()
    expect(isScanOrderExpired()).toBe(true)
    expect(needsTableScan()).toBe(true)
    expect(readCustomerSession().canOrder).toBe(false)
    expect(readCustomerSession().canRequestService).toBe(false)
  })

  test('survives the sign-out that comes with expiry (flag is not an auth key)', () => {
    markScanOrderExpired()
    for (const k of ['user', 'token', 'isGuest', 'scanToken', 'dineInTable']) localStorage.removeItem(k)
    expect(isScanOrderExpired()).toBe(true)
  })

  test('a fresh table scan lifts it', () => {
    markScanOrderExpired()
    clearScanOrderExpired()
    expect(isScanOrderExpired()).toBe(false)
    expect(needsTableScan()).toBe(false)
  })

  test('a counter-QR (tableless) entry is a new visit and lifts it', () => {
    markScanOrderExpired()
    markTablelessDineIn()
    expect(isScanOrderExpired()).toBe(false)
  })

  test('choosing takeaway or booking on the restaurant page lifts it; plain menu does not', () => {
    markScanOrderExpired()
    landingActionTarget('menu', { isLoggedIn: false })
    expect(isScanOrderExpired()).toBe(true)
    landingActionTarget('takeaway', { isLoggedIn: false })
    expect(isScanOrderExpired()).toBe(false)
    markScanOrderExpired()
    landingActionTarget('booking', { isLoggedIn: false })
    expect(isScanOrderExpired()).toBe(false)
  })
})
