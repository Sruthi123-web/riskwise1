import React, { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Check, CheckCircle2, Download, Play } from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  Bar as RBarChartBar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  Radar,
  RadarChart,
  PolarAngleAxis,
  PolarRadiusAxis,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { MessageContact, MessagesPanel } from "../../components/MessagesPanel";
import { ConfirmDialog, EmptyState, LoadingSkeleton, RiskBadge, RiskProgressRing, StatusBanner } from "../../components/UIPrimitives";
import { useDataMode } from "../../context/ModeContext";
import { DEMO_PATIENTS, DemoPatientRecord } from "../../data/demoPatients";
import { api } from "../../services/api";
import { PatientDetailWorkspace } from "../../types/api";

type TwinTab =
  | "overview"
  | "claims"
  | "ehr"
  | "clinical"
  | "labs"
  | "respiratory"
  | "behavioral"
  | "sdoh"
  | "utilization"
  | "risk"
  | "risk-calc"
  | "xai"
  | "care";

const TABS: Array<{ key: TwinTab; label: string }> = [
  { key: "overview", label: "Overview" },
  { key: "claims", label: "Claims Data" },
  { key: "ehr", label: "EHR Records" },
  { key: "clinical", label: "Clinical Information" },
  { key: "labs", label: "Laboratory Results" },
  { key: "respiratory", label: "Respiratory Health" },
  { key: "behavioral", label: "Behavioral & Wearables" },
  { key: "sdoh", label: "Living Conditions" },
  { key: "utilization", label: "Healthcare Utilization" },
  { key: "risk", label: "Risk Assessment" },
  { key: "risk-calc", label: "Risk Score Calculation" },
  { key: "xai", label: "Why This Score" },
  { key: "care", label: "Care Plan" },
];

const FieldCard: React.FC<{ label: string; value: unknown; unit?: string; source?: string }> = ({
  label,
  value,
  unit,
  source,
}) => {
  const display =
    value === null || value === undefined || value === ""
      ? "Not Available"
      : typeof value === "boolean"
      ? value
        ? "Yes"
        : "No"
      : `${value}${unit ? ` ${unit}` : ""}`;
  return (
    <div className="rounded-xl bg-canvas p-3 text-xs border border-line dark:bg-[#0B1220] dark:border-slate-700">
      <p className="text-muted">{label}</p>
      <p className="mt-0.5 font-semibold text-ink dark:text-white">{display}</p>
      {source && <p className="mt-1 text-[10px] text-primary-accent font-medium capitalize">{source.replace(/_/g, " ")}</p>}
    </div>
  );
};

