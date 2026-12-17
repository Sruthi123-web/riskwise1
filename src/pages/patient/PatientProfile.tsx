import React, { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, LogOut, Moon, ShieldCheck, Sun } from "lucide-react";
import { ConfirmDialog, RiskBadge, StatusBanner } from "../../components/UIPrimitives";
import { useAuth } from "../../context/AuthContext";
import { usePreferences } from "../../context/PreferencesContext";
import { useDataMode } from "../../context/ModeContext";
import { DEMO_PATIENTS } from "../../data/demoPatients";
import { api } from "../../services/api";
import { Language, t } from "../../utils/i18n";

interface ConsentItem {
  id: string;
  consent_type: string;
  granted: boolean;
  recorded_at: string;
}

const inr = (n: number) => `Rs ${n.toLocaleString("en-IN")}`;

export const PatientProfile: React.FC = () => {
  const { session, logout } = useAuth();
  const { language, darkMode, toggleDarkMode } = usePreferences();
  const { isDemo } = useDataMode();
  const navigate = useNavigate();

  const [consents, setConsents] = useState<ConsentItem[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [logoutOpen, setLogoutOpen] = useState(false);

  const loadConsents = useCallback(async () => {
    const con = await api.get<ConsentItem[]>("/api/v1/patient/consent").catch(() => []);
    setConsents(con);
  }, []);

  useEffect(() => {
    loadConsents();
  }, [loadConsents]);

  const toggleMonitoringConsent = async (granted: boolean) => {
    try {
      await api.post("/api/v1/patient/consent", {
        consent_type: "clinical_monitoring",
        granted,
      });
      setMsg(granted ? "Health monitoring consent enabled." : "Health monitoring consent revoked.");
      await loadConsents();
    } catch {
      // ignore
    }
  };

  const latestConsent = consents.find((c) => c.consent_type === "clinical_monitoring");
  const isMonitoringGranted = latestConsent ? latestConsent.granted : true;

  const sample = DEMO_PATIENTS[0];
  const claims = sample.claims;
  const totalBilled = claims.reduce((s, c) => s + c.billed_amount_inr, 0);
  const totalCovered = claims.reduce((s, c) => s + c.paid_amount_inr, 0);
  const behavioral = sample.behavioral;
  const avgSteps = Math.round(behavioral.reduce((s, b) => s + b.steps, 0) / behavioral.length);
  const avgSleep = (behavioral.reduce((s, b) => s + b.sleep_hours, 0) / behavioral.length).toFixed(1);
  const avgAdherence = Math.round(behavioral.reduce((s, b) => s + b.medication_adherence_pct, 0) / behavioral.length);
  const sdoh = sample.sdoh;

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold text-[#0F172A] dark:text-white">{t(language, "navProfile")}</h1>

      {msg && <StatusBanner type="success" message={msg} onDismiss={() => setMsg(null)} />}

      {/* Personal & Risk Summary */}
      <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-100 dark:bg-slate-900 dark:border-slate-800 space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-0">
            <p className="text-base font-bold text-[#0F172A] dark:text-white">{session?.full_name}</p>
            {session?.username && <p className="text-xs text-[#64748B]">@{session.username}</p>}
          </div>
          <RiskBadge category={sample.summary.risk_category} />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
          <div>
            <p className="text-[#64748B]">Age</p>
            <p className="font-bold text-ink dark:text-white">{sample.summary.age ?? "—"}</p>
          </div>
          <div>
            <p className="text-[#64748B]">Gender</p>
            <p className="font-bold text-ink dark:text-white">{sample.summary.sex ?? "—"}</p>
          </div>
          <div>
            <p className="text-[#64748B]">Area</p>
            <p className="font-bold text-ink dark:text-white">{sample.summary.residence_type ?? "—"}</p>
          </div>
          <div>
            <p className="text-[#64748B]">Risk Score</p>
            <p className="font-bold text-ink dark:text-white">
              {sample.summary.risk_score !== null ? `${sample.summary.risk_score}/100` : "—"}
            </p>
          </div>
        </div>

        <Link
          to="/patient/risk-details"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary-accent hover:underline"
        >
          See why this score
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* My Claims Summary */}
      <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-100 dark:bg-slate-900 dark:border-slate-800 space-y-3">
        <h2 className="text-sm font-bold text-ink dark:text-white">My Claims</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
            <p className="text-[#64748B]">Claims Submitted</p>
            <p className="font-bold text-ink dark:text-white">{claims.length}</p>
          </div>
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
            <p className="text-[#64748B]">Total Billed</p>
            <p className="font-bold text-ink dark:text-white">{inr(totalBilled)}</p>
          </div>
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
            <p className="text-[#64748B]">Insurance Covered</p>
            <p className="font-bold text-ink dark:text-white">{inr(totalCovered)}</p>
          </div>
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
            <p className="text-[#64748B]">Your Share</p>
            <p className="font-bold text-ink dark:text-white">{inr(totalBilled - totalCovered)}</p>
          </div>
        </div>
        <Link
          to="/patient/claims"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary-accent hover:underline"
        >
          View all claim statements
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* Living Conditions */}
      <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-100 dark:bg-slate-900 dark:border-slate-800 space-y-3">
        <h2 className="text-sm font-bold text-ink dark:text-white">Living Conditions</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div>
            <p className="text-[#64748B]">Income Level</p>
            <p className="font-bold text-ink dark:text-white">Level {sdoh.income_quintile} of 5</p>
          </div>
          <div>
            <p className="text-[#64748B]">Housing</p>
            <p className="font-bold text-ink dark:text-white capitalize">{sdoh.housing_status}</p>
          </div>
          <div>
            <p className="text-[#64748B]">Education</p>
            <p className="font-bold text-ink dark:text-white capitalize">{sdoh.education_level}</p>
          </div>
          <div>
            <p className="text-[#64748B]">Employment</p>
            <p className="font-bold text-ink dark:text-white capitalize">{sdoh.employment}</p>
          </div>
          <div>
            <p className="text-[#64748B]">Nearest Clinic</p>
            <p className="font-bold text-ink dark:text-white">{sdoh.nearest_clinic_km} km</p>
          </div>
          <div>
            <p className="text-[#64748B]">Social Support</p>
            <p className="font-bold text-ink dark:text-white capitalize">{sdoh.social_support}</p>
          </div>
          <div>
            <p className="text-[#64748B]">Food Security</p>
            <p className="font-bold text-ink dark:text-white capitalize">{sdoh.food_security}</p>
          </div>
        </div>
      </div>

      {/* Daily Habits */}
      <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-100 dark:bg-slate-900 dark:border-slate-800 space-y-3">
        <h2 className="text-sm font-bold text-ink dark:text-white">Daily Habits</h2>
        <div className="grid grid-cols-3 gap-3 text-xs">
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
            <p className="text-[#64748B]">Avg Daily Steps</p>
            <p className="font-bold text-ink dark:text-white">{avgSteps.toLocaleString("en-IN")}</p>
          </div>
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
            <p className="text-[#64748B]">Avg Sleep</p>
            <p className="font-bold text-ink dark:text-white">{avgSleep} hours</p>
          </div>
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
            <p className="text-[#64748B]">Taking Medicines on Time</p>
            <p className="font-bold text-ink dark:text-white">{avgAdherence}%</p>
          </div>
        </div>
      </div>

      {/* Health Monitoring Consent */}
      <div className="rounded-2xl bg-surface p-6 shadow-sm border border-line dark:bg-[#131E30] dark:border-slate-800 space-y-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-primary-accent" />
          <h2 className="text-sm font-bold text-ink dark:text-white">Health Monitoring Consent</h2>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-canvas p-4 text-xs dark:bg-[#0B1220]">
          <div>
            <p className="font-semibold text-ink dark:text-white">Health Monitoring &amp; Risk Support</p>
            <p className="text-muted mt-0.5">
              Status: <strong className={isMonitoringGranted ? "text-[#16A34A]" : "text-[#DC2626]"}>{isMonitoringGranted ? "Granted" : "Revoked"}</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={() => toggleMonitoringConsent(!isMonitoringGranted)}
            className={`rounded-xl px-4 py-2 font-semibold text-white ${
              isMonitoringGranted ? "bg-slate-600 hover:bg-slate-700" : "bg-primary hover:bg-primary-hover"
            }`}
          >
            {isMonitoringGranted ? "Revoke Consent" : "Grant Consent"}
          </button>
        </div>
      </div>

      {/* Appearance */}
      <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-100 dark:bg-slate-900 dark:border-slate-800">
        <button
          type="button"
          onClick={toggleDarkMode}
          className="inline-flex items-center gap-2 rounded-lg bg-canvas px-4 py-1.5 text-xs font-semibold text-ink dark:bg-[#0B1220] dark:text-white"
        >
          {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          <span>{darkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}</span>
        </button>
      </div>

      <button
        type="button"
        onClick={() => setLogoutOpen(true)}
        className="w-full inline-flex items-center justify-center gap-2 rounded-2xl border border-red-200 bg-surface py-3.5 text-sm font-semibold text-[#DC2626] hover:bg-red-50 dark:border-red-900/50 dark:bg-[#131E30]"
      >
        <LogOut className="h-4 w-4" />
        <span>{t(language, "logout")}</span>
      </button>

      <ConfirmDialog
        open={logoutOpen}
        title="Sign Out?"
        description="Are you sure you want to log out of your MediVance AI patient session?"
        confirmLabel="Logout"
        variant="danger"
        onCancel={() => setLogoutOpen(false)}
        onConfirm={() => {
          setLogoutOpen(false);
          logout();
          navigate("/");
        }}
      />
    </div>
  );
};
