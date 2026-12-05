import { expect, test, type Page } from '@playwright/test'
import { add, remove, select, storedFavorites, withFavorites } from './helpers'

const LAMBDA = 'service:Arch_Compute:AWS-Lambda'
const NAMES = ['AWS Lambda', 'AWS Lambda Lambda Function', 'AWS IoT Lambda Function']

const favoriteAction = (page: Page) => page.getByRole('button', { name: /^Favorite(d)?$/ })
const deselect = (page: Page, name: string) =>
  page.getByRole('button', { name: `Deselect ${name}`, exact: true })

async function selectAll(page: Page, names: string[]) {
  for (const name of names) await select(page, name).click()
  await expect(page.getByText(`${names.length} selected`)).toBeVisible()
}

test('the selection bar offers "Favorite" only while Icons are selected', async ({ page }) => {
  await page.goto('/?q=lambda')
  await expect(favoriteAction(page)).toHaveCount(0)

  await select(page, 'AWS Lambda').click()

  await expect(favoriteAction(page)).toHaveText('Favorite')
  await expect(favoriteAction(page)).toBeEnabled()
})

test('"Favorite" makes every selected Icon a Favorite, mixed with existing ones, and keeps the Selection', async ({ page }) => {
  // AWS Lambda is already a Favorite; the other two aren't.
  await withFavorites(page, [LAMBDA], '/?q=lambda')
  await selectAll(page, NAMES)

  await favoriteAction(page).click()

  for (const name of NAMES) {
    await expect(remove(page, name)).toHaveAttribute('aria-pressed', 'true')
  }
  // Nothing was removed, Lambda keeps its place, and each id is stored once.
  const stored: string[] = await storedFavorites(page)
  expect(stored).toHaveLength(3)
  expect(stored[0]).toBe(LAMBDA)

  // The Selection is untouched, so the same Icons can still be zipped.
  await expect(page.getByText('3 selected')).toBeVisible()
  for (const name of NAMES) {
    await expect(deselect(page, name)).toHaveAttribute('aria-pressed', 'true')
  }
  await expect(page.getByRole('button', { name: 'SVGs' })).toBeEnabled()
})

test('once every selected Icon is a Favorite the action says so and does nothing', async ({ page }) => {
  await page.goto('/?q=lambda')
  await selectAll(page, NAMES.slice(0, 2))
  await favoriteAction(page).click()

  await expect(favoriteAction(page)).toHaveText('Favorited')
  await expect(favoriteAction(page)).toBeDisabled()

  // Unfavoriting one from its card makes the action available again, and
  // using it never takes anything away.
  await remove(page, 'AWS Lambda').click()
  await expect(favoriteAction(page)).toHaveText('Favorite')
  await favoriteAction(page).click()
  await expect(remove(page, 'AWS Lambda')).toHaveAttribute('aria-pressed', 'true')
  await expect(remove(page, 'AWS Lambda Lambda Function')).toHaveAttribute('aria-pressed', 'true')
})

test('Favorites added from the selection bar survive a reload', async ({ page }) => {
  await page.goto('/?q=lambda')
  await selectAll(page, NAMES)
  await favoriteAction(page).click()

  await page.reload()

  for (const name of NAMES) {
    await expect(remove(page, name)).toHaveAttribute('aria-pressed', 'true')
  }
  // Icons outside the Selection were left alone.
  await expect(add(page, 'Amazon Simple Storage Service S3 Object Lambda Access Points')).toHaveAttribute(
    'aria-pressed',
    'false',
  )
})
