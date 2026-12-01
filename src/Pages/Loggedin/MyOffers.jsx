import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronLeft, Copy, Check, Ticket } from "lucide-react";
import toast from "react-hot-toast";
import { getMyOffers } from "../../utils/followupConsentApi";
import { formatValidity } from "../Admin/Followup/offerUtils";
import { formatCode } from "../Admin/Followup/redeemUtils";
import { termLines } from "./myOffersUtils";

function OfferCard({ offer }) {
  const [copied, setCopied] = useState(false);
  const display = formatCode(offer.code);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(display);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Could not copy. Please read the code out to our staff.");
    }
  };
  const lines = termLines(offer.terms);
  return (
    <li className="bg-white border border-[#F2F1FA] rounded-2xl p-4 space-y-3" data-testid="offer-card">
      {offer.restaurantName && <p className="text-[12px] text-[#7D7380]">{offer.restaurantName}</p>}
      <h2 className="text-[16px] font-semibold text-[#1A181B]">{offer.title}</h2>
      {offer.description && <p className="text-[13px] text-[#4B4450]">{offer.description}</p>}
      <div className="rounded-xl bg-[#FBFBFF] border border-dashed border-gray-300 p-3 text-center">
        <p className="text-[12px] text-[#7D7380]">Show this code to our staff</p>
        <p className="text-[28px] font-bold tracking-[0.15em] font-mono text-[#1A181B]" data-testid="offer-code">{display}</p>
        <button type="button" onClick={copy} className="mt-1 inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#1A181B] px-3 py-1.5 rounded-lg border border-gray-200">
          {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? "Copied" : "Copy code"}
        </button>
      </div>
      <p className="text-[12px] text-[#4B4450]">Valid: {formatValidity(offer.validFrom, offer.validTo)}</p>
      {lines.length > 0 && (
        <ul className="text-[12px] text-[#4B4450] list-disc pl-4" data-testid="offer-terms">
          {lines.map((l) => <li key={l}>{l}</li>)}
        </ul>
      )}
    </li>
  );
}

export default function MyOffers() {
  const navigate = useNavigate();
  const [offers, setOffers] = useState([]);
  const [state, setState] = useState("loading");

  const load = useCallback(() => {
    setState("loading");
    getMyOffers()
      .then((d) => { setOffers(d?.offers || []); setState("ready"); })
      .catch(() => setState("error"));
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);

  return (
    <div className="min-h-screen bg-[#FBFBFF] pb-24 sm:pb-28 font-nunito">
      <header className="sticky top-0 z-40 bg-white border-b border-gray-100 px-4 py-4 flex items-center gap-3">
        <button onClick={() => navigate(-1)} className="p-1 -ml-1 rounded-full hover:bg-gray-100" aria-label="Go back">
          <ChevronLeft size={22} />
        </button>
        <h1 className="text-[16px] font-semibold text-[#1A181B] leading-7">My offers</h1>
      </header>
      <main className="p-4 sm:p-6 max-w-xl mx-auto">
        {state === "loading" && <p className="text-center text-[13px] text-[#7D7380] py-12">Loading...</p>}
        {state === "error" && (
          <div className="text-center py-12 space-y-3" role="alert">
            <p className="text-[14px] text-[#4B4450]">We could not load your offers.</p>
            <button type="button" onClick={load} className="px-4 py-2 rounded-lg border border-gray-300 text-[13px]">Try again</button>
          </div>
        )}
        {state === "ready" && offers.length === 0 && (
          <div className="text-center py-12" data-testid="offers-empty">
            <Ticket size={32} className="mx-auto text-[#7D7380] mb-2" />
            <p className="text-[15px] font-semibold text-[#1A181B]">No offers right now</p>
          </div>
        )}
        {state === "ready" && offers.length > 0 && (
          <ul className="space-y-4">{offers.map((o) => <OfferCard key={o.voucherId || o.code} offer={o} />)}</ul>
        )}
      </main>
    </div>
  );
}
