// Pure helpers for the Due soon tab.
export const DUE_WINDOWS = [7, 14, 30]

/** 0 -> 'Today', 1 -> 'Tomorrow', n -> 'in n days'. */
export const dayLabel = (n) => (n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : `in ${n} days`)

export const kindLabel = (k) => (k === 'anniversary' ? 'Anniversary' : 'Birthday')

/** Group items by daysAway (ascending). Returns [{ daysAway, label, date, items }]. */
export function groupByDay(items) {
    const map = new Map()
    for (const it of items || []) {
        const n = Number(it.daysAway) || 0
        if (!map.has(n)) map.set(n, { daysAway: n, label: dayLabel(n), date: it.date, items: [] })
        map.get(n).items.push(it)
    }
    return [...map.values()].sort((a, b) => a.daysAway - b.daysAway)
}
