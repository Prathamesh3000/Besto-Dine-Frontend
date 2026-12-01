import React, { useState, useRef } from 'react'
import { X, Upload, Download, AlertTriangle, CheckCircle, Loader, ArrowLeft } from 'lucide-react'
import api from '../../../utils/api'
import toast from 'react-hot-toast'
import ComboPreview from './ComboPreview'

// CSV bulk-import modal for /admin/menu → Combos tab. Mirrors the
// Single Dish / Inventory / Recipes import modals so admins get one
// consistent UX: download master template → pick file → REVIEW → import →
// per-row report.
//
// Picking a file calls POST /combos/import?preview=1, which parses the sheet
// exactly like the real import but writes nothing; the admin sees every combo
// as the customer will (menu card, click one for the full item page with what
// is included). Only the confirm button runs the real import.
//
// The backend RESOLVES each item name inside the `categories` cell against
// existing MenuItem docs and stamps menuItemId; unresolved names are shown as
// warnings in the review (the combo is still created without them).

const previewProps = (c) => ({
    name: c.name,
    description: c.description,
    images: c.images || [],
    vegType: c.vegType,
    price: c.price,
    originalPrice: c.originalPrice,
    discount: c.discount,
    discountType: c.discountType,
    serveUpto: c.serveUpto,
    isSpecial: c.isSpecial,
    isHealthy: c.isHealthy,
    availableDays: c.availableDays || [],
    startTime: c.startTime,
    endTime: c.endTime,
    categories: c.categories || [],
})

