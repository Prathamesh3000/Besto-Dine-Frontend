import React, { useEffect, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { followupAPI } from '../../../utils/api'
import { PLACEHOLDERS } from './offerUtils'

const PREVIEW_DELAY = 400

// One message template: text box, placeholder chips, live preview, save, reset.
export default function TemplateEditor({ template, title, help, onSaved }) {
    const key = template.key
    const [body, setBody] = useState(template.body || '')
    const [saved, setSaved] = useState(template.body || '')
    const [isDefault, setIsDefault] = useState(!!template.isDefault)
    const [preview, setPreview] = useState('')
    const [error, setError] = useState('')
    const [busy, setBusy] = useState(false)
    const ta = useRef(null)
    const allowed = template.placeholders?.length ? template.placeholders : PLACEHOLDERS

    useEffect(() => {
        let alive = true
        const t = setTimeout(() => {
            followupAPI.previewTemplate({ key, body })
                .then(res => { if (alive) setPreview(res.data?.text || '') })
                .catch(() => { if (alive) setPreview('') })
        }, PREVIEW_DELAY)
        return () => { alive = false; clearTimeout(t) }
    }, [key, body])

    const insert = (name) => {
        const token = `{${name}}`
        const el = ta.current
        const start = el?.selectionStart ?? body.length
        const end = el?.selectionEnd ?? body.length
        const next = body.slice(0, start) + token + body.slice(end)
        setBody(next)
        requestAnimationFrame(() => {
            if (el) { el.focus(); el.setSelectionRange(start + token.length, start + token.length) }
        })
    }

    const save = async () => {
        setBusy(true); setError('')
        try {
            const res = await followupAPI.saveTemplate(key, body)
            const t = res.data?.template
            setSaved(t?.body ?? body); setIsDefault(!!t?.isDefault)
            if (t) onSaved?.({ ...t, key })
            toast.success('Message saved')
        } catch (err) {
            setError(err.response?.data?.message || 'Could not save the message.')
        } finally { setBusy(false) }
    }

    const reset = async () => {
        setBusy(true); setError('')
        try {
            const res = await followupAPI.resetTemplate(key)
            const t = res.data?.template
            if (t) { setBody(t.body); setSaved(t.body); setIsDefault(true) }
            if (t) onSaved?.({ ...t, key })
            toast.success('Message reset to the default')
        } catch (err) {
            setError(err.response?.data?.message || 'Could not reset the message.')
        } finally { setBusy(false) }
    }

    return (
        <section className="border border-[#E5E0D8] rounded-[20px] p-4 bg-white space-y-3" aria-label={title}>
            <div className="flex items-center justify-between">
                <h3 className="text-[14px] font-bold text-[#3B2A1A]">{title}</h3>
                {isDefault && <span className="text-[11px] px-2 py-0.5 rounded-full bg-white text-[#8F6F50] border border-[#D0D5DD]">Default</span>}
            </div>
            <p className="text-[12px] text-[#8F6F50]">{help}</p>
            <textarea ref={ta} aria-label={`${title} text`} rows={6} value={body} onChange={e => setBody(e.target.value)}
                className="w-full border border-[#E5E0D8] rounded-lg px-3 py-2 text-[13px] font-mono" />
            <div className="flex flex-wrap gap-2 items-center">
                <span className="text-[12px] text-[#8F6F50]">Insert:</span>
                {allowed.map(p => (
                    <button key={p} type="button" onClick={() => insert(p)} aria-label={`Insert ${p}`}
                        className="px-2 py-0.5 text-[12px] rounded-full bg-gray-100 text-gray-800 hover:bg-gray-200">{`{${p}}`}</button>
                ))}
            </div>
            <div>
                <p className="text-[12px] font-semibold text-[#8F6F50]">Preview</p>
                <pre className="whitespace-pre-wrap text-[13px] bg-green-50 border border-green-100 rounded-lg p-3 min-h-[3rem]" data-testid={`preview-${key}`}>{preview}</pre>
            </div>
            {error && <p className="text-red-600 text-[13px]" role="alert">{error}</p>}
            <div className="flex gap-2 justify-end">
                <button type="button" onClick={reset} disabled={busy} className="px-3 py-1.5 text-[12px] rounded-lg border border-[#E5E0D8] disabled:opacity-50">Reset to default</button>
                <button type="button" onClick={save} disabled={busy || body === saved} className="px-3 py-1.5 text-[12px] rounded-lg bg-[#FE8301] text-white disabled:opacity-50">Save message</button>
            </div>
        </section>
    )
}
