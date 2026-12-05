import { expect, test, type Page } from '@playwright/test'
import { add, remove } from './helpers'

const LAMBDA = 'service:Arch_Compute:AWS-Lambda'

const panel = (page: Page) => page.getByRole('complementary')
const grid = (page: Page) => page.getByRole('main')

/** Search "lambda" with AWS Lambda open in the detail panel. */
async function openLambda(page: Page) {
  await page.goto(`/?q=lambda&icon=${encodeURIComponent(LAMBDA)}`)
  await expect(panel(page).getByRole('heading', { name: 'AWS Lambda', exact: true })).toBeVisible()
}

test('the detail panel has a Favorite toggle with the card\'s labels and state', async ({ page }) => {
  await openLambda(page)

  const toggle = add(panel(page), 'AWS Lambda')
  await expect(toggle).toHaveAttribute('aria-pressed', 'false')
  await expect(toggle.locator('svg')).toHaveAttribute('fill', 'none')

  await toggle.click()
  await expect(remove(panel(page), 'AWS Lambda')).toHaveAttribute('aria-pressed', 'true')
  await expect(remove(panel(page), 'AWS Lambda').locator('svg')).toHaveAttribute('fill', 'currentColor')
  // Favoriting doesn't close the panel.
  await expect(page.getByRole('button', { name: 'Close details' })).toBeVisible()
})

test('favoriting in the panel fills the card\'s toggle', async ({ page }) => {
  await openLambda(page)

  await add(panel(page), 'AWS Lambda').click()

  await expect(remove(grid(page), 'AWS Lambda')).toHaveAttribute('aria-pressed', 'true')
})

test('favoriting on the card fills the panel\'s toggle, both ways', async ({ page }) => {
  await openLambda(page)

  await add(grid(page), 'AWS Lambda').click()
  await expect(remove(panel(page), 'AWS Lambda')).toHaveAttribute('aria-pressed', 'true')

  await remove(grid(page), 'AWS Lambda').click()
  await expect(add(panel(page), 'AWS Lambda')).toHaveAttribute('aria-pressed', 'false')
})

test('the panel\'s state survives a reload with the panel open', async ({ page }) => {
  await openLambda(page)
  await add(panel(page), 'AWS Lambda').click()

  await page.reload()

  await expect(panel(page).getByRole('heading', { name: 'AWS Lambda', exact: true })).toBeVisible()
  await expect(remove(panel(page), 'AWS Lambda')).toHaveAttribute('aria-pressed', 'true')
})

test('the panel\'s toggle works from the keyboard with Enter and Space', async ({ page }) => {
  await openLambda(page)

  await add(panel(page), 'AWS Lambda').focus()
  await page.keyboard.press('Enter')
  await expect(remove(panel(page), 'AWS Lambda')).toHaveAttribute('aria-pressed', 'true')
  await expect(remove(panel(page), 'AWS Lambda')).toBeFocused()

  await page.keyboard.press('Space')
  await expect(add(panel(page), 'AWS Lambda')).toHaveAttribute('aria-pressed', 'false')

  // The panel stays open and on the same Icon.
  await expect(page).toHaveURL(new RegExp(`icon=${encodeURIComponent(LAMBDA)}`))
  await expect(page.getByRole('button', { name: 'Close details' })).toBeVisible()
})
