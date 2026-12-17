import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ColumnDef } from "@tanstack/react-table";
import { Download, Search, Sparkles, UserPlus, X } from "lucide-react";
import { DoctorDatasetAnalytics, DoctorDatasetAnalyticsData } from "../../components/DoctorDatasetAnalytics";
import { DataTable } from "../../components/ui/DataTable";
import { EmptyState, LoadingSkeleton, RiskBadge, StatusBanner } from "../../components/UIPrimitives";
import { useDataMode } from "../../context/ModeContext";
import { DEMO_PATIENTS, generateSingleDemoProfile } from "../../data/demoPatients";
import { api } from "../../services/api";
import { PatientSummaryRow } from "../../types/api";

const CONDITION_LABELS: Record<string, string> = {
  lasi_glycemic_screening: "Blood Sugar Concern",
  lasi_bp_screening: "Blood Pressure Concern",
  lasi_spirometry_screening: "Breathing / Lung Concern",
  hdhi_in_hospital_mortality: "Heart Condition Concern",
};

function conditionFor(row: PatientSummaryRow): string {
  if (row.risk_category === "Unavailable" || row.risk_score === null) return "Needs More Information";
  const key = (row.assessment_type || "").toLowerCase();
  if (key.includes("glycemic") || key.includes("diabet")) return "Blood Sugar Concern";
  if (key.includes("blood pressure") || key.includes("bp")) return "Blood Pressure Concern";
  if (key.includes("spirometry") || key.includes("airflow") || key.includes("lung")) return "Breathing / Lung Concern";
  if (key.includes("cardiac") || key.includes("heart")) return "Heart Condition Concern";
  const target = (row.prediction_target || "").toLowerCase();
  if (target.includes("hba1c") || target.includes("glycemic")) return "Blood Sugar Concern";
  if (target.includes("blood pressure")) return "Blood Pressure Concern";
  if (target.includes("airflow") || target.includes("fev1")) return "Breathing / Lung Concern";
  if (target.includes("cardiac") || target.includes("deterioration")) return "Heart Condition Concern";
  return "General Health Check";
}

