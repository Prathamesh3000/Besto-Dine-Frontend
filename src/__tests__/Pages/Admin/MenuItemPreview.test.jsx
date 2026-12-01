/**
 * Admin/MenuItemPreview — the live "how customers will see this dish" panel in
 * the Add / Edit Menu Item form. Uses the customer app's own price helpers, so
 * the numbers must match what the menu shows (offers, expired offers, sizes).
 */
import { describe, test, expect } from 'vitest'
import { render, screen, within, fireEvent } from '@testing-library/react'
import MenuItemPreview from '@/Pages/Admin/components/MenuItemPreview'

const open = (name) => fireEvent.click(screen.getByRole('tab', { name }))

describe('MenuItemPreview', () => {
  test('empty form: placeholders, no price, no crash', () => {
    render(<MenuItemPreview />)
    const card = screen.getByTestId('preview-card')
    expect(within(card).getByText('Dish name')).toBeInTheDocument()
    expect(within(card).getByText(/Your description will appear here/)).toBeInTheDocument()
    expect(within(card).getByText('₹—')).toBeInTheDocument()
    expect(within(card).getByText('No photo yet')).toBeInTheDocument()
  })

  test('shows what the admin typed: name, description, veg marker, price', () => {
    render(<MenuItemPreview name="  Paneer Tikka " description="Smoky paneer" vegType="veg" basePrice="250" />)
    const card = screen.getByTestId('preview-card')
    expect(within(card).getByText('Paneer Tikka')).toBeInTheDocument()
    expect(within(card).getByText('Smoky paneer')).toBeInTheDocument()
    expect(within(card).getByRole('img', { name: 'Veg' })).toBeInTheDocument()
    expect(within(card).getByText('₹250')).toBeInTheDocument()
    expect(within(card).queryByText(/% off/)).not.toBeInTheDocument()
  })

  test('non-veg marker', () => {
    render(<MenuItemPreview name="Chicken" vegType="non-veg" basePrice="300" />)
    expect(screen.getByRole('img', { name: 'Non-veg' })).toBeInTheDocument()
  })

  test('an active offer shows the discounted price, the struck-through original and the %', () => {
    render(<MenuItemPreview name="Soup" basePrice="200" offerPercentage="25" />)
    const card = screen.getByTestId('preview-card')
    expect(within(card).getByText('₹150')).toBeInTheDocument()
    expect(within(card).getByText('₹200')).toHaveClass('line-through')
    expect(within(card).getByText('25% off')).toBeInTheDocument()
  })

  test('an EXPIRED offer is ignored — the customer pays the base price', () => {
    render(<MenuItemPreview name="Soup" basePrice="200" offerPercentage="25" offerExpiryDate="2020-01-01" />)
    const card = screen.getByTestId('preview-card')
    expect(within(card).getByText('₹200')).toBeInTheDocument()
    expect(within(card).queryByText(/% off/)).not.toBeInTheDocument()
    expect(within(card).queryByText('₹150')).not.toBeInTheDocument()
  })

  test('several sizes: the card says "From" the cheapest size; the item page lists every size with its price', () => {
    const sizes = [{ name: 'Small', price: 100 }, { name: 'Large', price: 180, quantity: '500g' }]
    render(<MenuItemPreview name="Pizza" basePrice="100" sizes={sizes} />)
    const card = screen.getByTestId('preview-card')
    expect(within(card).getByText('From')).toBeInTheDocument()
    expect(within(card).getByText('₹100')).toBeInTheDocument()
    open('Item page')
    const list = screen.getByTestId('preview-sizes')
    expect(within(list).getByText('Small')).toBeInTheDocument()
    expect(within(list).getByText('Large')).toBeInTheDocument()
    expect(within(list).getByText('₹180')).toBeInTheDocument()
    expect(within(list).getByText(/500g/)).toBeInTheDocument()
  })

  test('sizes get the offer applied, like the customer app', () => {
    render(<MenuItemPreview name="Pizza" basePrice="100" offerPercentage="10" sizes={[{ name: 'Small', price: 100 }, { name: 'Large', price: 200 }]} />)
    open('Item page')
    const list = screen.getByTestId('preview-sizes')
    expect(within(list).getByText('₹90')).toBeInTheDocument()
    expect(within(list).getByText('₹180')).toBeInTheDocument()
  })

  test('item page: toppings, ingredients, tags, time, serves, availability', () => {
    render(
      <MenuItemPreview
        name="Thali" basePrice="320" categoryName="Mains" isFeatured cookingTime="12-15min" serveUpto="2-3 person"
        toppings={[{ name: 'Extra cheese', type: 'veg', price: 30 }]}
        ingredients={['Peanut', 'Milk']} healthTags={['High Protein']} healthLevel="Healthy"
        availableDays={['Mon', 'Tue']} startTime="12:00" endTime="15:00"
      />,
    )
    open('Item page')
    const page = screen.getByTestId('preview-page')
    expect(within(page).getByText('Mains')).toBeInTheDocument()
    expect(within(page).getByText('Featured')).toBeInTheDocument()
    expect(within(page).getByText('12-15min')).toBeInTheDocument()
    expect(within(page).getByText(/Serves 2-3 person/)).toBeInTheDocument()
    expect(within(page).getByText(/12:00 – 15:00/)).toBeInTheDocument()
    expect(within(page).getByText('Mon, Tue')).toBeInTheDocument()
    expect(within(page).getByText('High Protein')).toBeInTheDocument()
    expect(within(within(page).getByTestId('preview-toppings')).getByText('+₹30')).toBeInTheDocument()
    expect(within(within(page).getByTestId('preview-ingredients')).getByText('Peanut, Milk')).toBeInTheDocument()
  })

  test('several photos: thumbnails switch the main photo', () => {
    render(<MenuItemPreview name="X" basePrice="10" images={['http://a/1.jpg', 'http://a/2.jpg']} />)
    open('Item page')
    const page = screen.getByTestId('preview-page')
    expect(within(page).getByRole('img', { name: /preview/ })).toHaveAttribute('src', 'http://a/1.jpg')
    fireEvent.click(within(page).getByRole('button', { name: 'Show photo 2' }))
    expect(within(page).getByRole('img', { name: /preview/ })).toHaveAttribute('src', 'http://a/2.jpg')
  })
})
