"use client";

import { useMemo, useRef, useState } from "react";

type Row = { invoice: string; customer: string; due: Date; amount: number };
type Parsed = { rows: Row[]; skipped: number; error: string };

const BUCKETS = ["Current", "1–30", "31–60", "61–90", "90+"] as const;

const SAMPLE = `Invoice,Customer,Invoice date,Due date,Open amount
DEMO-1001,Nile Travel Co.,2026-08-04,2026-09-03,4200.00
DEMO-1002,Nile Travel Co.,2026-10-12,2026-11-11,1850.50
DEMO-1003,Red Sea Tours,2026-07-01,2026-07-31,9600.00
DEMO-1004,Red Sea Tours,2026-11-02,2026-12-02,3100.00
DEMO-1005,Atlas Events,2026-09-20,2026-10-20,2740.00
DEMO-1006,Atlas Events,2026-10-28,2026-11-27,1320.00
DEMO-1007,Coral Airways Crew,2026-06-10,2026-07-10,5400.00
DEMO-1008,Coral Airways Crew,2026-09-01,2026-10-01,2250.00
DEMO-1009,Summit Conferences,2026-11-10,2026-12-10,7800.00
DEMO-1010,Summit Conferences,2026-08-22,2026-09-21,-600.00`;

const isoToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

