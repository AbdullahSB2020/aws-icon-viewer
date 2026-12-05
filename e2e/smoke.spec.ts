import { expect, test } from '@playwright/test'

test('searching narrows the grid to matching icons', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('809 icons')).toBeVisible()

  await page.getByPlaceholder('Search icons').fill('lambda')

  const grid = page.getByRole('main')
  await expect(grid.getByText('AWS Lambda', { exact: true })).toBeVisible()
  await expect(grid.getByText('Amazon EC2', { exact: true })).toHaveCount(0)
  await expect(page).toHaveURL(/[?&]q=lambda\b/)
})
