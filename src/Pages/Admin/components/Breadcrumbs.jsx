import React from 'react'
import { Link } from 'react-router-dom'

// Single slim trail: Group › Page › Sub-page. `crumbs` from buildBreadcrumbs.
const Breadcrumbs = ({ crumbs }) => {
  if (!crumbs || crumbs.length === 0) return null
  return (
    <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 mb-3 text-[12px] font-[600] font-manrope text-[#8F6F50] overflow-x-auto no-scrollbar whitespace-nowrap">
      {crumbs.map((c, i) => {
        const last = i === crumbs.length - 1
        return (
          <React.Fragment key={`${c.label}-${i}`}>
            {i > 0 && <span aria-hidden="true" className="text-[#E5E0D8]">&rsaquo;</span>}
            {c.to && !last ? (
              <Link to={c.to} className="hover:text-[#3B2A1A] transition-colors">{c.label}</Link>
            ) : (
              <span aria-current={last ? 'page' : undefined} className={last ? 'text-[#3B2A1A]' : ''}>{c.label}</span>
            )}
          </React.Fragment>
        )
      })}
    </nav>
  )
}

export default Breadcrumbs
