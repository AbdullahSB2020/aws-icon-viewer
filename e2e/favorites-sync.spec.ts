import { expect, test, type Page } from '@playwright/test'
import { add, LAMBDA, remove, storedFavorites } from './helpers'

// Two tabs of the app in one browser, so they share localStorage.
async function twoTabs(page: Page, path = '/?q=lambda') {
  const other = await page.context().newPage()
  await page.goto(path)
  await other.goto(path)
  return other
}

const favoritesRow = (page: Page) =>
  page.getByRole('navigation').getByRole('button', { name: /^Favorites \d+$/ })

test('favoriting in one tab fills the star in the other, without a reload', async ({ page }) => {
  const other = await twoTabs(page)

  await add(page, 'AWS Lambda').click()

  await expect(remove(other, 'AWS Lambda')).toHaveAttribute('aria-pressed', 'true')
  await expect(favoritesRow(other)).toHaveAccessibleName('Favorites 1')
})

test('unfavoriting in one tab clears the star in the other', async ({ page }) => {
  const other = await twoTabs(page)
  await add(page, 'AWS Lambda').click()
  await expect(remove(other, 'AWS Lambda')).toBeVisible()

  await remove(other, 'AWS Lambda').click()

  await expect(add(page, 'AWS Lambda')).toHaveAttribute('aria-pressed', 'false')
  await expect(favoritesRow(page)).toHaveAccessibleName('Favorites 0')
})

test('a Favorite added in one tab is kept when the other tab writes next', async ({ page }) => {
  const other = await twoTabs(page)

  await add(page, 'AWS Lambda').click()
  await expect(remove(other, 'AWS Lambda')).toBeVisible()
  await add(other, 'AWS Lambda Lambda Function').click()

  await expect(remove(page, 'AWS Lambda Lambda Function')).toBeVisible()
  expect(await storedFavorites(page)).toEqual([LAMBDA, 'resource:Res_Compute:AWS-Lambda_Lambda-Function'])
})

test('the other tab\'s Favorites view gains and loses cards live', async ({ page }) => {
  const other = await twoTabs(page)
  await other.goto('/?family=favorites')
  await expect(other.getByText('No favorites yet. Star an icon to keep it here.')).toBeVisible()

  await add(page, 'AWS Lambda').click()
  await expect(other.getByRole('main').locator('p[title]')).toHaveText(['AWS Lambda'])

  await remove(page, 'AWS Lambda').click()
  await expect(other.getByText('No favorites yet. Star an icon to keep it here.')).toBeVisible()
})
