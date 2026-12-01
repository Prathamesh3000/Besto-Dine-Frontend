// Unticked, optional "offers" consent checkbox. Wording and version come
// from the server (GET /followup/consent-text); if that fails nothing is
// rendered, so we never show invented wording.
import React, { useEffect, useState } from 'react';
import { getConsentText } from '../../utils/followupConsentApi';
import { getActiveTenantSlug } from '../../utils/tenant';

const cache = new Map(); // slug -> Promise<{version,text}|null>

function loadText() {
    let slug = '';
    try { slug = getActiveTenantSlug() || ''; } catch { slug = ''; }
    if (!cache.has(slug)) {
        const p = getConsentText()
            .then((d) => (d && d.success !== false && d.text ? { version: d.version, text: d.text } : null))
            .catch(() => null);
        cache.set(slug, p);
        // Do not cache failures: allow a retry on the next mount.
        p.then((v) => { if (!v && cache.get(slug) === p) cache.delete(slug); });
    }
    return cache.get(slug);
}

export default function FollowupConsentCheckbox({
    value = false, onChange, disabled = false, variant = 'default', id = 'followup-consent', showText = false,
    label,
}) {
    const [consent, setConsent] = useState(null);

    useEffect(() => {
        let alive = true;
        loadText().then((c) => { if (alive) setConsent(c); });
        return () => { alive = false; };
    }, []);

    if (!consent) return null;

    const small = variant === 'compact';
    return (
        <div className={small ? 'mt-3' : ''}>
            <label htmlFor={id} className={`flex items-start gap-2 select-none ${disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}>
                <input
                    id={id}
                    type="checkbox"
                    checked={!!value}
                    disabled={disabled}
                    onChange={(e) => onChange && onChange(e.target.checked, consent.version)}
                    className="mt-1 w-4 h-4 rounded border-[#D4D7CE] text-[#FF9B0B] focus:ring-[#FF9B0B]"
                />
                <span className={`${small ? 'text-[11px]' : 'text-[12px]'} text-[#645E66] leading-[1.5]`}>
                    {label || consent.text}
                </span>
            </label>
            {showText && label && (
                <p className="ml-6 mt-1 text-[11px] text-[#8D848F] leading-[1.4]">{consent.text}</p>
            )}
        </div>
    );
}