export const DoctorPatients: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { isDemo } = useDataMode();

  const [tab, setTab] = useState<"patients" | "research_demo">("patients");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [riskFilter, setRiskFilter] = useState("All");
  const [priorityFilter, setPriorityFilter] = useState("All");
  const [addOpen, setAddOpen] = useState(searchParams.get("add") === "1");
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPass, setNewPass] = useState("TempPass123!");
  const [newAge, setNewAge] = useState("");
  const [newSex, setNewSex] = useState("Female");
  const [newArea, setNewArea] = useState("Urban");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [demoRoster, setDemoRoster] = useState<PatientSummaryRow[]>(() => DEMO_PATIENTS.map((d) => d.summary));

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 200);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    if (searchParams.get("add") === "1") setAddOpen(true);
  }, [searchParams]);

  const liveQuery = useQuery({
    queryKey: ["doctor", "patients", debouncedSearch, riskFilter, isDemo],
    enabled: !isDemo,
    queryFn: () => {
      const qs = new URLSearchParams();
      if (debouncedSearch) qs.set("search", debouncedSearch);
      if (riskFilter !== "All") qs.set("risk_category", riskFilter);
      return api.get<PatientSummaryRow[]>(`/api/v1/doctor/patients?${qs.toString()}`);
    },
  });

  const researchQuery = useQuery({
    queryKey: ["doctor", "dataset-analytics"],
    enabled: tab === "research_demo",
    queryFn: () => api.get<DoctorDatasetAnalyticsData>("/api/v1/doctor/dataset-analytics"),
  });

  const rows = useMemo(() => {
    const base = isDemo ? demoRoster : liveQuery.data || [];
    return base.filter((p) => {
      const matchesRisk = riskFilter === "All" || p.risk_category === riskFilter;
      const matchesPrio = priorityFilter === "All" || p.priority_status === priorityFilter;
      const q = debouncedSearch.toLowerCase();
      const matchesQ =
        !q ||
        p.full_name.toLowerCase().includes(q) ||
        p.patient_code.toLowerCase().includes(q) ||
        p.patient_id.toLowerCase().includes(q);
      return matchesRisk && matchesPrio && matchesQ;
    });
  }, [isDemo, demoRoster, liveQuery.data, riskFilter, priorityFilter, debouncedSearch]);

  const handleRegisterNewPatient = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);

    if (isDemo) {
      const gen = generateSingleDemoProfile(300 + demoRoster.length);
      gen.summary.full_name = newName.trim() || gen.summary.full_name;
      gen.summary.age = newAge ? Number(newAge) : gen.summary.age;
      gen.summary.sex = newSex;
      gen.summary.residence_type = newArea;
      setDemoRoster((prev) => [gen.summary, ...prev]);
      setAddOpen(false);
      setMsg(`Sample profile created for ${gen.summary.full_name} (${gen.summary.patient_code}).`);
      return;
    }

    try {
      // Register through existing public patient registration without replacing doctor's stored session
      const base = import.meta.env.VITE_API_BASE_URL || "";
      const res = await fetch(`${base}/api/v1/auth/register/patient`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: newName.trim(),
          email: newEmail.trim(),
          password: newPass,
          age: newAge ? Number(newAge) : null,
          sex: newSex,
          residence_type: newArea,
          preferred_language: "en",
          consent_clinical_monitoring: true,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.detail || `Failed to create patient (${res.status})`);
      }
      setAddOpen(false);
      setSearchParams({});
      setNewName("");
      setNewEmail("");
      setNewAge("");
      setMsg(
        "Patient account created in database. Ask the patient to book an appointment or grant record-sharing consent to link to your clinical list."
      );
      liveQuery.refetch();
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Could not register patient.");
    }
  };

  const exportCsv = () => {
    const header = ["Patient Code", "Name", "Age", "Sex", "Health Focus", "Risk Score", "Risk Category"];
    const lines = rows.map((r) => [
      r.patient_code,
      `"${r.full_name.replace(/"/g, '""')}"`,
      r.age ?? "",
      r.sex ?? "",
      `"${conditionFor(r)}"`,
      r.risk_score ?? "",
      r.risk_category,
    ]);
    const csv = [header.join(","), ...lines.map((l) => l.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `medivance_patients_${isDemo ? "demo" : "live"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const columns: ColumnDef<PatientSummaryRow>[] = [
    { accessorKey: "patient_code", header: "Patient ID" },
    {
      accessorKey: "full_name",
      header: "Name",
      cell: ({ row }) => <span className="font-semibold text-[#0F172A] dark:text-white">{row.original.full_name}</span>,
    },
    { accessorKey: "age", header: "Age", cell: ({ row }) => row.original.age ?? "—" },
    { accessorKey: "sex", header: "Gender", cell: ({ row }) => row.original.sex ?? "—" },
    {
      id: "assessment",
      header: "Assessment Type",
      accessorFn: (r) => r.assessment_type || r.prediction_target || "Screening",
    },
    {
      accessorKey: "risk_score",
      header: "Risk Score",
      cell: ({ row }) => (
        <span className="font-bold">
          {row.original.risk_score !== null ? `${row.original.risk_score}/100` : "—"}
        </span>
      ),
    },
    {
      id: "condition",
      header: "Condition Driving Risk",
      accessorFn: (r) => conditionFor(r),
      cell: ({ row }) => (
        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-[#0F172A] dark:bg-slate-800 dark:text-slate-200">
          {conditionFor(row.original)}
        </span>
      ),
    },
    {
      accessorKey: "risk_category",
      header: "Risk Category",
      cell: ({ row }) => <RiskBadge category={row.original.risk_category} />,
    },
    {
      id: "action",
      header: "View",
      enableSorting: false,
      cell: ({ row }) => (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            navigate(`/doctor/patients/${row.original.patient_id}`);
          }}
          className="rounded-lg bg-primary-soft px-2.5 py-1 text-[11px] font-semibold text-primary-accent hover:bg-primary hover:text-white transition"
        >
          View
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#0F172A] dark:text-white">Patient Management</h1>
          <p className="text-xs text-[#64748B]">
            Select an existing patient to review their full health record, add a new patient, or explore de-identified research summaries.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl bg-white p-1 border border-slate-100 dark:bg-slate-900 dark:border-slate-800 text-xs">
            <button
              type="button"
              onClick={() => setTab("patients")}
              className={`rounded-lg px-3 py-1.5 font-semibold ${tab === "patients" ? "bg-primary text-white" : "text-muted"}`}
            >
              Operational Patients
            </button>
            <button
              type="button"
              onClick={() => setTab("research_demo")}
              className={`rounded-lg px-3 py-1.5 font-semibold ${tab === "research_demo" ? "bg-secondary text-white" : "text-muted"}`}
            >
              Research Summaries
            </button>
          </div>
        </div>
      </div>

      {msg && <StatusBanner type="success" message={msg} onDismiss={() => setMsg(null)} />}
      {err && <StatusBanner type="error" message={err} onDismiss={() => setErr(null)} />}

      {tab === "research_demo" ? (
        <div className="space-y-4">
          <div className="rounded-2xl bg-blue-50/70 p-4 text-xs text-blue-900 dark:bg-blue-950/30 dark:text-blue-200">
            <strong>Research Summaries:</strong> De-identified group-level health statistics from large population studies. Individual patients are never mixed with research data.
          </div>
          {researchQuery.isLoading ? (
            <LoadingSkeleton rows={4} />
          ) : researchQuery.data ? (
            <DoctorDatasetAnalytics data={researchQuery.data} />
          ) : (
            <EmptyState title="Research summaries unavailable" subtitle="Connect the clinic server to view population health study summaries." />
          )}
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4 shadow-sm border border-slate-100 dark:bg-slate-900 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-[#64748B] absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search Patient ID, code, or name..."
                  className="w-60 rounded-xl border border-slate-200 pl-8 pr-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <select
                value={riskFilter}
                onChange={(e) => setRiskFilter(e.target.value)}
                aria-label="Filter by risk category"
                className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="All">All Risks</option>
                <option value="High">High Risk</option>
                <option value="Medium">Medium Risk</option>
                <option value="Low">Low Risk</option>
                <option value="Unavailable">Unavailable</option>
              </select>
              <select
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                aria-label="Filter by review priority"
                className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="All">All Priorities</option>
                <option value="Urgent clinical review">Urgent clinical review</option>
                <option value="Priority review">Priority review</option>
                <option value="Follow-up recommended">Follow-up recommended</option>
                <option value="Routine review">Routine review</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isDemo && (
                <button
                  type="button"
                  onClick={() => {
                    const p = generateSingleDemoProfile(400 + demoRoster.length);
                    setDemoRoster((prev) => [p.summary, ...prev]);
                    setMsg(`Generated sample profile: ${p.summary.full_name} (${p.summary.patient_code})`);
                  }}
                  className="inline-flex items-center gap-1 rounded-xl bg-amber-100 px-3 py-1.5 text-xs font-semibold text-amber-800"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Generate Sample Profile</span>
                </button>
              )}
              <button
                type="button"
                onClick={exportCsv}
                disabled={rows.length === 0}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export CSV</span>
              </button>
              <button
                type="button"
                onClick={() => setAddOpen(true)}
                className="inline-flex items-center gap-1 rounded-xl bg-primary px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-primary-hover"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>Add New Patient</span>
              </button>
            </div>
          </div>

          {!isDemo && liveQuery.isLoading ? (
            <LoadingSkeleton rows={5} />
          ) : !isDemo && liveQuery.isError ? (
            <StatusBanner
              type="error"
              message={liveQuery.error instanceof Error ? liveQuery.error.message : "Failed to load patients."}
              onRetry={() => liveQuery.refetch()}
            />
          ) : rows.length === 0 ? (
            <EmptyState
              title="No matching patients found"
              subtitle={
                isDemo
                  ? "Adjust your search or filters."
                  : "Authorized patients appear here once they book an appointment or share consent. Sample records are shown in this preview for illustration."
              }
            />
          ) : (
            <DataTable
              data={rows}
              columns={columns}
              pageSize={10}
              onRowClick={(r) => navigate(`/doctor/patients/${r.patient_id}`)}
            />
          )}
        </>
      )}

      {addOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl dark:bg-slate-900 dark:border dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">Register New Patient</h2>
              <button type="button" onClick={() => { setAddOpen(false); setSearchParams({}); }} aria-label="Close">
                <X className="h-4 w-4 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleRegisterNewPatient} className="space-y-3 text-xs">
              <input type="text" required minLength={2} value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Patient Full Name" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
              {!isDemo && (
                <>
                  <input type="email" required value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="Patient Email Address" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
                  <input type="password" required minLength={8} value={newPass} onChange={(e) => setNewPass(e.target.value)} placeholder="Initial Password (min 8 chars)" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
                </>
              )}
              <div className="grid grid-cols-3 gap-2">
                <input type="number" min={18} max={120} value={newAge} onChange={(e) => setNewAge(e.target.value)} placeholder="Age" className="rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
                <select value={newSex} onChange={(e) => setNewSex(e.target.value)} className="rounded-xl border border-slate-200 px-2 py-2 text-sm dark:border-slate-700 dark:bg-slate-800">
                  <option value="Female">Female</option>
                  <option value="Male">Male</option>
                  <option value="Other">Other</option>
                </select>
                <select value={newArea} onChange={(e) => setNewArea(e.target.value)} className="rounded-xl border border-slate-200 px-2 py-2 text-sm dark:border-slate-700 dark:bg-slate-800">
                  <option value="Urban">Urban</option>
                  <option value="Rural">Rural</option>
                </select>
              </div>
              <button type="submit" className="w-full rounded-xl bg-primary py-2.5 font-semibold text-white hover:bg-primary-hover">
                {isDemo ? "Create Demo Patient" : "Register Patient"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
