import { expect, test, type Page } from '@playwright/test'
import { add, cardNames, favoritesRow, LAMBDA, LAMBDA_FUNCTION, NO_FAVORITES, remove, storedFavorites, storeRaw } from './helpers'

// Two tabs of the app in one browser, so they share localStorage.
async function twoTabs(page: Page, path = '/?q=lambda') {
  const other = await page.context().newPage()
  await page.goto(path)
  await other.goto(path)
  return other
}

test('favoriting in one tab shows the Icon as a Favorite in the other, without a reload', async ({ page }) => {
  const other = await twoTabs(page)

  await add(page, 'AWS Lambda').click()

  await expect(remove(other, 'AWS Lambda')).toHaveAttribute('aria-pressed', 'true')
  await expect(favoritesRow(other)).toHaveAccessibleName('Favorites 1')
})

test('unfavoriting in one tab shows the Icon as not a Favorite in the other', async ({ page }) => {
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
  expect(await storedFavorites(page)).toEqual([LAMBDA, LAMBDA_FUNCTION])
})

test('the other tab\'s Favorites view gains and loses cards live', async ({ page }) => {
  const other = await twoTabs(page)
  await other.goto('/?family=favorites')
  await expect(other.getByText(NO_FAVORITES)).toBeVisible()

  await add(page, 'AWS Lambda').click()
  await expect(cardNames(other)).toHaveText(['AWS Lambda'])

  await remove(page, 'AWS Lambda').click()
  await expect(other.getByText(NO_FAVORITES)).toBeVisible()
})

test("a change here keeps another tab's Favorite saved moments before, even before it arrives", async ({ page }) => {
  await page.goto('/?q=lambda')
  // Written from this page, so no storage event reaches it: like another tab
  // whose event hasn't arrived yet.
  await storeRaw(page, JSON.stringify([LAMBDA]))
  await expect(add(page, 'AWS Lambda')).toBeVisible()

  await add(page, 'AWS Lambda Lambda Function').click()

  expect(await storedFavorites(page)).toEqual([LAMBDA, LAMBDA_FUNCTION])
  await expect(remove(page, 'AWS Lambda')).toBeVisible()
})
