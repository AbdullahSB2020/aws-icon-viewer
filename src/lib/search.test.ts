import { describe, expect, it } from 'vitest'
import { icons } from '../data/manifest'
import { searchIcons } from './search'

const haystack = icons.map((i) => i.terms)
const names = (q: string) => searchIcons(icons, haystack, q).map((i) => i.name)

describe('searchIcons', () => {
  it('returns the whole pool, in order, for a blank query', () => {
    expect(searchIcons(icons, haystack, '')).toBe(icons)
    expect(searchIcons(icons, haystack, '   ')).toBe(icons)
  })

  it('ranks the service icon first for its name', () => {
    expect(names('lambda')[0]).toBe('AWS Lambda')
  })

  it('tolerates a single typo', () => {
    expect(names('lamdba')[0]).toBe('AWS Lambda')
  })

  it('matches names typed without spaces', () => {
    expect(names('awslambda')).toContain('AWS Lambda')
  })

  it('finds icons through hidden keywords', () => {
    expect(names('server')).toContain('Amazon EC2')
  })

  it('returns nothing when no icon matches', () => {
    expect(names('zzzqqq')).toEqual([])
  })
})