function splitLine(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
      if (q && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else q = !q;
    } else if (c === sep && !q) {
      out.push(cur);
      cur = "";
    } else cur += c;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

function parseDate(s: string): Date | null {
  const t = s.trim();
  let m = t.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
  // Day first (dd/mm/yyyy), the format most hotel systems export.
  m = t.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (m) return new Date(+m[3], +m[2] - 1, +m[1]);
  return null;
}

function parseAmount(s: string): number | null {
  let t = s.replace(/[^\d.,()\-]/g, "");
  if (!t) return null;
  const neg = /^\(.*\)$/.test(t) || t.startsWith("-");
  t = t.replace(/[()\-]/g, "").replace(/,/g, "");
  const n = Number(t);
  return Number.isFinite(n) ? (neg ? -n : n) : null;
}

function parse(text: string): Parsed {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return { rows: [], skipped: 0, error: "Add a header row and at least one invoice." };
  const sep = lines[0].includes("\t") ? "\t" : lines[0].includes(";") ? ";" : ",";
  const head = splitLine(lines[0], sep).map((h) => h.toLowerCase());
  const find = (...keys: string[]) => head.findIndex((h) => keys.some((k) => h.includes(k)));
  const iDue = find("due");
  const iAmt = find("open", "balance", "outstanding", "amount");
  const iCust = find("customer", "client", "company", "account", "debtor");
  const iInv = head.findIndex((h) => /invoice|number|ref|^no\b/.test(h) && !h.includes("date"));
  if (iDue < 0 || iAmt < 0 || iCust < 0)
    return { rows: [], skipped: 0, error: "I need three columns: Customer, Due date and Open amount. Check the header row." };
  const rows: Row[] = [];
  let skipped = 0;
  for (const line of lines.slice(1)) {
    const c = splitLine(line, sep);
    const due = parseDate(c[iDue] ?? "");
    const amount = parseAmount(c[iAmt] ?? "");
    if (!due || amount === null || !c[iCust]) {
      skipped++;
      continue;
    }
    rows.push({ invoice: iInv >= 0 ? c[iInv] ?? "" : "", customer: c[iCust], due, amount });
  }
  return { rows, skipped, error: rows.length ? "" : "No valid invoices found. Dates should look like 2026-11-27 or 27/11/2026." };
}

const bucketOf = (daysLate: number) => (daysLate <= 0 ? 0 : daysLate <= 30 ? 1 : daysLate <= 60 ? 2 : daysLate <= 90 ? 3 : 4);
const money = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function AgingTool() {
  const [text, setText] = useState("");
  const [asOf, setAsOf] = useState(isoToday);
  const fileRef = useRef<HTMLInputElement>(null);

  const parsed = useMemo(() => (text.trim() ? parse(text) : null), [text]);

  const report = useMemo(() => {
    if (!parsed || !parsed.rows.length) return null;
    const ref = parseDate(asOf) ?? new Date();
    const by = new Map<string, number[]>();
    const total = [0, 0, 0, 0, 0];
    for (const r of parsed.rows) {
      const days = Math.round((ref.getTime() - r.due.getTime()) / 86400000);
      const b = bucketOf(days);
      if (!by.has(r.customer)) by.set(r.customer, [0, 0, 0, 0, 0]);
      by.get(r.customer)![b] += r.amount;
      total[b] += r.amount;
    }
    const customers = [...by.entries()]
      .map(([name, v]) => ({ name, v, sum: v.reduce((a, b) => a + b, 0) }))
      .sort((a, b) => b.sum - a.sum);
    const grand = total.reduce((a, b) => a + b, 0);
    return { customers, total, grand, over60: total[3] + total[4] };
  }, [parsed, asOf]);

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setText(await f.text());
  };

  const download = () => {
    if (!report) return;
    const q = (s: string) => `"${s.replace(/"/g, '""')}"`;
    const lines = [["Customer", ...BUCKETS, "Total"].join(",")];
    for (const c of report.customers) lines.push([q(c.name), ...c.v.map((n) => n.toFixed(2)), c.sum.toFixed(2)].join(","));
    lines.push(["Total", ...report.total.map((n) => n.toFixed(2)), report.grand.toFixed(2)].join(","));
    const url = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `ar-aging-${asOf}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="aging">
      <div className="aging-in">
        <div className="aging-bar">
          <button type="button" className="btn gold sm" onClick={() => setText(SAMPLE)}>
            Load sample data
          </button>
          <button type="button" className="btn ghost sm" onClick={() => fileRef.current?.click()}>
            Open a CSV file
          </button>
          <input ref={fileRef} type="file" accept=".csv,.txt,.tsv,text/csv" hidden onChange={(e) => onFile(e.target.files?.[0])} />
          <label className="aging-date">
            As of
            <input type="date" value={asOf} onChange={(e) => setAsOf(e.target.value)} />
          </label>
        </div>
        <textarea
          className="aging-text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          spellCheck={false}
          aria-label="Open invoices, one per line"
          placeholder={"Paste open invoices here, or load the sample.\n\nInvoice,Customer,Due date,Open amount\nINV-001,Example Travel,2026-10-15,1250.00"}
        />
        <p className="aging-note">
          Your data stays in this browser tab. Nothing is uploaded or stored.
          {parsed && parsed.skipped > 0 && <b> {parsed.skipped} line(s) skipped because a date or amount could not be read.</b>}
        </p>
        {parsed?.error && <p className="aging-err" role="alert">{parsed.error}</p>}
      </div>

      {report && (
        <div className="aging-out">
          <div className="aging-stats">
            <div>
              <small>Total receivable</small>
              <b>{money(report.grand)}</b>
            </div>
            <div>
              <small>Over 60 days</small>
              <b>{money(report.over60)}</b>
            </div>
            <div>
              <small>Share over 60 days</small>
              <b>{report.grand ? Math.round((report.over60 / report.grand) * 100) : 0}%</b>
            </div>
            <div>
              <small>Customers</small>
              <b>{report.customers.length}</b>
            </div>
          </div>
          <div className="aging-scroll">
            <table className="aging-table">
              <thead>
                <tr>
                  <th scope="col">Customer</th>
                  {BUCKETS.map((b) => (
                    <th scope="col" key={b}>{b}</th>
                  ))}
                  <th scope="col">Total</th>
                </tr>
              </thead>
              <tbody>
                {report.customers.map((c) => (
                  <tr key={c.name}>
                    <th scope="row">{c.name}</th>
                    {c.v.map((n, i) => (
                      <td key={i} className={n > 0 && i >= 3 ? "late" : undefined}>{n ? money(n) : "–"}</td>
                    ))}
                    <td>{money(c.sum)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row">Total</th>
                  {report.total.map((n, i) => (
                    <td key={i}>{money(n)}</td>
                  ))}
                  <td>{money(report.grand)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
          <button type="button" className="btn ghost sm" onClick={download}>
            Download as CSV
          </button>
        </div>
      )}
    </div>
  );
}
