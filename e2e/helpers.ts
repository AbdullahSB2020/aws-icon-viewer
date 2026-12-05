import type { Locator, Page } from '@playwright/test'

/** Mirrors the app's storage key; the app module can't be imported here (it reads window.localStorage on load). */
export const FAVORITES_KEY = 'aws-icons:favorites'

/** The Icon id most tests favorite: AWS Lambda, in the Service family. */
export const LAMBDA = 'service:Arch_Compute:AWS-Lambda'
/** "AWS Lambda Lambda Function", in the Resource family. */
export const LAMBDA_FUNCTION = 'resource:Res_Compute:AWS-Lambda_Lambda-Function'

/** What the Favorites view says when there are none. */
export const NO_FAVORITES = 'No favorites yet. Star an icon to keep it here.'

// The sidebar's Favorites row, named with its count ("Favorites 2").
export const favoritesRow = (page: Page) =>
  page.getByRole('navigation').getByRole('button', { name: /^Favorites \d+$/ })

// The names on the grid's cards, in order.
export const cardNames = (page: Page) => page.getByRole('main').locator('p[title]')

// Where to look: the whole page, or a Locator such as the grid or the detail
// panel when both show a control with the same label.
type Within = Page | Locator

// A Favorite toggle, found by the label it has in each state.
export const add = (within: Within, name: string) =>
  within.getByRole('button', { name: `Add ${name} to favorites`, exact: true })
export const remove = (within: Within, name: string) =>
  within.getByRole('button', { name: `Remove ${name} from favorites`, exact: true })

// A card's Selection checkbox, found by the label it has in each state.
export const select = (within: Within, name: string) =>
  within.getByRole('button', { name: `Select ${name}`, exact: true })
export const deselect = (within: Within, name: string) =>
  within.getByRole('button', { name: `Deselect ${name}`, exact: true })

/** Store Favorites in the browser the way the app does, then open `path`. */
export async function withFavorites(page: Page, ids: string[], path = '/?family=favorites') {
  await page.goto('/')
  await page.evaluate(([key, v]) => localStorage.setItem(key, v), [FAVORITES_KEY, JSON.stringify(ids)])
  await page.goto(path)
}

export const storedFavorites = (page: Page) =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null'), FAVORITES_KEY)

export const storeRaw = (page: Page, raw: string) =>
  page.evaluate(([key, v]) => localStorage.setItem(key, v), [FAVORITES_KEY, raw])
