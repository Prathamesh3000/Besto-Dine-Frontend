import React, { useState } from 'react'
import { Copy, Check } from 'lucide-react'

// One-time secret panel: an API key or a webhook signing secret is shown
// exactly once, right after create / rotate. Closing it hides the value for good.
export default function DeveloperSecretReveal({ title, secret, hint, onClose, testId = 'dev-secret' }) {
    const [copied, setCopied] = useState(false)

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(secret)
            setCopied(true)
            setTimeout(() => setCopied(false), 2000)
        } catch {
            /* clipboard blocked: the value is selectable below */
        }
    }

    return (
        <div className="mb-5 rounded-[24px] border border-[#E5A100] bg-white p-4" role="alert" data-testid={testId}>
            <div className="text-[14px] font-[700] text-[#3B2A1A]">{title}</div>
            <p className="text-[13px] text-[#8F6F50] mb-2">{hint || 'Copy it now. For security it is shown only once and cannot be retrieved later.'}</p>
            <div className="flex items-center gap-2">
                <code className="flex-1 break-all rounded-full bg-white border border-[#E5E0D8] px-3 py-2 text-[13px] select-all" data-testid={`${testId}-value`}>{secret}</code>
                <button type="button" onClick={copy} className="inline-flex items-center gap-1 rounded-full border border-[#D96C00] bg-white px-3 py-2 text-[13px] font-[700] text-[#D96C00]">
                    {copied ? <Check size={14} /> : <Copy size={14} />}{copied ? 'Copied' : 'Copy'}
                </button>
                <button type="button" onClick={onClose} className="rounded-full bg-[#FE8301] hover:bg-[#D96C00] px-4 py-2 text-[13px] font-[700] text-white" data-testid={`${testId}-done`}>
                    I have saved it
                </button>
            </div>
        </div>
    )
}
