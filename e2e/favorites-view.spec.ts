import { expect, test, type Page } from '@playwright/test'

const LAMBDA = 'service:Arch_Compute:AWS-Lambda'
const S3 = 'service:Arch_Storage:Amazon-Simple-Storage-Service'
const AMI = 'resource:Res_Compute:Amazon-EC2_AMI'
const CLOUD = 'group:AWS-Cloud' // the only one of these with a dark Variant
const KVS_ANALYTICS = 'service:Arch_Analytics:Amazon-Kinesis-Video-Streams'

const sidebar = (page: Page) => page.getByRole('navigation')
const favoritesRow = (page: Page) => sidebar(page).getByRole('button', { name: /^Favorites \d+$/ })
const cardNames = (page: Page) => page.getByRole('main').locator('p[title]')
const headings = (page: Page) => page.getByRole('main').getByRole('heading', { level: 2 })
const add = (page: Page, name: string) =>
  page.getByRole('button', { name: `Add ${name} to favorites`, exact: true })
const remove = (page: Page, name: string) =>
  page.getByRole('button', { name: `Remove ${name} from favorites`, exact: true })

/** Save Favorites the way the app does, then open `path`. */
async function withFavorites(page: Page, ids: string[], path = '/?family=favorites') {
  await page.goto('/')
  await page.evaluate((v) => localStorage.setItem('aws-icons:favorites', v), JSON.stringify(ids))
  await page.goto(path)
}

const savedFavorites = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('aws-icons:favorites') ?? 'null'))

test('the Favorites row sits under "All icons" and counts live, from 0', async ({ page }) => {
  await page.goto('/?q=lambda')

  const rows = sidebar(page).getByRole('button')
  await expect(rows.nth(0)).toHaveAccessibleName('All icons 809')
  await expect(rows.nth(1)).toHaveAccessibleName('Favorites 0')

  await add(page, 'AWS Lambda').click()
  await expect(favoritesRow(page)).toHaveAccessibleName('Favorites 1')

  await remove(page, 'AWS Lambda').click()
  await expect(favoritesRow(page)).toHaveAccessibleName('Favorites 0')
})

test('the row opens the view in the URL, Back returns, and the URL opens it directly', async ({ page }) => {
  await withFavorites(page, [LAMBDA], '/')
  await expect(page.getByText('809 icons')).toBeVisible()

  await favoritesRow(page).click()
  await expect(page).toHaveURL(/[?&]family=favorites\b/)
  await expect(cardNames(page)).toHaveText(['AWS Lambda'])

  await page.goBack()
  await expect(page).not.toHaveURL(/family=favorites/)
  await expect(page.getByText('809 icons')).toBeVisible()

  await page.goto('/?family=favorites')
  await expect(cardNames(page)).toHaveText(['AWS Lambda'])
})

test('choosing another sidebar row leaves the view', async ({ page }) => {
  await withFavorites(page, [LAMBDA])

  await sidebar(page).getByRole('button', { name: /^Storage \d+$/ }).first().click()

  await expect(page).not.toHaveURL(/family=favorites/)
  await expect(cardNames(page).first()).not.toHaveText('AWS Lambda')
})

test('a deep link opens an Icon inside the view', async ({ page }) => {
  await withFavorites(page, [LAMBDA, S3], `/?family=favorites&icon=${encodeURIComponent(S3)}`)

  await expect(page.getByRole('button', { name: 'Close details' })).toBeVisible()
  await expect(page.getByRole('complementary').getByRole('heading', { level: 2 })).toHaveText(
    'Amazon Simple Storage Service',
  )
  await expect(cardNames(page)).toHaveCount(2)
})

test('the view lists only Favorites, from every Family, grouped like "All icons"', async ({ page }) => {
  // Saved in the opposite order to "All icons", to prove the view re-sorts.
  await withFavorites(page, [CLOUD, AMI, S3, LAMBDA])

  await expect(cardNames(page)).toHaveText([
    'AWS Lambda',
    'Amazon Simple Storage Service',
    'Amazon EC2 AMI',
    'AWS Cloud',
  ])
  await expect(headings(page)).toHaveText(['Compute1', 'Storage1', 'Compute1', 'Group icons1'])
})

test('search narrows the Favorites', async ({ page }) => {
  await withFavorites(page, [LAMBDA, S3])

  await page.getByPlaceholder('Search icons').fill('lambda')

  await expect(cardNames(page)).toHaveText(['AWS Lambda'])
  await expect(page).toHaveURL(/family=favorites/)
})

test('Dark-only narrows the Favorites to those with a dark Variant', async ({ page }) => {
  await withFavorites(page, [LAMBDA, CLOUD])

  await page.getByRole('button', { name: 'Has dark only' }).click()

  await expect(cardNames(page)).toHaveText(['AWS Cloud'])
})

test('the Size control stays enabled and applies in the view', async ({ page }) => {
  await withFavorites(page, [LAMBDA])
  const size16 = page.getByRole('button', { name: '16', exact: true })

  await expect(size16).toBeEnabled()
  await size16.click()

  const art = page.getByRole('main').locator('img').first()
  await expect(art).toHaveAttribute('src', /_16\.svg$/)
})

test('unfavoriting inside the view removes the card and updates the count', async ({ page }) => {
  await withFavorites(page, [LAMBDA, S3])
  await expect(favoritesRow(page)).toHaveAccessibleName('Favorites 2')

  await remove(page, 'AWS Lambda').click()

  await expect(cardNames(page)).toHaveText(['Amazon Simple Storage Service'])
  await expect(favoritesRow(page)).toHaveAccessibleName('Favorites 1')
})

test('with no Favorites, the view says so and links to "All icons"', async ({ page }) => {
  await page.goto('/?family=favorites')

  await expect(page.getByText('No favorites yet. Star an icon to keep it here.')).toBeVisible()
  await expect(page.getByText('No icons match those filters.')).toHaveCount(0)

  await page.getByRole('link', { name: 'Browse All icons' }).click()
  await expect(page).not.toHaveURL(/family=favorites/)
  await expect(page.getByText('809 icons')).toBeVisible()
})

test('a search that matches no Favorite shows the usual no-match message', async ({ page }) => {
  await withFavorites(page, [LAMBDA], '/?family=favorites&q=zzzqqq')

  await expect(page.getByText('No icons match those filters.')).toBeVisible()
  await expect(page.getByText(/No favorites yet/)).toHaveCount(0)
})

test('an id the AWS icon release lacks is hidden and not counted, but stays saved', async ({ page }) => {
  const RETIRED = 'service:Arch_Gone:Retired-Service'
  await withFavorites(page, [RETIRED, LAMBDA])

  await expect(cardNames(page)).toHaveText(['AWS Lambda'])
  await expect(favoritesRow(page)).toHaveAccessibleName('Favorites 1')

  await page.goto('/?q=storage')
  await add(page, 'Amazon Simple Storage Service').click()
  await expect(favoritesRow(page)).toHaveAccessibleName('Favorites 2')

  expect(await savedFavorites(page)).toEqual([RETIRED, LAMBDA, S3])
})

test('favoriting one copy of a dual-category service shows only that copy', async ({ page }) => {
  await page.goto('/?family=service&cat=Arch_Analytics')

  await add(page, 'Amazon Kinesis Video Streams').click()
  await favoritesRow(page).click()

  await expect(cardNames(page)).toHaveText(['Amazon Kinesis Video Streams'])
  await expect(headings(page)).toHaveText(['Analytics1'])
  expect(await savedFavorites(page)).toEqual([KVS_ANALYTICS])
})
