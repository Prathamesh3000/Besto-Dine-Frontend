// Pure helpers for the customer My offers page.
const DAY_WORDS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const ORDER = [1, 2, 3, 4, 5, 6, 0];

/** terms -> short lines in plain words: 'At least 2 guests', 'Valid on Friday, Saturday'. */
export function termLines(terms) {
  const t = terms || {};
  const out = [];
  if (t.minGuests > 0) out.push(`At least ${t.minGuests} guest${t.minGuests === 1 ? "" : "s"}`);
  const days = [...new Set(t.daysOfWeek || [])].filter((d) => d >= 0 && d <= 6);
  if (days.length && days.length < 7) out.push(`Valid on ${ORDER.filter((d) => days.includes(d)).map((d) => DAY_WORDS[d]).join(", ")}`);
  if (t.note) out.push(t.note);
  return out;
}
