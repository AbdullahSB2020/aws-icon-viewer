import uFuzzy from '@leeoniya/ufuzzy'
import type { IconRecord } from '../types'

// Single-error tolerance per term (one insert/sub/transpose/delete). Anything
// looser turns short service names like "EC2" or "IAM" into noise.
const uf = new uFuzzy({ intraMode: 1, intraIns: 1, intraSub: 1, intraTrn: 1, intraDel: 1 })

/**
 * Ranked fuzzy search over the pre-built `terms` haystack.
 * `pool` and `haystack` must be index-parallel.
 */
export function searchIcons(
  pool: IconRecord[],
  haystack: string[],
  needle: string,
): IconRecord[] {
  const q = needle.trim()
  if (!q) return pool

  const [idxs, info, order] = uf.search(haystack, q, 1, 1e5)
  if (!idxs?.length) return []
  // Above infoThresh uFuzzy skips ranking and returns unsorted idxs.
  if (info && order) return order.map((o) => pool[info.idx[o]])
  return idxs.map((i) => pool[i])
}
