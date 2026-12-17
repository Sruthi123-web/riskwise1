import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, AlertTriangle, Info, ShieldCheck } from "lucide-react";
import { EmptyState, LoadingSkeleton, RiskBadge, RiskProgressRing, StatusBanner } from "../../components/UIPrimitives";
import { useDataMode } from "../../context/ModeContext";
import { DEMO_PATIENTS } from "../../data/demoPatients";
import { api } from "../../services/api";

interface RiskDetailItem {
  id: string;
  model_name?: string;
  model_version?: string;
  prediction_target: string;
  prediction_timeframe: string;
  risk_score: number | null;
  risk_category: string;
  assessed_at: string;
  limitations: string[];
  top_factors: Array<{ label: string; direction: string; shap_value: number }>;
  explanation_summary: string;
  disclaimer: string;
}

export const PatientRiskDetails: React.FC = () => {
  const { isDemo } = useDataMode();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<{
    available: boolean;
    message?: string;
    assessments: RiskDetailItem[];
    data_quality: { tier: string; completeness_pct: number; issues: string[] };
  } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    if (isDemo) {
      const demo = DEMO_PATIENTS[0].workspace;
      setData({
        available: demo.risk_assessments.length > 0,
        assessments: demo.risk_assessments.map((a) => ({
          id: a.id,
          model_name: a.model_name,
          model_version: a.model_version,
          prediction_target: a.prediction_target,
          prediction_timeframe: a.prediction_timeframe || "Cross-sectional screening",
          risk_score: a.risk_score,
          risk_category: a.risk_category,
          assessed_at: a.assessed_at,
          limitations: a.limitations || ["This is a sample profile shown for illustration. Your own assessment will appear once the clinic server is connected."],
          top_factors: (a.top_factors || []).map((f) => ({
            label: f.label,
            direction: f.direction || "increases_risk",
            shap_value: f.shap_value,
          })),
          explanation_summary:
            a.explanation_summary || `Estimated ${a.risk_category.toLowerCase()} risk in ${a.prediction_target}.`,
          disclaimer: a.disclaimer || "Decision-support prototype output; not a clinical diagnosis.",
        })),
        data_quality: demo.data_quality,
      });
      setError(null);
      setLoading(false);
      return;
    }
    try {
      const res = await api.get<{
        available: boolean;
        message?: string;
        assessments: RiskDetailItem[];
        data_quality: { tier: string; completeness_pct: number; issues: string[] };
      }>("/api/v1/patient/risk-assessment");
      setData(res);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load risk assessment details.");
    } finally {
      setLoading(false);
    }
  }, [isDemo]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) return <LoadingSkeleton rows={3} />;

  return (
    <div className="space-y-6">
      <Link to="/patient" className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-primary-accent">
        <ArrowLeft className="h-4 w-4" />
        <span>Back to Overview</span>
      </Link>

      {error && <StatusBanner type="error" message={error} onRetry={load} />}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-ink dark:text-white">Assessment Details</h1>
          <p className="text-xs text-muted mt-0.5">
            Plain-language explanation of your supported health risk estimate
          </p>
        </div>
        {data && (
          <div className="inline-flex items-center gap-2 rounded-xl bg-surface px-3.5 py-2 text-xs border border-line dark:bg-[#131E30] dark:border-slate-800">
            <ShieldCheck className="h-4 w-4 text-primary-accent" />
            <span>
              Record Quality: <strong className="capitalize">{data.data_quality.tier}</strong> ({data.data_quality.completeness_pct}% recorded)
            </span>
          </div>
        )}
      </div>

      {data && data.data_quality.issues?.length > 0 && (
        <div className="rounded-2xl bg-white p-4 border border-slate-100 dark:bg-slate-900 dark:border-slate-800 text-xs">
          <p className="font-semibold text-[#0F172A] dark:text-white mb-1">Missing or Incomplete Information</p>
          <ul className="list-disc pl-4 text-[#64748B] dark:text-slate-300 space-y-0.5">
            {data.data_quality.issues.map((issue, idx) => (
              <li key={idx}>{issue}</li>
            ))}
          </ul>
        </div>
      )}

      {!data?.available || data.assessments.length === 0 ? (
        <div className="space-y-3">
          <EmptyState
            title="Assessment Unavailable"
            subtitle={data?.message || "Please enter your measurements in My Health to receive an assessment."}
            icon={<Info className="h-8 w-8" />}
          />
          <div className="flex justify-center">
            <Link
              to="/patient/health"
              className="rounded-xl bg-primary px-5 py-2.5 text-xs font-semibold text-white hover:bg-primary-hover"
            >
              Update My Health Details
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {data.assessments.map((item) => (
            <div
              key={item.id}
              className="rounded-2xl bg-white p-6 shadow-sm border border-slate-100 dark:bg-slate-900 dark:border-slate-800 space-y-5"
            >
              <div className="flex flex-wrap items-center gap-5">
                <RiskProgressRing score={item.risk_score} category={item.risk_category} />
                <div className="flex-1 min-w-[200px]">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-bold text-[#0F172A] dark:text-white">
                      {item.prediction_target}
                    </h2>
                    <RiskBadge category={item.risk_category} />
                  </div>
                  <p className="mt-1 text-xs text-[#64748B]">
                    Timeframe: {item.prediction_timeframe} · Assessed:{" "}
                    {new Date(item.assessed_at).toLocaleString()}
                  </p>
                  <p className="mt-2 text-sm text-[#0F172A] dark:text-slate-200">{item.explanation_summary}</p>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-bold uppercase tracking-wide text-[#64748B] mb-1">
                  Why This Score? — What Your Risk Is Based On
                </h3>
                <p className="text-xs text-[#64748B] mb-2.5">
                  Your score comes from four parts of your health record. Each factor below either raised or lowered your score.
                </p>
                {item.top_factors.length === 0 ? (
                  <p className="text-xs text-[#64748B]">Factor details not available for this assessment.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {item.top_factors.slice(0, 6).map((f, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs dark:bg-slate-800"
                      >
                        <span className="font-medium text-[#0F172A] dark:text-slate-100">{f.label}</span>
                        <span
                          className={`font-semibold ${
                            f.direction === "increases_risk" ? "text-[#DC2626]" : "text-[#16A34A]"
                          }`}
                        >
                          {f.direction === "increases_risk" ? "Raises your risk" : "Lowers your risk"}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-xl bg-blue-50/70 p-3.5 text-xs text-slate-700 dark:bg-blue-950/30 dark:text-blue-200">
                <div className="flex items-center gap-1.5 font-semibold mb-1">
                  <Info className="h-4 w-4 text-primary-accent" />
                  <span>How Your Risk Group Is Decided</span>
                </div>
                <p>
                  Your risk group (Low, Medium, or High) is decided based on your health conditions only. Each health factor
                  above either raises or lowers your score, and the final number helps your care team know who needs attention
                  first.
                </p>
              </div>

              <div className="rounded-xl bg-amber-50/70 p-3.5 text-xs text-slate-700 dark:bg-amber-950/30 dark:text-amber-200">
                <div className="flex items-center gap-1.5 font-semibold mb-1">
                  <AlertTriangle className="h-4 w-4 text-[#F59E0B]" />
                  <span>Important Notice &amp; Limitations</span>
                </div>
                <p>{item.disclaimer}</p>
                {item.limitations?.length > 0 && (
                  <ul className="mt-1.5 list-disc pl-4 space-y-0.5">
                    {item.limitations.map((lim, i) => (
                      <li key={i}>{lim}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
