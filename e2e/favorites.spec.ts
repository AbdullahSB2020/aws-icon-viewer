import { expect, test, type Page } from '@playwright/test'

// The Favorite toggle on a card, found by the label it has in each state.
const add = (page: Page, name: string) =>
  page.getByRole('button', { name: `Add ${name} to favorites`, exact: true })
const remove = (page: Page, name: string) =>
  page.getByRole('button', { name: `Remove ${name} from favorites`, exact: true })
const select = (page: Page, name: string) =>
  page.getByRole('button', { name: `Select ${name}`, exact: true })

// Search first: it narrows the grid and stays in the URL across reloads.
async function openSearch(page: Page, q: string) {
  await page.goto(`/?q=${encodeURIComponent(q)}`)
  await expect(page.getByRole('main').getByText('AWS Lambda', { exact: true })).toBeVisible()
}

test('favoriting an Icon from its card fills the toggle and survives a reload', async ({ page }) => {
  await openSearch(page, 'lambda')
  await expect(add(page, 'AWS Lambda').locator('svg')).toHaveAttribute('fill', 'none')

  await add(page, 'AWS Lambda').click()
  await expect(remove(page, 'AWS Lambda')).toHaveAttribute('aria-pressed', 'true')
  await expect(remove(page, 'AWS Lambda').locator('svg')).toHaveAttribute('fill', 'currentColor')

  await page.reload()
  await expect(remove(page, 'AWS Lambda')).toHaveAttribute('aria-pressed', 'true')
  await expect(remove(page, 'AWS Lambda').locator('svg')).toHaveAttribute('fill', 'currentColor')
  // Only the Icon that was favorited.
  await expect(add(page, 'AWS Lambda Lambda Function')).toHaveAttribute('aria-pressed', 'false')
})

test('clicking a filled Favorite toggle unfavorites the Icon, and that survives a reload', async ({ page }) => {
  await openSearch(page, 'lambda')
  await add(page, 'AWS Lambda').click()

  await remove(page, 'AWS Lambda').click()
  await expect(add(page, 'AWS Lambda')).toHaveAttribute('aria-pressed', 'false')

  await page.reload()
  await expect(add(page, 'AWS Lambda')).toHaveAttribute('aria-pressed', 'false')
})

test('the Favorite toggle neither opens the detail panel nor changes the Selection', async ({ page }) => {
  await openSearch(page, 'lambda')

  await add(page, 'AWS Lambda').click()

  await expect(page).not.toHaveURL(/[?&]icon=/)
  await expect(page.getByRole('button', { name: 'Close details' })).toHaveCount(0)
  await expect(select(page, 'AWS Lambda')).toHaveAttribute('aria-pressed', 'false')
  await expect(page.getByText(/\d+ selected/)).toHaveCount(0)
})

test('checking an Icon does not make it a Favorite', async ({ page }) => {
  await openSearch(page, 'lambda')

  await select(page, 'AWS Lambda').click()

  await expect(page.getByText('1 selected')).toBeVisible()
  await expect(add(page, 'AWS Lambda')).toHaveAttribute('aria-pressed', 'false')
})

test('the Favorite toggle shows on hover or focus, and stays visible on Favorites', async ({ page }) => {
  await openSearch(page, 'lambda')
  const toggle = add(page, 'AWS Lambda')
  const card = page.getByRole('main').getByText('AWS Lambda', { exact: true })

  await page.mouse.move(0, 0)
  await expect(toggle).toHaveCSS('opacity', '0')

  await card.hover()
  await expect(toggle).toHaveCSS('opacity', '1')

  await page.mouse.move(0, 0)
  await expect(toggle).toHaveCSS('opacity', '0')
  await toggle.focus()
  await expect(toggle).toHaveCSS('opacity', '1')

  await toggle.click()
  await page.mouse.move(0, 0)
  await page.getByPlaceholder('Search icons').focus()
  await expect(remove(page, 'AWS Lambda')).toHaveCSS('opacity', '1')
})

test('the Favorite toggle works from the keyboard with Enter and Space', async ({ page }) => {
  await openSearch(page, 'lambda')

  // Tab from the card's checkbox reaches the Favorite toggle next.
  await select(page, 'AWS Lambda').focus()
  await page.keyboard.press('Tab')
  await expect(add(page, 'AWS Lambda')).toBeFocused()

  await page.keyboard.press('Enter')
  await expect(remove(page, 'AWS Lambda')).toHaveAttribute('aria-pressed', 'true')
  await expect(remove(page, 'AWS Lambda')).toBeFocused()

  await page.keyboard.press('Space')
  await expect(add(page, 'AWS Lambda')).toHaveAttribute('aria-pressed', 'false')

  // Neither key fell through to the card and opened the detail panel.
  await expect(page).not.toHaveURL(/[?&]icon=/)
})

test('keys on a control inside a card act on that control, not the card', async ({ page }) => {
  await openSearch(page, 'lambda')

  await select(page, 'AWS Lambda').focus()
  await page.keyboard.press('Enter')

  await expect(
    page.getByRole('button', { name: 'Deselect AWS Lambda', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText('1 selected')).toBeVisible()
  await expect(page).not.toHaveURL(/[?&]icon=/)
})

test('a corrupted saved value loads as no Favorites', async ({ page }) => {
  await openSearch(page, 'lambda')
  await page.evaluate(() => localStorage.setItem('aws-icons:favorites', '{not json'))

  await page.reload()

  await expect(add(page, 'AWS Lambda')).toHaveAttribute('aria-pressed', 'false')
  await expect(page.getByRole('button', { name: /from favorites$/ })).toHaveCount(0)

  // And favoriting still works afterwards.
  await add(page, 'AWS Lambda').click()
  await expect(remove(page, 'AWS Lambda')).toHaveAttribute('aria-pressed', 'true')
})
