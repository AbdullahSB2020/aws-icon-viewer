import type { Locator, Page } from '@playwright/test'

/** Mirrors the app's storage key; the app module can't be imported here (it reads window.localStorage on load). */
export const FAVORITES_KEY = 'aws-icons:favorites'

// A Favorite toggle, found by the label it has in each state. Pass a Locator to
// pick the card's toggle or the detail panel's when both are on screen.
type Scope = Page | Locator
export const add = (scope: Scope, name: string) =>
  scope.getByRole('button', { name: `Add ${name} to favorites`, exact: true })
export const remove = (scope: Scope, name: string) =>
  scope.getByRole('button', { name: `Remove ${name} from favorites`, exact: true })
export const select = (scope: Scope, name: string) =>
  scope.getByRole('button', { name: `Select ${name}`, exact: true })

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
