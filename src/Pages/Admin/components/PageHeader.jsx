import React from 'react';

/**
 * Shared page header: title + one-line purpose on the left, primary action(s) on the right.
 * Optional children render below (stat strip / filters).
 */
const PageHeader = ({ title, subtitle, actions, children, className = '' }) => (
    <div className={`mb-4 ${className}`}>
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
            <div className="min-w-0">
                <h1 className="font-manrope text-[20px] leading-[26px] font-[700] text-[#3B2A1A]">{title}</h1>
                {subtitle && (
                    <p className="font-manrope text-[13px] font-[600] text-[#8F6F50] mt-0.5">{subtitle}</p>
                )}
            </div>
            {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
        </div>
        {children}
    </div>
);

export default PageHeader;
