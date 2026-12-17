import React, { useMemo } from "react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { EmptyState, StatusBanner } from "../../components/UIPrimitives";
import { DEMO_PATIENTS } from "../../data/demoPatients";
import { useDataMode } from "../../context/ModeContext";

const inr = (n: number) => `Rs ${n.toLocaleString("en-IN")}`;

export const PatientClaims: React.FC = () => {
  const { isDemo } = useDataMode();

  const claims = useMemo(() => {
    // Once the server is connected this will read the signed-in patient's own claims;
    // in the preview it shows the sample patient's claim history.
    return DEMO_PATIENTS[0].claims;
  }, []);

  const summary = useMemo(() => {
    const totalBilled = claims.reduce((s, c) => s + c.billed_amount_inr, 0);
    const totalPaid = claims.reduce((s, c) => s + c.paid_amount_inr, 0);
    return {
      count: claims.length,
      totalBilled,
      totalPaid,
      yourShare: totalBilled - totalPaid,
      pending: claims.filter((c) => c.status === "Pending").length,
    };
  }, [claims]);

  const monthly = useMemo(() => {
    const map = new Map<string, { month: string; Billed: number; "Insurance Paid": number }>();
    claims.forEach((c) => {
      const m = new Date(c.service_date).toLocaleDateString("en-IN", { month: "short", year: "2-digit" });
      const entry = map.get(m) || { month: m, Billed: 0, "Insurance Paid": 0 };
      entry.Billed += c.billed_amount_inr;
      entry["Insurance Paid"] += c.paid_amount_inr;
      map.set(m, entry);
    });
    return [...map.values()].sort(
      (a, b) => new Date(`01 ${a.month}`).getTime() - new Date(`01 ${b.month}`).getTime()
    );
  }, [claims]);

  if (!isDemo) {
    return (
      <div className="space-y-6">
        <h1 className="text-xl font-bold text-[#0F172A] dark:text-white">My Claims</h1>
        <StatusBanner
          type="error"
          message="Claim statements are shown using sample records in this preview. Once the server is connected, your real insurance claim history will appear here."
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-[#0F172A] dark:text-white">My Claims</h1>
        <p className="text-xs text-[#64748B]">
          Your insurance claim statements and how much of each bill was covered (sample records).
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Claims Submitted", value: String(summary.count) },
          { label: "Total Billed", value: inr(summary.totalBilled) },
          { label: "Insurance Covered", value: inr(summary.totalPaid) },
          { label: "Your Share", value: inr(summary.yourShare), sub: summary.pending ? `${summary.pending} claim(s) pending` : undefined },
        ].map((c) => (
          <div key={c.label} className="rounded-2xl bg-white p-5 shadow-sm border border-slate-100 dark:bg-slate-900 dark:border-slate-800">
            <p className="text-xs text-[#64748B]">{c.label}</p>
            <p className="mt-1 text-xl font-bold text-ink dark:text-white">{c.value}</p>
            {c.sub && <p className="mt-0.5 text-[11px] text-[#64748B]">{c.sub}</p>}
          </div>
        ))}
      </div>

      <div className="rounded-2xl bg-white p-5 shadow-sm border border-slate-100 dark:bg-slate-900 dark:border-slate-800 space-y-2">
        <h2 className="text-sm font-bold">Billed vs Insurance Covered by Month</h2>
        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={monthly}>
              <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
              <XAxis dataKey="month" tick={{ fontSize: 10 }} />
              <YAxis tick={{ fontSize: 10 }} tickFormatter={(v: number) => `${Math.round(v / 1000)}k`} />
              <Tooltip formatter={(v: number | string) => inr(Number(v))} />
              <Legend wrapperStyle={{ fontSize: 10 }} />
              <Bar dataKey="Billed" fill="#1560BD" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Insurance Paid" fill="#16A34A" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="space-y-3">
        <h2 className="text-sm font-bold text-[#0F172A] dark:text-white">Claim Statements</h2>
        {claims.map((c) => {
          const coveredPct = Math.round((c.paid_amount_inr / c.billed_amount_inr) * 100);
          return (
            <div
              key={c.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4 shadow-sm border border-slate-100 dark:bg-slate-900 dark:border-slate-800"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#0F172A] dark:text-white">
                  {c.provider} · {c.claim_type}
                </p>
                <p className="text-xs text-[#64748B]">
                  {new Date(c.service_date).toLocaleDateString()} · {c.claim_id}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <div className="text-right">
                  <p className="text-xs font-semibold text-ink dark:text-white">{inr(c.billed_amount_inr)}</p>
                  <p className="text-[11px] text-[#64748B]">{coveredPct}% covered</p>
                </div>
                <span
                  className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                    c.status === "Pending"
                      ? "bg-amber-100 text-amber-700"
                      : c.status === "Denied"
                      ? "bg-red-100 text-red-700"
                      : "bg-green-100 text-green-700"
                  }`}
                >
                  {c.status}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