export const DoctorPatientDetail: React.FC = () => {
  const { patientId } = useParams<{ patientId: string }>();
  const navigate = useNavigate();
  const { isDemo } = useDataMode();

  const [tab, setTab] = useState<TwinTab>("overview");
  const [detail, setDetail] = useState<PatientDetailWorkspace | null>(null);
  const [patientUserId, setPatientUserId] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Doctor verify inputs
  const [verifySbp, setVerifySbp] = useState("");
  const [verifyDbp, setVerifyDbp] = useState("");
  const [verifyHr, setVerifyHr] = useState("");
  const [verifyWeight, setVerifyWeight] = useState("");
  const [verifyHeight, setVerifyHeight] = useState("");

  // Care plan, triage, meds
  const [notes, setNotes] = useState("");
  const [followUp, setFollowUp] = useState("");
  const [requestedTests, setRequestedTests] = useState("");
  const [medName, setMedName] = useState("");
  const [medDose, setMedDose] = useState("");
  const [medTime, setMedTime] = useState("");
  const [priority, setPriority] = useState("Priority review");
  const [overrideReason, setOverrideReason] = useState("");
  const [confirmOverrideOpen, setConfirmOverrideOpen] = useState(false);

  // What-If Simulator
  const [selectedRiskIdx, setSelectedRiskIdx] = useState(0);
  const [simModel, setSimModel] = useState("lasi_glycemic_screening");
  const [simAge, setSimAge] = useState("");
  const [simBmi, setSimBmi] = useState("");
  const [simSbp, setSimSbp] = useState("");
  const [simDbp, setSimDbp] = useState("");
  const [simSmoking, setSimSmoking] = useState("never");
  const [simActive, setSimActive] = useState(true);
  const [simResult, setSimResult] = useState<any>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setSelectedRiskIdx(0);
    setSimResult(null);
    if (isDemo) {
      const target =
        (patientId && DEMO_PATIENTS.find((p) => p.summary.patient_id === patientId)) || DEMO_PATIENTS[0];
      const w = target.workspace;
      setDetail(w);
      setPriority(w.triage.priority_level);
      const pd = w.digital_twin.profile_data || {};
      setVerifySbp(pd.systolic_bp_mmhg ? String(pd.systolic_bp_mmhg) : "");
      setVerifyDbp(pd.diastolic_bp_mmhg ? String(pd.diastolic_bp_mmhg) : "");
      setVerifyHr(pd.heart_rate_bpm ? String(pd.heart_rate_bpm) : "");
      setVerifyWeight(pd.weight_kg ? String(pd.weight_kg) : "");
      setVerifyHeight(pd.height_cm ? String(pd.height_cm) : "");
      setSimAge(pd.age ? String(pd.age) : "55");
      setSimBmi(pd.bmi ? String(pd.bmi) : "25");
      setSimSbp(pd.systolic_bp_mmhg ? String(pd.systolic_bp_mmhg) : "");
      setSimDbp(pd.diastolic_bp_mmhg ? String(pd.diastolic_bp_mmhg) : "");
      setSimSmoking(pd.smoking_status ? String(pd.smoking_status) : "never");
      setSimActive(pd.physically_active_weekly !== undefined ? Boolean(pd.physically_active_weekly) : true);
      setError(null);
      setLoading(false);
      return;
    }

    if (!patientId || patientId.startsWith("demo-")) {
      try {
        const roster = await api.get<Array<{ patient_id: string }>>("/api/v1/doctor/patients");
        if (roster.length > 0) {
          navigate(`/doctor/patients/${roster[0].patient_id}`, { replace: true });
          return;
        }
        setDetail(null);
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not fetch patients.");
      } finally {
        setLoading(false);
      }
      return;
    }

    try {
      const [res, roster] = await Promise.all([
        api.get<PatientDetailWorkspace>(`/api/v1/doctor/patients/${patientId}`),
        api.get<Array<{ patient_id: string; user_id?: string }>>("/api/v1/doctor/patients").catch(() => []),
      ]);
      setDetail(res);
      const match = roster.find((r) => r.patient_id === patientId);
      if (match?.user_id) setPatientUserId(match.user_id);
      setPriority(res.triage?.priority_level || "Routine review");
      const pd = res.digital_twin?.profile_data || {};
      setVerifySbp(pd.systolic_bp_mmhg ? String(pd.systolic_bp_mmhg) : "");
      setVerifyDbp(pd.diastolic_bp_mmhg ? String(pd.diastolic_bp_mmhg) : "");
      setVerifyHr(pd.heart_rate_bpm ? String(pd.heart_rate_bpm) : "");
      setVerifyWeight(pd.weight_kg ? String(pd.weight_kg) : "");
      setVerifyHeight(pd.height_cm ? String(pd.height_cm) : "");
      setSimAge(pd.age ? String(pd.age) : "55");
      setSimBmi(pd.bmi ? String(pd.bmi) : "25");
      setSimSbp(pd.systolic_bp_mmhg ? String(pd.systolic_bp_mmhg) : "");
      setSimDbp(pd.diastolic_bp_mmhg ? String(pd.diastolic_bp_mmhg) : "");
      setSimSmoking(pd.smoking_status ? String(pd.smoking_status) : "never");
      setSimActive(pd.physically_active_weekly !== undefined ? Boolean(pd.physically_active_weekly) : true);
      if (res.risk_assessments?.[0]?.model_name) setSimModel(res.risk_assessments[0].model_name);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load patient record.");
    } finally {
      setLoading(false);
    }
  }, [isDemo, navigate, patientId]);

  useEffect(() => {
    load();
  }, [load]);

  const submitVerifyProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDemo || !patientId) {
      setStatusMsg("Preview only: measurements shown are samples and are not saved.");
      return;
    }
    try {
      await api.put(`/api/v1/doctor/patients/${patientId}/verify-profile`, {
        systolic_bp_mmhg: verifySbp ? Number(verifySbp) : null,
        diastolic_bp_mmhg: verifyDbp ? Number(verifyDbp) : null,
        heart_rate_bpm: verifyHr ? Number(verifyHr) : null,
        weight_kg: verifyWeight ? Number(verifyWeight) : null,
        height_cm: verifyHeight ? Number(verifyHeight) : null,
        mark_doctor_verified: true,
      });
      setStatusMsg("Clinical measurements verified and risk assessments refreshed.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not verify clinical profile.");
    }
  };

  const runSimulation = async () => {
    if (isDemo || !detail) {
      const orig = detail?.risk_assessments?.[0]?.risk_score ?? 45;
      const delta = (Number(simBmi || 25) - Number(detail?.digital_twin?.profile_data?.bmi || 25)) * 1.4 + (simSmoking === "current" ? 6 : 0) - (simActive ? 4 : 0);
      const sim = Math.round(Math.max(5, Math.min(95, orig + delta)));
      setSimResult({
        original_score: orig,
        original_category: orig >= 65 ? "High" : orig >= 35 ? "Medium" : "Low",
        simulated_score: sim,
        simulated_category: sim >= 65 ? "High" : sim >= 35 ? "Medium" : "Low",
        delta_score: Number((sim - orig).toFixed(1)),
        disclaimer: "This is a rough estimate for discussion only — it does not change the patient's record.",
      });
      return;
    }
    try {
      const res = await api.post(`/api/v1/doctor/patients/${patientId}/what-if`, {
        model_name: simModel,
        overrides: {
          age: simAge ? Number(simAge) : undefined,
          bmi: simBmi ? Number(simBmi) : undefined,
          sbp_mmhg: simSbp ? Number(simSbp) : undefined,
          dbp_mmhg: simDbp ? Number(simDbp) : undefined,
          smoking_status: simSmoking,
          physically_active_weekly: simActive,
        },
      });
      setSimResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Simulation unavailable.");
    }
  };

  if (loading) return <LoadingSkeleton rows={5} />;
  if (error && !detail) return <StatusBanner type="error" message={error} onRetry={load} />;
  if (!detail || !detail.digital_twin) {
    return (
      <EmptyState
        title="No active patient selected"
        subtitle="Select a patient from the Patients list to view their full record."
      />
    );
  }

  const pd = detail.digital_twin.profile_data || {};
  const pm = detail.digital_twin.provenance_map || {};
  const src = (k: string) => pm[k] || (isDemo ? "sample record" : "patient reported");
  const record = (isDemo && patientId && DEMO_PATIENTS.find((p) => p.summary.patient_id === patientId)) || null;
  const risks = detail.risk_assessments || [];
  const sortedScoredRisks = [...risks]
    .filter((r) => r.risk_score !== null && r.risk_score !== undefined)
    .sort((a, b) => new Date(b.assessed_at || 0).getTime() - new Date(a.assessed_at || 0).getTime());
  const headerRisk = sortedScoredRisks[0] || risks[0] || null;
  const headerScore = headerRisk?.risk_score !== null && headerRisk?.risk_score !== undefined ? Math.round(headerRisk.risk_score) : null;
  const headerCategory = headerScore !== null ? (headerRisk?.risk_category || "Unavailable") : "Unavailable";
  const headerCategoryText =
    headerCategory === "Unavailable"
      ? "Unavailable"
      : headerCategory === "Medium"
      ? "Moderate Risk"
      : `${headerCategory} Risk`;
  const headerCategoryColor =
    headerCategory === "High"
      ? "text-[#DC2626]"
      : headerCategory === "Medium" || headerCategory === "Moderate"
      ? "text-[#F59E0B]"
      : headerCategory === "Low"
      ? "text-[#16A34A]"
      : "text-slate-500 dark:text-slate-400";
  const headerAssessmentType =
    headerRisk?.prediction_target ||
    headerRisk?.model_name?.replace(/_/g, " ") ||
    "No assessment available";

  const latestRisk = risks[selectedRiskIdx] || risks[0] || null;
  const contacts: MessageContact[] = patientUserId
    ? [{ user_id: patientUserId, label: detail.patient.full_name, sublabel: detail.patient.patient_code }]
    : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link to="/doctor/patients" className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-primary-accent">
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Patients</span>
        </Link>

        {isDemo && (
          <select
            value={detail.patient.patient_id}
            onChange={(e) => navigate(`/doctor/patients/${e.target.value}`)}
            aria-label="Switch sample patient"
            className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800"
          >
            {DEMO_PATIENTS.map((d) => (
              <option key={d.summary.patient_id} value={d.summary.patient_id}>
                {d.summary.patient_code} · {d.summary.full_name} ({d.summary.risk_category})
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 rounded-2xl bg-surface p-5 shadow-sm border border-line dark:bg-[#131E30] dark:border-slate-800">
        <div className="min-w-0 space-y-2">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl font-bold text-ink dark:text-white">{detail.patient.full_name}</h1>
              <RiskBadge category={headerCategory} />
            </div>
            <p className="mt-1 text-xs text-muted">
              {detail.patient.patient_code} · Age {detail.patient.age ?? "—"} · {detail.patient.sex ?? "—"} ·{" "}
              {detail.patient.residence_type ?? "—"} · Priority: <strong>{detail.triage.priority_level}</strong>
            </p>
          </div>

          {!isDemo && patientId && (
            <button
              type="button"
              onClick={() => api.download(`/api/v1/doctor/patients/${patientId}/report-pdf`, `medivance_${detail.patient.patient_code}.pdf`)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-primary-hover transition"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download PDF Report</span>
            </button>
          )}
        </div>

        {/* Far-right Compact Latest Risk Indicator */}
        <button
          type="button"
          onClick={() => setTab("risk")}
          aria-label="Open Risk Assessment tab"
          className="flex items-center gap-3 self-start sm:self-center shrink-0 rounded-2xl border border-line bg-canvas/70 px-3.5 py-2.5 text-left hover:border-primary/50 hover:bg-primary-soft/50 focus:outline-none focus:ring-2 focus:ring-primary/30 dark:border-slate-700 dark:bg-[#0B1220] transition"
        >
          <RiskProgressRing score={headerScore} category={headerCategory} compact />
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-ink dark:text-white">
              {headerScore !== null ? `${headerScore} / 100` : "— / 100"}
            </p>
            <p className={`text-xs font-semibold ${headerCategoryColor}`}>{headerCategoryText}</p>
            <p className="text-[11px] text-muted truncate max-w-[190px]" title={headerAssessmentType}>
              {headerAssessmentType}
            </p>
          </div>
        </button>
      </div>

      {statusMsg && <StatusBanner type="success" message={statusMsg} onDismiss={() => setStatusMsg(null)} />}
      {error && <StatusBanner type="error" message={error} onDismiss={() => setError(null)} />}

      {/* Tab Navigation */}
      <div className="flex flex-wrap gap-1.5 border-b border-line pb-2 dark:border-slate-800">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
              tab === t.key ? "bg-primary text-white" : "text-muted hover:bg-white dark:hover:bg-[#131E30]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "overview" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 space-y-4">
            <div className="rounded-2xl bg-white p-5 shadow-sm border border-slate-100 dark:bg-slate-900 dark:border-slate-800 space-y-3">
              <h2 className="text-sm font-bold">Demographics &amp; Key Measurements</h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                <FieldCard label="Age" value={pd.age ?? detail.patient.age} unit="years" source={src("age")} />
                <FieldCard label="Gender" value={pd.sex ?? detail.patient.sex} source={src("sex")} />
                <FieldCard label="Residence" value={pd.residence_type ?? detail.patient.residence_type} source={src("residence_type")} />
                <FieldCard label="Blood Pressure" value={pd.systolic_bp_mmhg && pd.diastolic_bp_mmhg ? `${pd.systolic_bp_mmhg}/${pd.diastolic_bp_mmhg}` : null} unit="mmHg" source={src("systolic_bp_mmhg")} />
                <FieldCard label="Heart Rate" value={pd.heart_rate_bpm} unit="bpm" source={src("heart_rate_bpm")} />
                <FieldCard label="BMI" value={pd.bmi} unit="kg/m²" source={src("bmi")} />
              </div>
            </div>

            <div className="rounded-2xl bg-white p-5 shadow-sm border border-slate-100 dark:bg-slate-900 dark:border-slate-800 space-y-3">
              <h2 className="text-sm font-bold">Recorded Vitals Trajectory</h2>
              {detail.vitals_history.length === 0 ? (
                <p className="text-xs text-[#64748B]">Insufficient longitudinal observations.</p>
              ) : (
                <div className="h-48 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={detail.vitals_history.map((v) => ({ date: new Date(v.recorded_at).toLocaleDateString(), SBP: v.systolic_bp_mmhg, HR: v.heart_rate_bpm }))}>
                      <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 10 }} />
                      <Tooltip />
                      <Line type="monotone" dataKey="SBP" stroke="#1560BD" strokeWidth={2} />
                      <Line type="monotone" dataKey="HR" stroke="#3B82F6" strokeWidth={2} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-5 space-y-4">
            <form onSubmit={submitVerifyProfile} className="rounded-2xl bg-surface p-5 shadow-sm border border-line dark:bg-[#131E30] dark:border-slate-800 space-y-3">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-primary-accent" />
                <h2 className="text-sm font-bold">Verify / Record Vitals &amp; Trigger Assessment</h2>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                <input type="number" placeholder="SBP" value={verifySbp} onChange={(e) => setVerifySbp(e.target.value)} className="rounded-xl border border-line px-3 py-2 dark:border-slate-700 dark:bg-[#0B1220]" />
                <input type="number" placeholder="DBP" value={verifyDbp} onChange={(e) => setVerifyDbp(e.target.value)} className="rounded-xl border border-line px-3 py-2 dark:border-slate-700 dark:bg-[#0B1220]" />
                <input type="number" placeholder="HR" value={verifyHr} onChange={(e) => setVerifyHr(e.target.value)} className="rounded-xl border border-line px-3 py-2 dark:border-slate-700 dark:bg-[#0B1220]" />
                <input type="number" step="0.1" placeholder="Weight kg" value={verifyWeight} onChange={(e) => setVerifyWeight(e.target.value)} className="rounded-xl border border-line px-3 py-2 dark:border-slate-700 dark:bg-[#0B1220]" />
                <input type="number" step="0.1" placeholder="Height cm" value={verifyHeight} onChange={(e) => setVerifyHeight(e.target.value)} className="rounded-xl border border-line px-3 py-2 dark:border-slate-700 dark:bg-[#0B1220]" />
              </div>
              <button type="submit" className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary-hover">
                Save Doctor-Verified &amp; Assess
              </button>
            </form>

            <div className="rounded-2xl bg-white p-5 shadow-sm border border-slate-100 dark:bg-slate-900 dark:border-slate-800 space-y-2">
              <h2 className="text-sm font-bold">Data Quality &amp; Warnings</h2>
              <p className="text-xs">Record quality: <strong className="capitalize">{detail.data_quality.tier}</strong> ({detail.data_quality.completeness_pct}% recorded)</p>
              {detail.alerts.length > 0 && (
                <div className="space-y-1.5 pt-2">
                  {detail.alerts.slice(0, 3).map((a) => (
                    <div key={a.id} className="rounded-xl bg-red-50/70 p-2.5 text-xs text-[#DC2626] dark:bg-red-950/30">
                      <strong>{a.rule_code}:</strong> {a.message}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {contacts.length > 0 && <MessagesPanel contacts={contacts} title="Message Patient" />}
          </div>
        </div>
      )}

      {tab === "clinical" && (
        <div className="rounded-2xl bg-white p-5 shadow-sm border border-slate-100 dark:bg-slate-900 dark:border-slate-800 space-y-4">
          <h2 className="text-sm font-bold">Clinical Information &amp; Medical History</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <FieldCard label="Height" value={pd.height_cm} unit="cm" source={src("height_cm")} />
            <FieldCard label="Weight" value={pd.weight_kg} unit="kg" source={src("weight_kg")} />
            <FieldCard label="BMI" value={pd.bmi} unit="kg/m²" source={src("bmi")} />
            <FieldCard label="Waist / Hip" value={pd.waist_cm ? `${pd.waist_cm} / ${pd.hip_cm ?? "—"}` : null} unit="cm" source={src("waist_cm")} />
            <FieldCard label="Hypertension History" value={pd.diag_hypertension} source={src("diag_hypertension")} />
            <FieldCard label="Diabetes History" value={pd.diag_diabetes} source={src("diag_diabetes")} />
            <FieldCard label="Heart Disease" value={pd.diag_heart_disease} source={src("diag_heart_disease")} />
            <FieldCard label="Kidney Condition" value={pd.diag_ckd} source={src("diag_ckd")} />
          </div>
        </div>
      )}

      {tab === "labs" && (
        <div className="rounded-2xl bg-white p-5 shadow-sm border border-slate-100 dark:bg-slate-900 dark:border-slate-800 space-y-3">
          <h2 className="text-sm font-bold">Laboratory &amp; Biomarker Results</h2>
          {detail.labs.length === 0 ? (
            <EmptyState title="No laboratory measurements recorded" />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {detail.labs.map((l) => (
                <FieldCard key={l.id} label={l.test_name.toUpperCase().replace(/_/g, " ")} value={l.value_numeric} unit={l.unit} source={l.provenance || src(l.test_name)} />
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "respiratory" && (
        <div className="rounded-2xl bg-white p-5 shadow-sm border border-slate-100 dark:bg-slate-900 dark:border-slate-800 space-y-3">
          <h2 className="text-sm font-bold">Respiratory &amp; Spirometry Measurements</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <FieldCard label="FEV1" value={pd.fev1_liters} unit="L" source={src("fev1_liters")} />
            <FieldCard label="FVC" value={pd.fvc_liters} unit="L" source={src("fvc_liters")} />
            <FieldCard label="FEV1/FVC Ratio" value={pd.fev1_fvc_ratio} unit="%" source={src("fev1_fvc_ratio")} />
            <FieldCard label="Peak Expiratory Flow" value={pd.pef_l_min} unit="L/min" source={src("pef_l_min")} />
          </div>
        </div>
      )}

      {tab === "claims" && <ClaimsTab record={record} />}
      {tab === "ehr" && <EhrTab record={record} />}
      {tab === "behavioral" && <BehavioralTab record={record} />}

      {tab === "sdoh" && <SdohTab record={record} />}

      {tab === "utilization" && (
        <div className="rounded-2xl bg-white p-5 shadow-sm border border-slate-100 dark:bg-slate-900 dark:border-slate-800 space-y-3">
          <h2 className="text-sm font-bold">Healthcare Utilization (Survey-Reported vs Claims)</h2>
          <p className="text-xs text-[#64748B]">
            Survey-based healthcare utilization items are labeled explicitly and never represented as verified insurance claims.
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <FieldCard label="Outpatient Visits (12m)" value={pd.survey_outpatient_visits_12m} source="Survey Utilization" />
            <FieldCard label="Hospitalizations (12m)" value={pd.survey_hospitalizations_12m} source="Survey Utilization" />
            <FieldCard label="Insurance Coverage" value={pd.has_health_insurance} source={src("has_health_insurance")} />
          </div>
          {detail.documents.length > 0 && (
            <div className="pt-2 space-y-2">
              <h3 className="text-xs font-bold">Uploaded Medical Documents</h3>
              {detail.documents.map((d) => (
                <div key={d.id} className="flex justify-between rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-800">
                  <span className="font-semibold">{d.file_name}</span>
                  <span className="capitalize text-primary-accent">{d.document_type}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "risk" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="rounded-2xl bg-white p-5 shadow-sm border border-slate-100 dark:bg-slate-900 dark:border-slate-800 space-y-3">
            <h2 className="text-sm font-bold">Supported Outcome Assessments</h2>
            {risks.length === 0 ? (
              <EmptyState title="Assessment Unavailable" subtitle="Complete required clinical fields and verify vitals to trigger predictions." />
            ) : (
              risks.map((r, i) => (
                <div key={r.id || i} className="rounded-xl bg-slate-50 p-4 text-xs dark:bg-slate-800 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm">{r.prediction_target}</span>
                    <RiskBadge category={r.risk_category} />
                  </div>
                  <p>Score: <strong>{r.risk_score}/100</strong></p>
                  <p className="text-[#64748B]">{r.disclaimer}</p>
                </div>
              ))
            )}
          </div>

          <div className="rounded-2xl bg-white p-5 shadow-sm border border-slate-100 dark:bg-slate-900 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">What-If Preview</h2>
              <select value={simModel} onChange={(e) => setSimModel(e.target.value)} className="rounded-xl border border-slate-200 px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-800">
                <option value="lasi_glycemic_screening">Glycemic Risk</option>
                <option value="lasi_bp_screening">Elevated BP</option>
                <option value="lasi_spirometry_screening">Airflow Obstruction</option>
              </select>
            </div>
            <p className="text-xs text-[#64748B]">Exploratory estimate only — does not alter records or establish causality.</p>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <input type="number" value={simAge} onChange={(e) => setSimAge(e.target.value)} placeholder="Age" className="rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-800" />
              <input type="number" step="0.1" value={simBmi} onChange={(e) => setSimBmi(e.target.value)} placeholder="BMI" className="rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-800" />
              <input type="number" value={simSbp} onChange={(e) => setSimSbp(e.target.value)} placeholder="SBP" className="rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-800" />
              <select value={simSmoking} onChange={(e) => setSimSmoking(e.target.value)} className="rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-800">
                <option value="never">Never Smoked</option>
                <option value="former">Former Smoker</option>
                <option value="current">Current Smoker</option>
              </select>
            </div>
            <button type="button" onClick={runSimulation} className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary-hover">
              <Play className="h-3.5 w-3.5" />
              <span>Run Simulation</span>
            </button>
            {simResult && (
              <div className="rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-800 space-y-1">
                <p>Original: <strong>{simResult.original_score}</strong> → Simulated: <strong>{simResult.simulated_score}</strong> (Delta: {simResult.delta_score > 0 ? "+" : ""}{simResult.delta_score})</p>
                <p className="text-[#64748B]">{simResult.disclaimer}</p>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === "risk-calc" && <RiskScoreCalcTab record={record} />}

      {tab === "xai" && (
        <div className="rounded-2xl bg-white p-5 shadow-sm border border-slate-100 dark:bg-slate-900 dark:border-slate-800 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold">What Increased or Lowered the Risk</h2>
            {risks.length > 1 && (
              <select value={selectedRiskIdx} onChange={(e) => setSelectedRiskIdx(Number(e.target.value))} className="rounded-xl border border-slate-200 px-2.5 py-1 text-xs">
                {risks.map((r, i) => <option key={i} value={i}>Assessment {i + 1}</option>)}
              </select>
            )}
          </div>
          {!latestRisk ? (
            <EmptyState title="No risk explanations available" />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart layout="vertical" data={(latestRisk.top_factors || []).slice(0, 8)}>
                  <XAxis type="number" tick={{ fontSize: 10 }} />
                  <YAxis type="category" dataKey="label" width={150} tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Bar dataKey="shap_value" fill="#1560BD" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      )}

      {tab === "care" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (isDemo || !patientId) {
                setStatusMsg("Preview only: care plan is not saved in this preview.");
                return;
              }
              await api.post(`/api/v1/doctor/patients/${patientId}/care-plans`, {
                clinical_notes: notes,
                follow_up_instructions: followUp || null,
                requested_tests: requestedTests.split(",").map((s) => s.trim()).filter(Boolean),
              });
              setNotes("");
              setFollowUp("");
              setRequestedTests("");
              setStatusMsg("Care plan saved.");
              load();
            }}
            className="rounded-2xl bg-white p-5 shadow-sm border border-slate-100 dark:bg-slate-900 dark:border-slate-800 space-y-3"
          >
            <h2 className="text-sm font-bold">Add Care Plan &amp; Follow-up</h2>
            <textarea required rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Clinical notes..." className="w-full rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-700 dark:bg-slate-800" />
            <input type="text" value={followUp} onChange={(e) => setFollowUp(e.target.value)} placeholder="Follow-up instructions" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800" />
            <input type="text" value={requestedTests} onChange={(e) => setRequestedTests(e.target.value)} placeholder="Requested tests (comma-separated)" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800" />
            <button type="submit" className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary-hover">Save Care Plan</button>
          </form>

          <div className="space-y-4">
            <form onSubmit={(e) => { e.preventDefault(); setConfirmOverrideOpen(true); }} className="rounded-2xl bg-surface p-5 shadow-sm border border-line dark:bg-[#131E30] dark:border-slate-800 space-y-2.5">
              <h2 className="text-sm font-bold">Priority Override</h2>
              <select value={priority} onChange={(e) => setPriority(e.target.value)} className="w-full rounded-xl border border-line px-3 py-2 text-xs dark:border-slate-700 dark:bg-[#0B1220]">
                <option value="Routine review">Routine review</option>
                <option value="Follow-up recommended">Follow-up recommended</option>
                <option value="Priority review">Priority review</option>
                <option value="Urgent clinical review">Urgent clinical review</option>
              </select>
              <input type="text" required minLength={3} value={overrideReason} onChange={(e) => setOverrideReason(e.target.value)} placeholder="Reason for priority change" className="w-full rounded-xl border border-line px-3 py-2 text-xs dark:border-slate-700 dark:bg-[#0B1220]" />
              <button type="submit" className="rounded-xl border border-primary px-4 py-2 text-xs font-semibold text-primary-accent hover:bg-primary-soft">Update Priority</button>
            </form>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (isDemo || !patientId) {
                  setStatusMsg("Preview only: medication schedule is not saved in this preview.");
                  return;
                }
                await api.post(`/api/v1/doctor/patients/${patientId}/medications`, { name: medName, dosage: medDose, schedule_time: medTime });
                setMedName("");
                setMedDose("");
                setMedTime("");
                setStatusMsg("Medication schedule added.");
              }}
              className="rounded-2xl bg-surface p-5 shadow-sm border border-line dark:bg-[#131E30] dark:border-slate-800 space-y-2.5"
            >
              <h2 className="text-sm font-bold">Add Medication Schedule</h2>
              <div className="grid grid-cols-3 gap-2">
                <input type="text" required value={medName} onChange={(e) => setMedName(e.target.value)} placeholder="Name" className="rounded-xl border border-line px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-[#0B1220]" />
                <input type="text" required value={medDose} onChange={(e) => setMedDose(e.target.value)} placeholder="Dosage" className="rounded-xl border border-line px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-[#0B1220]" />
                <input type="text" required value={medTime} onChange={(e) => setMedTime(e.target.value)} placeholder="Schedule" className="rounded-xl border border-line px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-[#0B1220]" />
              </div>
              <button type="submit" className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary-hover">Add Medication</button>
            </form>

            {detail.care_support.length > 0 && (
              <div className="rounded-2xl bg-surface p-5 shadow-sm border border-line dark:bg-[#131E30] dark:border-slate-800 space-y-2">
                <h2 className="text-sm font-bold">Care Support Recommendations</h2>
                {detail.care_support.map((c, i) => (
                  <div key={i} className="rounded-xl bg-primary-soft/65 p-2.5 text-xs">
                    <p className="font-semibold">{c.resource_title}</p>
                    <p className="text-[#64748B]">{c.resource_details}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmOverrideOpen}
        title="Confirm Priority Override?"
        description={`Update priority to "${priority}" with reason: "${overrideReason}"?`}
        confirmLabel="Confirm"
        onCancel={() => setConfirmOverrideOpen(false)}
        onConfirm={async () => {
          setConfirmOverrideOpen(false);
          if (!isDemo && patientId) {
            await api.post(`/api/v1/doctor/patients/${patientId}/triage-override`, { priority_level: priority, override_reason: overrideReason });
            load();
          }
          setOverrideReason("");
          setStatusMsg("Priority updated.");
        }}
      />
    </div>
  );
};

const inr = (n: number) => `Rs ${n.toLocaleString("en-IN")}`;

const ClaimsTab: React.FC<{ record: DemoPatientRecord | null }> = ({ record }) => {
  if (!record) return <EmptyState title="No claim records shown" subtitle="Claim records for this patient will appear here once the server is connected." />;
  const { claims } = record;
  const totalBilled = claims.reduce((s, c) => s + c.billed_amount_inr, 0);
  const totalPaid = claims.reduce((s, c) => s + c.paid_amount_inr, 0);
  const byType = claims.reduce<Record<string, number>>((acc, c) => {
    acc[c.claim_type] = (acc[c.claim_type] || 0) + c.billed_amount_inr;
    return acc;
  }, {});
  const typeData = Object.entries(byType).map(([name, value]) => ({ name, value }));
  const PIE_COLORS = ["#1560BD", "#F59E0B", "#16A34A", "#8B5CF6"];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <FieldCard label="Total Claims (12m)" value={claims.length} source="insurance records" />
        <FieldCard label="Total Billed" value={inr(totalBilled)} source="insurance records" />
        <FieldCard label="Total Paid" value={inr(totalPaid)} source="insurance records" />
        <FieldCard label="Pending / Denied" value={claims.filter((c) => c.status === "Pending" || c.status === "Denied").length} source="insurance records" />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 rounded-2xl bg-white p-5 shadow-sm border border-slate-100 dark:bg-slate-900 dark:border-slate-800 space-y-3">
          <h2 className="text-sm font-bold">Claim History — Billed vs Paid</h2>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={[...claims].reverse().map((c) => ({ name: c.claim_id, Billed: c.billed_amount_inr, Paid: c.paid_amount_inr }))}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip formatter={(v: number | string) => inr(Number(v))} />
                <Legend wrapperStyle={{ fontSize: 10 }} />
                <RBarChartBar dataKey="Billed" fill="#1560BD" radius={[4, 4, 0, 0]} />
                <RBarChartBar dataKey="Paid" fill="#16A34A" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="rounded-2xl bg-white p-5 shadow-sm border border-slate-100 dark:bg-slate-900 dark:border-slate-800 space-y-2">
          <h2 className="text-sm font-bold">Cost by Claim Type</h2>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={typeData} dataKey="value" nameKey="name" innerRadius={35} outerRadius={60}>
                  {typeData.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                </Pie>
                <Tooltip formatter={(v: number | string) => inr(Number(v))} />
                <Legend wrapperStyle={{ fontSize: 10 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
      <div className="rounded-2xl bg-white p-5 shadow-sm border border-slate-100 dark:bg-slate-900 dark:border-slate-800 space-y-2">
        <h2 className="text-sm font-bold">Diagnosis &amp; Procedure Codes</h2>
        {claims.map((c) => (
          <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-800">
            <div>
              <p className="font-semibold">{c.claim_id} · {c.provider}</p>
              <p className="text-[#64748B]">{new Date(c.service_date).toLocaleDateString()} · {c.claim_type} · Procedure {c.procedure_code}</p>
            </div>
            <div className="flex items-center gap-2">
              {c.diagnosis_codes.map((d) => (
                <span key={d} className="rounded-full bg-primary-soft px-2 py-0.5 font-mono text-[10px] font-bold text-primary-accent">{d}</span>
              ))}
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${c.status === "Approved" || c.status === "Settled" ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"}`}>{c.status}</span>
              <span className="font-semibold">{inr(c.billed_amount_inr)}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

const EhrTab: React.FC<{ record: DemoPatientRecord | null }> = ({ record }) => {
  if (!record) return <EmptyState title="No clinical visit records shown" subtitle="Visit records for this patient will appear here once the server is connected." />;
  const { ehr } = record;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <FieldCard label="Total Visits" value={ehr.length} source="clinic records" />
        <FieldCard label="Last Visit" value={ehr.length ? new Date(ehr[0].encounter_date).toLocaleDateString() : null} source="clinic records" />
        <FieldCard label="Departments Seen" value={new Set(ehr.map((e) => e.department)).size} source="clinic records" />
        <FieldCard label="Active Prescriptions" value={ehr[0]?.medications_prescribed.filter((m) => m !== "None").length ?? 0} source="clinic records" />
      </div>
      <div className="rounded-2xl bg-white p-5 shadow-sm border border-slate-100 dark:bg-slate-900 dark:border-slate-800 space-y-3">
        <h2 className="text-sm font-bold">Visit Vitals Trend</h2>
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={[...ehr].reverse().map((e) => ({
              date: new Date(e.encounter_date).toLocaleDateString(),
              SpO2: e.vitals_snapshot.spo2,
              "Temp (x10)": e.vitals_snapshot.temp_c * 10,
              HR: e.vitals_snapshot.hr,
            }))}>
              <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
              <XAxis dataKey="date" tick={{ fontSize: 10 }} />
              <YAxis tick={{ fontSize: 10 }} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 10 }} />
              <Line type="monotone" dataKey="HR" stroke="#1560BD" strokeWidth={2} />
              <Line type="monotone" dataKey="SpO2" stroke="#16A34A" strokeWidth={2} />
              <Line type="monotone" dataKey="Temp (x10)" stroke="#F59E0B" strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
      <div className="space-y-2">
        {ehr.map((e) => (
          <div key={e.id} className="rounded-2xl bg-white p-4 shadow-sm border border-slate-100 text-xs dark:bg-slate-900 dark:border-slate-800 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-bold">{e.encounter_type} · {e.department}</p>
              <span className="text-[#64748B]">{new Date(e.encounter_date).toLocaleDateString()}</span>
            </div>
            <p><strong>Diagnosis:</strong> {e.diagnosis}</p>
            <p><strong>Medications:</strong> {e.medications_prescribed.join(", ")}</p>
            <p className="text-[#64748B]">BP {e.vitals_snapshot.bp} mmHg · HR {e.vitals_snapshot.hr} bpm · Temp {e.vitals_snapshot.temp_c}°C · SpO₂ {e.vitals_snapshot.spo2}%</p>
            <p className="text-[#64748B] italic">{e.notes}</p>
          </div>
        ))}
      </div>
    </div>
  );
};

const BehavioralTab: React.FC<{ record: DemoPatientRecord | null }> = ({ record }) => {
  if (!record) return <EmptyState title="No daily-activity records shown" subtitle="Activity and wearable records for this patient will appear here once the server is connected." />;
  const { behavioral } = record;
  const radarData = behavioral.map((b) => ({
    month: new Date(b.date).toLocaleDateString("en-IN", { month: "short" }),
    Steps: b.steps / 100,
    "Active Min": b.active_minutes * 2,
    "Sleep (x1)": b.sleep_hours * 10,
    Adherence: b.medication_adherence_pct,
  }));
  const avgAdherence = Math.round(behavioral.reduce((s, b) => s + b.medication_adherence_pct, 0) / behavioral.length);
  const avgSteps = Math.round(behavioral.reduce((s, b) => s + b.steps, 0) / behavioral.length);
  const avgSleep = (behavioral.reduce((s, b) => s + b.sleep_hours, 0) / behavioral.length).toFixed(1);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <FieldCard label="Avg Daily Steps" value={avgSteps.toLocaleString("en-IN")} unit="steps" source="activity tracker" />
        <FieldCard label="Avg Medication Adherence" value={avgAdherence} unit="%" source="activity tracker" />
        <FieldCard label="Avg Sleep Duration" value={avgSleep} unit="hours" source="activity tracker" />
        <FieldCard label="Adherence Flag" value={avgAdherence < 80 ? "At risk — non-adherent pattern" : "Consistent"} source="activity tracker" />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl bg-white p-5 shadow-sm border border-slate-100 dark:bg-slate-900 dark:border-slate-800 space-y-2">
          <h2 className="text-sm font-bold">Daily Steps &amp; Active Minutes</h2>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={behavioral.map((b) => ({ date: new Date(b.date).toLocaleDateString("en-IN", { month: "short" }), Steps: b.steps, "Active Minutes": b.active_minutes }))}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 10 }} />
                <RBarChartBar dataKey="Steps" fill="#1560BD" radius={[4, 4, 0, 0]} />
                <RBarChartBar dataKey="Active Minutes" fill="#F59E0B" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="rounded-2xl bg-white p-5 shadow-sm border border-slate-100 dark:bg-slate-900 dark:border-slate-800 space-y-2">
          <h2 className="text-sm font-bold">Adherence &amp; Sleep Pattern</h2>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={behavioral.map((b) => ({ date: new Date(b.date).toLocaleDateString("en-IN", { month: "short" }), "Adherence %": b.medication_adherence_pct, "Sleep hrs": b.sleep_hours }))}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 10 }} />
                <Area type="monotone" dataKey="Adherence %" stroke="#1560BD" fill="#1560BD" fillOpacity={0.2} strokeWidth={2} />
                <Area type="monotone" dataKey="Sleep hrs" stroke="#16A34A" fill="#16A34A" fillOpacity={0.2} strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
      <div className="rounded-2xl bg-white p-5 shadow-sm border border-slate-100 dark:bg-slate-900 dark:border-slate-800 space-y-2">
        <h2 className="text-sm font-bold">Daily Activity Profile (6-Month)</h2>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <RadarChart data={radarData}>
              <PolarAngleAxis dataKey="month" tick={{ fontSize: 10 }} />
              <PolarRadiusAxis tick={{ fontSize: 9 }} />
              <Radar name="Activity & adherence" dataKey="Steps" stroke="#1560BD" fill="#1560BD" fillOpacity={0.25} />
              <Radar name="Sleep (x10)" dataKey="Sleep (x1)" stroke="#8B5CF6" fill="#8B5CF6" fillOpacity={0.2} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 10 }} />
            </RadarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};

const SdohTab: React.FC<{ record: DemoPatientRecord | null }> = ({ record }) => {
  if (!record) return <EmptyState title="No living-condition details shown" subtitle="Living-condition details for this patient will appear here once the server is connected." />;
  const { sdoh } = record;
  const barrierData = [
    { name: "Cost", value: sdoh.cost_barrier ? 1 : 0 },
    { name: "Transport", value: sdoh.transport_barrier ? 1 : 0 },
    { name: "Distance > 5km", value: sdoh.nearest_clinic_km > 5 ? 1 : 0 },
  ];
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className="rounded-2xl bg-white p-5 shadow-sm border border-slate-100 dark:bg-slate-900 dark:border-slate-800 space-y-3">
        <h2 className="text-sm font-bold">Living Conditions Profile</h2>
        <div className="grid grid-cols-2 gap-3">
          <FieldCard label="Income Level" value={`Q${sdoh.income_quintile}`} source="family survey" />
          <FieldCard label="Housing" value={sdoh.housing_status} source="family survey" />
          <FieldCard label="Education" value={sdoh.education_level} source="family survey" />
          <FieldCard label="Employment" value={sdoh.employment} source="family survey" />
          <FieldCard label="Nearest Clinic" value={sdoh.nearest_clinic_km} unit="km" source="family survey" />
          <FieldCard label="Social Support" value={sdoh.social_support} source="family survey" />
          <FieldCard label="Food Security" value={sdoh.food_security} source="family survey" />
        </div>
      </div>
      <div className="rounded-2xl bg-white p-5 shadow-sm border border-slate-100 dark:bg-slate-900 dark:border-slate-800 space-y-2">
        <h2 className="text-sm font-bold">Access Barriers Detected</h2>
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart layout="vertical" data={barrierData}>
              <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
              <XAxis type="number" allowDecimals={false} tick={{ fontSize: 10 }} />
              <YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 10 }} />
              <Tooltip />
              <RBarChartBar dataKey="value" fill="#F59E0B" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <p className="text-[11px] text-[#64748B]">Barriers present = 1. Each active barrier raises the living-conditions contribution to the overall risk score.</p>
      </div>
    </div>
  );
};

const RiskScoreCalcTab: React.FC<{ record: DemoPatientRecord | null }> = ({ record }) => {
  if (!record) return <EmptyState title="No risk breakdown shown" subtitle="The full risk breakdown for this patient will appear here once the server is connected." />;
  const rc = record.riskCalculation;
  const catColor = rc.category === "High" ? "#DC2626" : rc.category === "Medium" ? "#F59E0B" : "#16A34A";
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-white p-5 shadow-sm border border-slate-100 dark:bg-slate-900 dark:border-slate-800 space-y-3">
          <h2 className="text-sm font-bold">Composite Risk Score</h2>
          <div className="flex items-center gap-4">
            <RiskProgressRing score={rc.final_score} category={rc.category} />
            <div>
              <p className="text-sm font-bold" style={{ color: catColor }}>{rc.category} Risk</p>
              <p className="text-xs text-[#64748B]">{rc.target_event}</p>
              <p className="text-xs text-[#64748B]">Window: {rc.timeframe}</p>
            </div>
          </div>
        </div>
        <div className="lg:col-span-2 rounded-2xl bg-white p-5 shadow-sm border border-slate-100 dark:bg-slate-900 dark:border-slate-800 space-y-2">
          <h2 className="text-sm font-bold">How the Four Data Sources Are Combined</h2>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={rc.source_weights} dataKey="weight_pct" nameKey="source" innerRadius={40} outerRadius={65} label={(e: any) => `${e.source} ${e.weight_pct}%`} labelLine={false}>
                  {rc.source_weights.map((s, i) => <Cell key={i} fill={s.color} />)}
                </Pie>
                <Tooltip formatter={(v: number | string) => `${v}%`} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl bg-white p-5 shadow-sm border border-slate-100 dark:bg-slate-900 dark:border-slate-800 space-y-2">
          <h2 className="text-sm font-bold">What Moves the Score Up or Down</h2>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart layout="vertical" data={[...rc.breakdown].sort((a, b) => b.contribution - a.contribution)}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                <XAxis type="number" tick={{ fontSize: 10 }} />
                <YAxis type="category" dataKey="label" width={180} tick={{ fontSize: 9 }} />
                <Tooltip />
                <Bar dataKey="contribution" radius={[0, 4, 4, 0]}>
                  {rc.breakdown.sort((a, b) => b.contribution - a.contribution).map((b, i) => (
                    <Cell key={i} fill={b.direction === "increases" ? "#DC2626" : "#16A34A"} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="text-[11px] text-[#64748B]">Red = raises risk, green = lowers risk. Contributions come from the four data sources above.</p>
        </div>
        <div className="rounded-2xl bg-white p-5 shadow-sm border border-slate-100 dark:bg-slate-900 dark:border-slate-800 space-y-2">
          <h2 className="text-sm font-bold">Risk Score Trend (6-Month Window)</h2>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={rc.history}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} />
                <Tooltip />
                <Area type="monotone" dataKey="score" stroke={catColor} fill={catColor} fillOpacity={0.15} strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
      <div className="rounded-2xl bg-white p-5 shadow-sm border border-slate-100 dark:bg-slate-900 dark:border-slate-800 space-y-2">
        <h2 className="text-sm font-bold">Source-Level Breakdown</h2>
        {rc.breakdown.map((b, i) => (
          <div key={i} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-800">
            <div>
              <p className="font-semibold">{b.label}</p>
              <p className="text-[#64748B]">Source: {b.source}</p>
            </div>
            <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${b.direction === "increases" ? "bg-red-100 text-red-700" : "bg-green-100 text-green-700"}`}>
              {b.direction === "increases" ? "+" : "-"}{b.contribution} pts · {b.direction}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};