const BulkImportCombosModal = ({ onClose, onComplete }) => {
    const [file, setFile] = useState(null)
    const [busy, setBusy] = useState(false)
    const [review, setReview] = useState(null)
    const [selected, setSelected] = useState(0)
    const [result, setResult] = useState(null) // { created, errorCount, errors }
    const fileInputRef = useRef(null)

    const buildForm = (f) => {
        const fd = new FormData()
        fd.append('file', f)
        return fd
    }
    // Axios' default JSON Content-Type would stop multer seeing the multipart
    // boundary; `undefined` lets axios set it (same as the other import modals).
    const FORM = { headers: { 'Content-Type': undefined } }

    const runPreview = async (f) => {
        setBusy(true)
        setReview(null)
        setResult(null)
        try {
            const res = await api.post('/combos/import?preview=1', buildForm(f), FORM)
            setReview(res.data)
            setSelected(0)
        } catch (err) {
            toast.error(err.response?.data?.message || 'Could not read the file')
            setFile(null)
        } finally {
            setBusy(false)
        }
    }

    const handlePick = (e) => {
        const f = e.target.files?.[0]
        if (e.target) e.target.value = ''
        if (!f) return
        if (!f.name.toLowerCase().endsWith('.csv')) {
            toast.error('Please choose a .csv file')
            return
        }
        setFile(f)
        runPreview(f)
    }

    const handleImport = async () => {
        if (!file) return
        setBusy(true)
        try {
            const res = await api.post('/combos/import', buildForm(file), FORM)
            setResult(res.data)
            setReview(null)
            if (res.data?.created > 0) {
                toast.success(`${res.data.created} combo${res.data.created === 1 ? '' : 's'} imported`)
                onComplete?.()
            } else if (res.data?.errorCount > 0) {
                toast.error('No combos imported — see error list')
            } else if (res.data?.skippedCount > 0) {
                toast(`Nothing new — all ${res.data.skippedCount} rows already exist`, { icon: 'ℹ️' })
            }
        } catch (err) {
            toast.error(err.response?.data?.message || 'Import failed')
        } finally {
            setBusy(false)
        }
    }

    const backToPick = () => {
        setFile(null)
        setReview(null)
        setResult(null)
    }

    const handleDownloadTemplate = async () => {
        try {
            const res = await api.get('/combos/template', { responseType: 'blob' })
            const blob = new Blob([res.data], { type: 'text/csv;charset=utf-8' })
            const url = URL.createObjectURL(blob)
            const a = document.createElement('a')
            a.href = url
            a.download = 'combo-master-template.csv'
            document.body.appendChild(a)
            a.click()
            document.body.removeChild(a)
            URL.revokeObjectURL(url)
        } catch (err) {
            toast.error(err.response?.data?.message || 'Failed to download template')
        }
    }

    const items = review?.items || []
    const step = result ? 'done' : (review ? 'review' : 'pick')

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
            <div className={`bg-white rounded-2xl w-full ${step === 'review' ? 'max-w-[1040px]' : 'max-w-[620px]'} max-h-[92vh] flex flex-col shadow-xl relative`}>
                <div className="flex items-center justify-between p-6 pb-4 border-b border-gray-100 shrink-0">
                    <div>
                        <h2 className="text-[20px] font-bold text-[#1A181B] font-manrope">
                            {step === 'review' ? 'Review before importing' : 'Import Combos from CSV'}
                        </h2>
                        <p className="text-[13px] text-gray-500 font-manrope mt-1">
                            {step === 'review'
                                ? 'This is how each combo will look to customers. Nothing is added until you confirm.'
                                : <>Each combo bundles items from existing menu items grouped into categories like <span className="font-semibold"> Starter | Main Course | Dessert</span>.</>}
                        </p>
                    </div>
                    <button onClick={onClose} className="text-gray-400 hover:text-gray-600 transition-colors" aria-label="Close">
                        <X size={22} />
                    </button>
                </div>

                <div className="p-6 space-y-4 overflow-y-auto flex-1">
                    {step === 'pick' && (
                        <>
                            <button
                                onClick={handleDownloadTemplate}
                                className="w-full flex items-center justify-between gap-3 px-4 py-3 border border-orange-200 bg-orange-50 rounded-xl hover:bg-orange-100 transition-colors"
                            >
                                <div className="flex items-center gap-3">
                                    <Download size={18} className="text-orange-600" />
                                    <div className="text-left">
                                        <p className="text-[14px] font-bold text-[#1A181B] font-manrope">Download master template</p>
                                        <p className="text-[12px] text-gray-600 font-manrope">
                                            40 ready-made combos (Thalis, Biryani Meals, Burger Meals, Family Feasts, Kids, Kiosk, Brunch). Delete what you don't sell and edit prices.
                                        </p>
                                    </div>
                                </div>
                            </button>

                            <div className="rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-[12px] text-gray-600 font-manrope leading-relaxed">
                                <p className="font-semibold text-gray-700 mb-1">CSV columns</p>
                                <p>
                                    <span className="font-semibold">Required:</span> name, description, price, categories
                                    <br />
                                    <span className="font-semibold">Optional:</span> vegType, serveUpto, isSpecial, isHealthy, originalPrice, discount, discountType, availableDays, startTime, endTime, status, images
                                </p>
                                <p className="mt-2 text-gray-500">
                                    <span className="font-semibold">categories</span> format:
                                    <code className="ml-1 px-1.5 py-0.5 bg-white border border-gray-200 rounded text-[11px]">
                                        Starter=Paneer Tikka|Hara Bhara Kebab||Main Course=Dal Makhani|Butter Naan
                                    </code>
                                </p>
                                <p className="mt-1 text-gray-500">
                                    Item names must match existing menu items (case-insensitive). Import Single Dish menu first if items are missing.
                                </p>
                            </div>

                            <div
                                onClick={() => !busy && fileInputRef.current?.click()}
                                className="border-2 border-dashed border-gray-300 rounded-xl p-6 text-center cursor-pointer hover:border-orange-400 hover:bg-orange-50/40 transition-colors"
                            >
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept=".csv,text/csv"
                                    className="hidden"
                                    onChange={handlePick}
                                />
                                {busy ? (
                                    <div className="flex items-center justify-center gap-2 text-[#1A181B]">
                                        <Loader size={20} className="animate-spin text-orange-500" />
                                        <span className="font-manrope font-semibold text-[14px]">Reading {file?.name || 'file'}…</span>
                                    </div>
                                ) : (
                                    <div className="flex flex-col items-center gap-2 text-gray-500">
                                        <Upload size={28} className="text-gray-400" />
                                        <p className="font-manrope font-semibold text-[14px]">Click to select a .csv file</p>
                                        <p className="font-manrope text-[12px]">Max 2 MB · you can review every combo before it is added</p>
                                    </div>
                                )}
                            </div>
                        </>
                    )}

                    {step === 'review' && (
                        <>
                            <div className="flex flex-wrap items-center gap-2" data-testid="import-summary">
                                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-[13px] font-semibold text-emerald-700">
                                    <CheckCircle size={14} /> {review.willCreate} will be added
                                </span>
                                {review.skippedCount > 0 && (
                                    <span className="rounded-full bg-gray-100 px-3 py-1 text-[13px] font-semibold text-gray-600" title="A combo with this name already exists">
                                        {review.skippedCount} already exist (skipped)
                                    </span>
                                )}
                                {review.warnings?.length > 0 && (
                                    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-[13px] font-semibold text-amber-700">
                                        <AlertTriangle size={14} /> {review.warnings.length} with missing dishes
                                    </span>
                                )}
                                {review.errorCount > 0 && (
                                    <span className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-3 py-1 text-[13px] font-semibold text-red-600">
                                        <AlertTriangle size={14} /> {review.errorCount} row{review.errorCount === 1 ? '' : 's'} with errors (will not be added)
                                    </span>
                                )}
                            </div>

                            {items.length > 0 ? (
                                <>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 max-h-[340px] overflow-y-auto pr-1" data-testid="import-grid">
                                        {items.map((c, i) => (
                                            <button
                                                key={`${c.row}-${c.name}`}
                                                type="button"
                                                onClick={() => setSelected(i)}
                                                aria-pressed={selected === i}
                                                aria-label={`Preview ${c.name}`}
                                                className={`relative text-left rounded-2xl transition-shadow ${selected === i ? 'ring-2 ring-[#FE8301]' : 'hover:shadow-md'}`}
                                            >
                                                <span className="absolute top-2 right-2 z-10 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-semibold text-white">Row {c.row}</span>
                                                <ComboPreview {...previewProps(c)} showTabs={false} initialView="card" />
                                            </button>
                                        ))}
                                    </div>

                                    {items[selected] && (
                                        <div className="rounded-2xl border border-[#EAECF0] p-5" data-testid="import-detail">
                                            <p className="text-[12px] font-semibold uppercase tracking-wide text-[#98A2B3] mb-3">Item page · {items[selected].name}</p>
                                            <ComboPreview key={`${items[selected].row}-detail`} {...previewProps(items[selected])} showTabs={false} initialView="page" />
                                        </div>
                                    )}
                                </>
                            ) : (
                                <div className="rounded-xl border border-dashed border-gray-300 p-6 text-center text-[13px] text-gray-500 font-manrope">
                                    Nothing in this file can be added. Fix the rows below, or choose another file.
                                </div>
                            )}

                            {review.warnings?.length > 0 && (
                                <div className="rounded-xl border border-amber-100 overflow-hidden">
                                    <p className="px-4 py-2 bg-amber-50 text-[13px] font-bold text-amber-700 font-manrope">Added, but some dishes were not found on your menu</p>
                                    <ul className="max-h-[110px] overflow-y-auto divide-y divide-gray-100">
                                        {review.warnings.map((w, i) => (
                                            <li key={i} className="px-4 py-2 text-[13px] font-manrope"><span className="font-bold text-amber-700">Row {w.row}:</span> {w.message}</li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                            {review.errors?.length > 0 && (
                                <div className="rounded-xl border border-red-100 overflow-hidden">
                                    <p className="px-4 py-2 bg-red-50 text-[13px] font-bold text-red-700 font-manrope">Rows that will not be imported</p>
                                    <ul className="max-h-[140px] overflow-y-auto divide-y divide-gray-100">
                                        {review.errors.map((e, i) => (
                                            <li key={i} className="px-4 py-2 text-[13px] font-manrope">
                                                <span className="font-bold text-red-600">Row {e.row}:</span> {e.message}
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                            {review.skipped?.length > 0 && (
                                <div className="rounded-xl border border-gray-200 overflow-hidden">
                                    <p className="px-4 py-2 bg-gray-50 text-[13px] font-bold text-gray-700 font-manrope">Already on your menu (skipped)</p>
                                    <ul className="max-h-[110px] overflow-y-auto divide-y divide-gray-100">
                                        {review.skipped.map((e, i) => (
                                            <li key={i} className="px-4 py-2 text-[13px] font-manrope text-gray-600">Row {e.row}: {e.reason}</li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                        </>
                    )}

                    {step === 'done' && (
                        <div className="rounded-xl border border-gray-200 overflow-hidden">
                            <div className="px-4 py-3 bg-gray-50 border-b border-gray-200 flex items-center gap-2">
                                <CheckCircle size={18} className="text-emerald-600" />
                                <span className="font-manrope font-bold text-[14px] text-[#1A181B]">{result.created} created</span>
                                {result.skippedCount > 0 && (
                                    <span className="ml-2 text-[13px] text-[#6B7280] font-manrope" title="Rows whose combo already exists">
                                        {result.skippedCount} skipped (already exist)
                                    </span>
                                )}
                                {result.errorCount > 0 && (
                                    <span className="ml-2 inline-flex items-center gap-1 text-[13px] text-red-600 font-manrope">
                                        <AlertTriangle size={14} />
                                        {result.errorCount} error{result.errorCount === 1 ? '' : 's'}
                                    </span>
                                )}
                            </div>
                            {Array.isArray(result.errors) && result.errors.length > 0 && (
                                <ul className="max-h-[200px] overflow-y-auto divide-y divide-gray-100">
                                    {result.errors.map((e, i) => (
                                        <li key={i} className="px-4 py-2.5 text-[13px] font-manrope">
                                            <span className="font-bold text-red-600">Row {e.row}:</span>{' '}
                                            <span className="text-[#1A181B]">{e.message}</span>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    )}
                </div>

                <div className="p-6 pt-2 flex gap-3 shrink-0">
                    {step === 'review' && (
                        <button
                            onClick={backToPick}
                            disabled={busy}
                            className="flex-1 py-3 rounded-xl border border-gray-300 text-gray-600 font-bold text-[15px] hover:bg-gray-50 transition-colors font-manrope disabled:opacity-50 flex items-center justify-center gap-2"
                        >
                            <ArrowLeft size={16} /> Choose another file
                        </button>
                    )}
                    <button
                        onClick={onClose}
                        disabled={busy}
                        className="flex-1 py-3 rounded-xl border border-[#FE8301] text-[#FE8301] font-bold text-[15px] hover:bg-orange-50 transition-colors font-manrope disabled:opacity-50"
                    >
                        {step === 'done' ? 'Close' : 'Cancel'}
                    </button>
                    {step === 'review' && (
                        <button
                            onClick={handleImport}
                            disabled={busy || !review.willCreate}
                            className="flex-[1.4] py-3 rounded-xl bg-[#FE8301] text-white font-bold text-[15px] hover:bg-orange-600 transition-colors font-manrope disabled:opacity-50 flex items-center justify-center gap-2"
                        >
                            {busy && <Loader size={16} className="animate-spin" />}
                            {busy ? 'Importing...' : `Import ${review.willCreate} combo${review.willCreate === 1 ? '' : 's'}`}
                        </button>
                    )}
                </div>
            </div>
        </div>
    )
}

export default BulkImportCombosModal
