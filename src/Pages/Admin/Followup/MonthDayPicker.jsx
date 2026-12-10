import React from 'react'
import { MONTH_NAMES, daysInMonth } from './followupUtils'

// Month + day only; a year is never collected. value: { month, day } | null.
export default function MonthDayPicker({ label, value, onChange, disabled, idPrefix }) {
    const month = value?.month || ''
    const day = value?.day || ''
    const set = (m, d) => {
        if (!m && !d) return onChange(null)
        const mm = Number(m) || ''
        const max = mm ? daysInMonth(mm) : 31
        onChange({ month: mm, day: d && Number(d) > max ? max : (Number(d) || '') })
    }
    const cls = 'border border-[#E5E0D8] rounded-lg px-2 py-1.5 text-[13px] bg-white disabled:bg-white disabled:text-[#8F6F50]'
    return (
        <fieldset className="flex flex-col gap-1">
            <legend className="text-[12px] font-semibold text-[#8F6F50] mb-1">{label}</legend>
            <div className="flex gap-2">
                <select aria-label={`${label} month`} id={`${idPrefix}-month`} className={cls} disabled={disabled} value={month}
                    onChange={e => set(e.target.value, day)}>
                    <option value="">Month</option>
                    {MONTH_NAMES.map((n, i) => <option key={n} value={i + 1}>{n}</option>)}
                </select>
                <select aria-label={`${label} day`} id={`${idPrefix}-day`} className={cls} disabled={disabled} value={day}
                    onChange={e => set(month, e.target.value)}>
                    <option value="">Day</option>
                    {Array.from({ length: month ? daysInMonth(month) : 31 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
                </select>
            </div>
        </fieldset>
    )
}
