import React from 'react';

/** Helpful empty state: dashed card, short message, optional single action. */
const EmptyState = ({ title, message, action, className = '' }) => (
    <div className={`rounded-[24px] border border-dashed border-[#E5E0D8] bg-white px-6 py-10 text-center font-manrope ${className}`}>
        {title && <p className="text-[15px] font-[700] text-[#3B2A1A]">{title}</p>}
        {message && <p className="text-[13px] font-[600] text-[#8F6F50] mt-1">{message}</p>}
        {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
);

export default EmptyState;
