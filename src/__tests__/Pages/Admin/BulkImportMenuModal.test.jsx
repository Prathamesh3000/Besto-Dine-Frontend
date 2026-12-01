/**
 * Admin/BulkImportMenuModal — the CSV import now REVIEWS first: picking a file
 * calls POST /menu/import?preview=1 (writes nothing), shows every dish as the
 * customer will see it, and only the confirm button runs the real import.
 */
import { describe, test, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, within, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const toast = vi.hoisted(() => Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }))
vi.mock('react-hot-toast', () => ({ default: toast, toast }))
vi.mock('@/utils/api', () => ({ default: { post: vi.fn(), get: vi.fn() } }))

import api from '@/utils/api'
import BulkImportMenuModal from '@/Pages/Admin/components/BulkImportMenuModal'

const dish = (over = {}) => ({
  row: 2, name: 'Paneer Pizza', description: 'Wood fired', categoryName: 'Pizza', categoryIsNew: false,
  basePrice: 250, offerPercentage: 20, finalPrice: 200, vegType: 'veg', cookingTime: '15min', serveUpto: '2 person',
  isFeatured: false, availableDays: ['Mon'], startTime: '', endTime: '', ingredients: ['Cheese'], sizes: [], toppings: [],
  images: [], isHealthy: false, healthLevel: '', healthTags: [], ...over,
})
const PREVIEW = {
  success: true, preview: true, willCreate: 2,
  items: [dish(), dish({ row: 3, name: 'Chicken Kebab', vegType: 'non-veg', basePrice: 320, offerPercentage: 0, categoryName: 'Starters', categoryIsNew: true })],
  skippedCount: 1, skipped: [{ row: 4, name: 'Old Dish', reason: '"Old Dish" already exists in Pizza' }],
  errorCount: 1, errors: [{ row: 5, message: 'basePrice must be a non-negative number' }],
}

const csvFile = (name = 'menu.csv') => new File(['name,description,category,basePrice\nA,b,c,1'], name, { type: 'text/csv' })
const pick = async (file) => {
  const input = document.querySelector('input[type=file]')
  await userEvent.upload(input, file, { applyAccept: false })
}

beforeEach(() => {
  vi.clearAllMocks()
  api.post.mockImplementation((url) => Promise.resolve({
    data: String(url).includes('preview=1') ? PREVIEW : { success: true, created: 2, skippedCount: 1, skipped: [], errorCount: 1, errors: [{ row: 5, message: 'basePrice must be a non-negative number' }] },
  }))
})

describe('BulkImportMenuModal — review before import', () => {
  test('picking a file previews it (preview=1) and does NOT import', async () => {
    render(<BulkImportMenuModal onClose={() => {}} onComplete={() => {}} />)
    await pick(csvFile())
    expect(await screen.findByText('Review before importing')).toBeInTheDocument()
    expect(api.post).toHaveBeenCalledTimes(1)
    expect(api.post.mock.calls[0][0]).toBe('/menu/import?preview=1')
  })

  test('shows the summary, each dish as a card and the problem rows', async () => {
    render(<BulkImportMenuModal onClose={() => {}} />)
    await pick(csvFile())
    const summary = await screen.findByTestId('import-summary')
    expect(within(summary).getByText(/2 will be added/)).toBeInTheDocument()
    expect(within(summary).getByText(/1 already exist/)).toBeInTheDocument()
    expect(within(summary).getByText(/1 row with errors/)).toBeInTheDocument()
    expect(within(summary).getByText(/New category: Starters/)).toBeInTheDocument()
    const grid = screen.getByTestId('import-grid')
    expect(within(grid).getByText('Paneer Pizza')).toBeInTheDocument()
    expect(within(grid).getByText('Chicken Kebab')).toBeInTheDocument()
    expect(within(grid).getByText('₹200')).toBeInTheDocument() // 20% off applied like the customer app
    expect(screen.getByText(/basePrice must be a non-negative number/)).toBeInTheDocument()
    expect(screen.getByText(/"Old Dish" already exists in Pizza/)).toBeInTheDocument()
  })

  test('the selected dish is shown as a full item page; clicking another card switches it', async () => {
    render(<BulkImportMenuModal onClose={() => {}} />)
    await pick(csvFile())
    const detail = await screen.findByTestId('import-detail')
    expect(within(detail).getByText(/Item page · Paneer Pizza/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Preview Chicken Kebab' }))
    expect(within(screen.getByTestId('import-detail')).getByText(/Item page · Chicken Kebab/)).toBeInTheDocument()
  })

  test('only the confirm button runs the real import, then shows the result', async () => {
    const onComplete = vi.fn()
    render(<BulkImportMenuModal onClose={() => {}} onComplete={onComplete} />)
    await pick(csvFile())
    fireEvent.click(await screen.findByRole('button', { name: 'Import 2 dishes' }))
    expect(await screen.findByText('2 created')).toBeInTheDocument()
    expect(api.post).toHaveBeenCalledTimes(2)
    expect(api.post.mock.calls[1][0]).toBe('/menu/import')
    expect(onComplete).toHaveBeenCalledTimes(1)
  })

  test('Choose another file goes back and imports nothing', async () => {
    render(<BulkImportMenuModal onClose={() => {}} />)
    await pick(csvFile())
    fireEvent.click(await screen.findByRole('button', { name: /Choose another file/ }))
    expect(await screen.findByText('Import Menu from CSV')).toBeInTheDocument()
    expect(api.post).toHaveBeenCalledTimes(1)
  })

  test('nothing importable: the confirm button is disabled', async () => {
    api.post.mockResolvedValueOnce({ data: { ...PREVIEW, willCreate: 0, items: [], skippedCount: 0, skipped: [] } })
    render(<BulkImportMenuModal onClose={() => {}} />)
    await pick(csvFile())
    expect(await screen.findByText(/Nothing in this file can be added/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Import 0 dishes/ })).toBeDisabled()
  })

  test('a file the server cannot read: toast and back to the picker', async () => {
    api.post.mockRejectedValueOnce({ response: { data: { message: 'CSV missing required columns: name' } } })
    render(<BulkImportMenuModal onClose={() => {}} />)
    await pick(csvFile())
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('CSV missing required columns: name'))
    expect(screen.getByText('Import Menu from CSV')).toBeInTheDocument()
  })

  test('a non-csv file is refused before anything is sent', async () => {
    render(<BulkImportMenuModal onClose={() => {}} />)
    await pick(new File(['x'], 'menu.xlsx'))
    expect(toast.error).toHaveBeenCalledWith('Please choose a .csv file')
    expect(api.post).not.toHaveBeenCalled()
  })
})
