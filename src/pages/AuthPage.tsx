import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Moon,
  ShieldCheck,
  Sun,
  X,
} from "lucide-react";
import { Logo } from "../components/UIPrimitives";
import { useAuth } from "../context/AuthContext";
import { useDataMode } from "../context/ModeContext";
import { usePreferences } from "../context/PreferencesContext";
import { api, AuthSession } from "../services/api";
import { Language, t } from "../utils/i18n";

export type PortalRole = "patient" | "doctor" | "admin";

export const AuthPage: React.FC = () => {
  const { role = "patient" } = useParams<{ role: PortalRole }>();
  const resolvedRole: PortalRole = role === "doctor" || role === "admin" ? role : "patient";
  const navigate = useNavigate();
  const { setSession } = useAuth();
  const { setMode: setDataMode } = useDataMode();
  const { language, setLanguage, darkMode, toggleDarkMode } = usePreferences();

  const [mode, setMode] = useState<"login" | "register">("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [fullName, setFullName] = useState("");
  const [age, setAge] = useState("");
  const [sex, setSex] = useState("Female");
  const [residence, setResidence] = useState("Urban");
  const [phone, setPhone] = useState("");
  const [consentMonitoring, setConsentMonitoring] = useState(true);
  const [regNumber, setRegNumber] = useState("");
  const [specialization, setSpecialization] = useState("");
  const [hospital, setHospital] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [forgotOpen, setForgotOpen] = useState(false);

  useEffect(() => {
    setMode("login");
    setError(null);
    setNotice(null);
  }, [resolvedRole]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const isAdmin = resolvedRole === "admin";
    if (mode === "register" && !isAdmin) {
      const lower = password.toLowerCase();
      const weakList = ["password", "12345678", "qwerty", "letmein", "welcome", "admin123", "iloveyou", "password1"];
      if (password.length < 8) {
        setError("Password must be at least 8 characters long.");
        return;
      }
      if (!/[a-z]/.test(lower) || !/[A-Z]/.test(password) || !/[0-9]/.test(password)) {
        setError("Password must include an uppercase letter, a lowercase letter, and a number.");
        return;
      }
      if (/^(.)\1+$/.test(password) || /^(?:012|123|234|345|456|567|678|789|abc|bcd|cde|def|efg|fgh|ghi|hij|ijk|jkl|klm|lmn|mno|nop|opq|pqr|qrs|rst|stu|tuv|uvw|vwx|wxy|xyz)+$/.test(lower)) {
        setError('Please avoid repeated characters and sequences (like "abcd" or "1234") in your password.');
        return;
      }
      if (weakList.some((w) => lower.includes(w))) {
        setError("This password is too common. Please choose a stronger one.");
        return;
      }
    }

    setLoading(true);
    try {
      const buildDemoSession = (): AuthSession => ({
        access_token: "demo-access-token",
        refresh_token: "demo-refresh-token",
        role: resolvedRole,
        user_id: `demo-${resolvedRole}-001`,
        username: username.trim(),
        full_name:
          fullName.trim() ||
          (username.trim()
            ? username.trim()
                .split(/[._\-\s]+/)
                .filter(Boolean)
                .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
                .join(" ")
            : resolvedRole === "admin"
            ? "Administrator"
            : resolvedRole === "doctor"
            ? "Doctor"
            : "Patient"),
        is_verified: true,
        preferred_language: language,
      });
      const useDemoFallback = (err: unknown) => {
        const axErr = err as { response?: { status?: number } };
        const status = axErr?.response?.status;
        const unreachable = !status || status >= 500;
        if (!unreachable) return false;
        setDataMode("demo");
        setSession(buildDemoSession(), rememberMe);
        navigate(`/${resolvedRole}`);
        return true;
      };

      if (mode === "login" || isAdmin) {
        let res: AuthSession;
        try {
          res = await api.post<AuthSession>("/api/v1/auth/login", { username: username.trim(), email: username.trim(), password });
        } catch (err) {
          if (useDemoFallback(err)) return;
          throw err;
        }
        if (res.role !== resolvedRole) {
          throw new Error(`This account belongs to the ${res.role} portal.`);
        }
        setSession(res, rememberMe);
        if (res.preferred_language === "en" || res.preferred_language === "te" || res.preferred_language === "hi") {
          setLanguage(res.preferred_language);
        }
        navigate(`/${res.role}`);
      } else if (resolvedRole === "patient") {
        try {
          const res = await api.post<AuthSession>("/api/v1/auth/register/patient", {
            username: username.trim(),
            email: `${username.trim().replace(/[^a-z0-9._-]/gi, "").toLowerCase()}@users.medivance.local`,
            password,
            full_name: fullName.trim(),
            age: age ? Number(age) : null,
            sex,
            residence_type: residence,
            phone: phone.trim() || null,
            preferred_language: language,
            consent_clinical_monitoring: consentMonitoring,
          });
          setSession(res, rememberMe);
          navigate("/patient");
        } catch (err) {
          if (useDemoFallback(err)) return;
          throw err;
        }
      } else if (resolvedRole === "doctor") {
        let res: { message: string };
        try {
          res = await api.post<{ message: string }>("/api/v1/auth/register/doctor", {
            username: username.trim(),
            email: `${username.trim().replace(/[^a-z0-9._-]/gi, "").toLowerCase()}@users.medivance.local`,
            password,
            full_name: fullName.trim(),
            registration_number: regNumber.trim(),
            specialization: specialization.trim(),
            hospital_affiliation: hospital.trim() || null,
          });
        } catch (err) {
          if (useDemoFallback(err)) return;
          throw err;
        }
        setNotice(res.message);
        setMode("login");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setLoading(false);
    }
  };

  const roleTitles: Record<PortalRole, string> = {
    patient: "Patient Portal",
    doctor: "Doctor Portal",
    admin: "Administrator Portal",
  };

  return (
    <div className="min-h-[100dvh] w-full flex flex-col lg:flex-row overflow-x-hidden bg-surface dark:bg-[#0B1220]">
      {/* Left 55% Denim-to-Navy Healthcare Panel */}
      <section className="w-full lg:w-[55%] bg-gradient-to-br from-[#081C35] via-[#103F7D] to-[#1560BD] text-white px-6 py-8 sm:px-10 lg:px-14 lg:py-10 flex flex-col justify-between gap-6">
        <div className="flex items-center justify-between">
          <Link to="/" aria-label="MediVance AI Home">
            <Logo inverted />
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold text-blue-100 ring-1 ring-white/15">
            <ShieldCheck className="h-3.5 w-3.5 text-[#93C5FD]" />
            <span>{t(language, "tagline")}</span>
          </span>
        </div>

        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="my-auto space-y-5 max-w-lg">
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight leading-tight">
            {t(language, "landingHeadline")}
          </h1>
          <p className="text-sm sm:text-base text-blue-100/90 leading-relaxed">
            {t(language, "landingIntro")}
          </p>

          <div className="grid grid-cols-3 gap-3 pt-2 text-xs">
            <div className="rounded-2xl bg-white/10 p-3.5 ring-1 ring-white/15 backdrop-blur-sm">
              <p className="font-bold text-white">Full Health Picture</p>
              <p className="mt-0.5 text-[11px] text-blue-100/80">One complete record</p>
            </div>
            <div className="rounded-2xl bg-white/10 p-3.5 ring-1 ring-white/15 backdrop-blur-sm">
              <p className="font-bold text-white">Clear Risk Explanations</p>
              <p className="mt-0.5 text-[11px] text-blue-100/80">Understand your score</p>
            </div>
            <div className="rounded-2xl bg-white/10 p-3.5 ring-1 ring-white/15 backdrop-blur-sm">
              <p className="font-bold text-white">Private &amp; Secure</p>
              <p className="mt-0.5 text-[11px] text-blue-100/80">Consent protected</p>
            </div>
          </div>
        </motion.div>

        <div className="flex items-center gap-3 text-[11px] text-blue-100/80">
          <Activity className="h-3.5 w-3.5 text-[#93C5FD]" />
          <span>MediVance AI · Clinical Decision Support</span>
        </div>
      </section>

      {/* Right 45% Auth Form */}
      <section className="w-full lg:w-[45%] bg-white dark:bg-[#131E30] px-6 py-6 sm:px-10 lg:px-12 flex flex-col justify-between min-h-[540px] lg:min-h-[100dvh]">
        <header className="flex items-center justify-between gap-2">
          <Link to="/" className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-primary-accent transition">
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Home</span>
          </Link>
          <div className="flex items-center gap-2">
            {(["en", "te", "hi"] as Language[]).map((lang) => (
              <button
                key={lang}
                type="button"
                onClick={() => setLanguage(lang)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                  language === lang
                    ? "bg-primary text-white shadow-sm"
                    : "bg-canvas text-muted hover:bg-primary-soft hover:text-primary dark:bg-slate-800 dark:text-slate-300"
                }`}
                aria-label={`Switch language to ${lang}`}
              >
                {lang === "en" ? "EN" : lang === "te" ? "తెలుగు" : "हिन्दी"}
              </button>
            ))}
            <button
              type="button"
              onClick={toggleDarkMode}
              aria-label={darkMode ? "Switch to light mode" : "Switch to dark mode"}
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-canvas text-muted hover:bg-primary-soft hover:text-primary dark:bg-slate-800 dark:text-slate-300 transition"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

        <main className="my-auto w-full max-w-md mx-auto py-6 space-y-4">
          <div className="flex items-center gap-2 text-[11px] font-semibold">
            {(["patient", "doctor", "admin"] as PortalRole[]).map((r) => (
              <Link
                key={r}
                to={`/auth/${r}`}
                className={`rounded-full px-3 py-1 capitalize transition ${
                  resolvedRole === r
                    ? "bg-primary-soft text-primary-accent"
                    : "text-muted hover:text-ink dark:hover:text-white"
                }`}
              >
                {r}
              </Link>
            ))}
          </div>

          <div>
            <h2 className="text-xl font-bold text-ink dark:text-white">{roleTitles[resolvedRole]}</h2>
            <p className="mt-0.5 text-xs text-muted">
              {resolvedRole === "admin"
                ? "Authorized system administration access"
                : mode === "login"
                ? "Sign in to access your dashboard"
                : resolvedRole === "doctor"
                ? "Register medical credentials for administrator verification"
                : "Create your encrypted patient health profile"}
            </p>
          </div>

          {resolvedRole !== "admin" && (
            <div className="grid grid-cols-2 rounded-xl bg-canvas p-1 dark:bg-[#0B1220]">
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setError(null);
                  setNotice(null);
                }}
                className={`rounded-lg py-2 text-xs font-semibold transition ${
                  mode === "login" ? "bg-white text-primary-accent shadow-sm dark:bg-[#131E30]" : "text-muted"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("register");
                  setError(null);
                  setNotice(null);
                }}
                className={`rounded-lg py-2 text-xs font-semibold transition ${
                  mode === "register" ? "bg-white text-primary-accent shadow-sm dark:bg-[#131E30]" : "text-muted"
                }`}
              >
                Create Account
              </button>
            </div>
          )}

          {error && (
            <div role="alert" className="flex items-start gap-2 rounded-xl bg-red-50 p-3 text-xs text-[#DC2626] dark:bg-red-950/50">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {notice && (
            <div role="status" className="flex items-start gap-2 rounded-xl bg-green-50 p-3 text-xs text-[#16A34A] dark:bg-green-950/50">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{notice}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3">
            {mode === "register" && resolvedRole !== "admin" && (
              <div>
                <label className="block text-xs font-semibold text-ink dark:text-slate-200 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-xl border border-line px-3.5 py-2 text-sm focus:border-primary dark:border-slate-700 dark:bg-[#0B1220]"
                  placeholder={resolvedRole === "doctor" ? "Dr. Ravi Kumar" : "Asha Rao"}
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-ink dark:text-slate-200 mb-1">Username</label>
              <input
                type="text"
                required
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full rounded-xl border border-line px-3.5 py-2 text-sm focus:border-primary dark:border-slate-700 dark:bg-[#0B1220]"
                placeholder="e.g. asha.rao"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink dark:text-slate-200 mb-1">Password</label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={mode === "register" && resolvedRole !== "admin" ? 8 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-line pl-3.5 pr-10 py-2 text-sm focus:border-primary dark:border-slate-700 dark:bg-[#0B1220]"
                  placeholder="At least 8 characters with upper, lower & numbers"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-3 top-2.5 text-muted hover:text-ink dark:hover:text-white"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {mode === "register" && resolvedRole !== "admin" && password.length > 0 && (
                <p className={`mt-1 text-[11px] ${
                  password.length >= 8 && /[A-Z]/.test(password) && /[a-z]/.test(password) && /[0-9]/.test(password)
                    ? "text-green-600"
                    : "text-amber-600"
                }`}>
                  {password.length >= 8 && /[A-Z]/.test(password) && /[a-z]/.test(password) && /[0-9]/.test(password)
                    ? "Strong password."
                    : "Use 8+ characters with uppercase, lowercase, and a number."}
                </p>
              )}
            </div>

            {mode === "login" && (
              <div className="flex items-center justify-between text-xs">
                <label className="inline-flex items-center gap-2 text-muted cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="rounded accent-[#1560BD]"
                  />
                  <span>Remember Me</span>
                </label>
                <button
                  type="button"
                  onClick={() => setForgotOpen(true)}
                  className="font-semibold text-primary-accent hover:underline"
                >
                  Forgot Password?
                </button>
              </div>
            )}

            {mode === "register" && resolvedRole === "patient" && (
              <>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Age</label>
                    <input
                      type="number"
                      min={18}
                      max={120}
                      value={age}
                      onChange={(e) => setAge(e.target.value)}
                      className="w-full rounded-xl border border-line px-2.5 py-2 text-sm dark:border-slate-700 dark:bg-[#0B1220]"
                      placeholder="52"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Sex</label>
                    <select
                      value={sex}
                      onChange={(e) => setSex(e.target.value)}
                      className="w-full rounded-xl border border-line px-2 py-2 text-sm dark:border-slate-700 dark:bg-[#0B1220]"
                    >
                      <option value="Female">Female</option>
                      <option value="Male">Male</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Area</label>
                    <select
                      value={residence}
                      onChange={(e) => setResidence(e.target.value)}
                      className="w-full rounded-xl border border-line px-2 py-2 text-sm dark:border-slate-700 dark:bg-[#0B1220]"
                    >
                      <option value="Urban">Urban</option>
                      <option value="Rural">Rural</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Mobile Number (optional, encrypted)</label>
                  <input
                    type="tel"
                    maxLength={32}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 9876543210"
                    className="w-full rounded-xl border border-line px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-[#0B1220]"
                  />
                </div>

                <label className="flex items-start gap-2 rounded-xl bg-canvas p-2.5 text-[11px] text-muted dark:bg-[#0B1220] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={consentMonitoring}
                    onChange={(e) => setConsentMonitoring(e.target.checked)}
                    className="mt-0.5 rounded accent-[#1560BD]"
                  />
                  <span>I consent to encrypted clinical risk monitoring (modifiable anytime in Settings).</span>
                </label>
              </>
            )}

            {mode === "register" && resolvedRole === "doctor" && (
              <>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Medical Reg. No.</label>
                    <input
                      type="text"
                      required
                      minLength={3}
                      value={regNumber}
                      onChange={(e) => setRegNumber(e.target.value)}
                      className="w-full rounded-xl border border-line px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0B1220]"
                      placeholder="NMC-12345"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Specialization</label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={specialization}
                      onChange={(e) => setSpecialization(e.target.value)}
                      className="w-full rounded-xl border border-line px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0B1220]"
                      placeholder="Cardiology"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Hospital / Clinic</label>
                  <input
                    type="text"
                    value={hospital}
                    onChange={(e) => setHospital(e.target.value)}
                    className="w-full rounded-xl border border-line px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0B1220]"
                    placeholder="City Heart Centre"
                  />
                </div>
              </>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-primary py-3 text-sm font-semibold text-white hover:bg-primary-hover disabled:opacity-60 transition shadow-sm"
            >
              {loading ? "Please wait..." : mode === "login" || resolvedRole === "admin" ? "Sign In" : "Create Account"}
            </button>
          </form>
        </main>

        <footer className="pt-4 border-t border-line dark:border-slate-800 text-xs text-muted flex justify-between">
          <span>© {new Date().getFullYear()} MediVance AI</span>
          <span>Predict Early. Prevent Better.</span>
        </footer>
      </section>

      {forgotOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl dark:bg-[#131E30] space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-ink dark:text-white">Password Recovery</h2>
              <button type="button" onClick={() => setForgotOpen(false)} aria-label="Close modal" className="text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-xs text-muted leading-relaxed">
              For clinical account protection, password resets are verified through your clinic administrator or MediVance AI Support (`support@medivance-aegis.example`).
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
