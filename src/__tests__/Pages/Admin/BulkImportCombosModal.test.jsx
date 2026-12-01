/**
 * Admin/BulkImportCombosModal + ComboPreview — the combos CSV import REVIEWS
 * first: picking a file calls POST /combos/import?preview=1 (writes nothing),
 * shows each combo as the customer will see it, and only the confirm button
 * runs the real import.
 */
import { describe, test, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, within, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const toast = vi.hoisted(() => Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }))
vi.mock('react-hot-toast', () => ({ default: toast, toast }))
vi.mock('@/utils/api', () => ({ default: { post: vi.fn(), get: vi.fn() } }))

import api from '@/utils/api'
import BulkImportCombosModal from '@/Pages/Admin/components/BulkImportCombosModal'
import ComboPreview from '@/Pages/Admin/components/ComboPreview'

const combo = (over = {}) => ({
  row: 2, name: 'Thali Combo', description: 'Dal, rice and roti', price: 250, originalPrice: 320, discount: 22, discountType: 'Percentage',
  vegType: 'veg', serveUpto: '2-3 person', isSpecial: true, isHealthy: false, availableDays: ['Sat', 'Sun'], startTime: '12:00', endTime: '15:00',
  status: 'active', images: [], categories: [{ name: 'Mains', items: [{ name: 'Dal Makhani', price: 180, isVeg: true }] }, { name: 'Breads', items: [{ name: 'Butter Naan', price: 60, isVeg: true }] }], ...over,
})
const PREVIEW = {
  success: true, preview: true, willCreate: 2,
  items: [combo(), combo({ row: 3, name: 'Kebab Meal', vegType: 'non-veg', price: 300, originalPrice: 0, discount: 0, isSpecial: false, categories: [{ name: 'Starters', items: [{ name: 'Seekh Kebab', price: 300, isVeg: false }] }] })],
  skippedCount: 0, skipped: [], warnings: [{ row: 3, message: 'Items not found on your menu, will be left out: Ghost Dish' }],
  errorCount: 1, errors: [{ row: 4, message: 'price must be a non-negative number' }],
}
const csvFile = () => new File(['name,description,price,categories\nA,b,1,C=D'], 'combos.csv', { type: 'text/csv' })
const pick = (file) => userEvent.upload(document.querySelector('input[type=file]'), file, { applyAccept: false })

beforeEach(() => {
  vi.clearAllMocks()
  api.post.mockImplementation((url) => Promise.resolve({
    data: String(url).includes('preview=1') ? PREVIEW : { success: true, created: 2, skippedCount: 0, skipped: [], errorCount: 1, errors: [{ row: 4, message: 'price must be a non-negative number' }] },
  }))
})

describe('BulkImportCombosModal — review before import', () => {
  test('picking a file previews it (preview=1) and does NOT import', async () => {
    render(<BulkImportCombosModal onClose={() => {}} />)
    await pick(csvFile())
    expect(await screen.findByText('Review before importing')).toBeInTheDocument()
    expect(api.post).toHaveBeenCalledTimes(1)
    expect(api.post.mock.calls[0][0]).toBe('/combos/import?preview=1')
  })

  test('summary, a card per combo, the missing-dish warning and the failed row', async () => {
    render(<BulkImportCombosModal onClose={() => {}} />)
    await pick(csvFile())
    const summary = await screen.findByTestId('import-summary')
    expect(within(summary).getByText(/2 will be added/)).toBeInTheDocument()
    expect(within(summary).getByText(/1 with missing dishes/)).toBeInTheDocument()
    expect(within(summary).getByText(/1 row with errors/)).toBeInTheDocument()
    const grid = screen.getByTestId('import-grid')
    expect(within(grid).getByText('Thali Combo')).toBeInTheDocument()
    expect(within(grid).getByText('Kebab Meal')).toBeInTheDocument()
    expect(within(grid).getByText('₹250')).toBeInTheDocument()
    expect(within(grid).getByText('22% off')).toBeInTheDocument()
    expect(screen.getByText(/Ghost Dish/)).toBeInTheDocument()
    expect(screen.getByText(/price must be a non-negative number/)).toBeInTheDocument()
  })

  test('the selected combo is shown in full (what is included); another card switches it', async () => {
    render(<BulkImportCombosModal onClose={() => {}} />)
    await pick(csvFile())
    const detail = await screen.findByTestId('import-detail')
    expect(within(detail).getByText('Dal Makhani')).toBeInTheDocument()
    expect(within(detail).getByText('Butter Naan')).toBeInTheDocument()
    expect(within(detail).getByText(/Saves ₹70/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Preview Kebab Meal' }))
    expect(within(screen.getByTestId('import-detail')).getByText('Seekh Kebab')).toBeInTheDocument()
  })

  test('only the confirm button runs the real import', async () => {
    const onComplete = vi.fn()
    render(<BulkImportCombosModal onClose={() => {}} onComplete={onComplete} />)
    await pick(csvFile())
    fireEvent.click(await screen.findByRole('button', { name: 'Import 2 combos' }))
    expect(await screen.findByText('2 created')).toBeInTheDocument()
    expect(api.post.mock.calls[1][0]).toBe('/combos/import')
    expect(onComplete).toHaveBeenCalledTimes(1)
  })

  test('nothing importable: confirm disabled; a server error returns to the picker', async () => {
    api.post.mockResolvedValueOnce({ data: { ...PREVIEW, willCreate: 0, items: [], warnings: [] } })
    const { unmount } = render(<BulkImportCombosModal onClose={() => {}} />)
    await pick(csvFile())
    expect(await screen.findByRole('button', { name: /Import 0 combos/ })).toBeDisabled()
    unmount()
    api.post.mockRejectedValueOnce({ response: { data: { message: 'CSV missing required columns: price' } } })
    render(<BulkImportCombosModal onClose={() => {}} />)
    await pick(csvFile())
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('CSV missing required columns: price'))
    expect(screen.getByText('Import Combos from CSV')).toBeInTheDocument()
  })
})

describe('ComboPreview', () => {
  test('empty: placeholders only', () => {
    render(<ComboPreview />)
    const card = screen.getByTestId('combo-card')
    expect(within(card).getByText('Combo name')).toBeInTheDocument()
    expect(within(card).getByText('₹—')).toBeInTheDocument()
    expect(within(card).getByText('No photo yet')).toBeInTheDocument()
  })

  test('flat discount label, non-veg marker, availability on the page view', () => {
    render(<ComboPreview name="Feast" price={500} originalPrice={650} discount={150} discountType="Flat" vegType="non-veg" availableDays={['Fri']} startTime="19:00" endTime="23:00" initialView="page" showTabs={false}
      categories={[{ name: 'Mains', items: [{ name: 'Chicken Curry', price: 300, isVeg: false }] }]} />)
    const page = screen.getByTestId('combo-page')
    expect(within(page).getByText('₹150 off')).toBeInTheDocument()
    expect(within(page).getByText(/Saves ₹150/)).toBeInTheDocument()
    expect(within(page).getByText('Fri')).toBeInTheDocument()
    expect(within(page).getByText(/19:00 – 23:00/)).toBeInTheDocument()
    expect(within(page).getAllByRole('img', { name: 'Non-veg' }).length).toBeGreaterThan(0)
  })
})
