export type AppRole = "patient" | "doctor" | "admin";
export type DataMode = "live" | "demo";
export type Language = "en" | "te" | "hi";

export interface AuthSession {
  access_token: string;
  refresh_token: string;
  role: AppRole;
  user_id: string;
  username?: string;
  full_name: string;
  is_verified: boolean;
  preferred_language: Language;
}

export interface PatientVitalPoint {
  recorded_at: string;
  systolic_bp_mmhg: number | null;
  diastolic_bp_mmhg?: number | null;
  heart_rate_bpm: number | null;
  weight_kg?: number | null;
  bmi?: number | null;
  blood_glucose_mgdl?: number | null;
  hba1c_pct?: number | null;
  provenance?: string;
}

export interface LabResultItem {
  id: string;
  test_name: string;
  value_numeric: number;
  unit: string;
  reference_range?: string | null;
  measured_at: string;
  provenance?: string;
}

export interface RiskFactorItem {
  feature?: string;
  label: string;
  direction?: "increases_risk" | "decreases_risk" | string;
  shap_value: number;
}

export interface RiskAssessmentItem {
  id: string;
  prediction_id?: string;
  model_name?: string;
  model_version?: string;
  prediction_target: string;
  prediction_timeframe: string;
  risk_score: number | null;
  risk_category: "Low" | "Medium" | "High" | "Unavailable" | string;
  assessed_at: string;
  limitations: string[];
  top_factors: RiskFactorItem[];
  explanation_summary?: string;
  disclaimer: string;
}

export interface PatientSummaryRow {
  patient_id: string;
  user_id?: string;
  patient_code: string;
  full_name: string;
  age: number | null;
  sex: string | null;
  residence_type?: string | null;
  assessment_type?: string | null;
  risk_score: number | null;
  risk_category: string;
  prediction_target?: string | null;
  priority_status: string;
  completeness_score: number;
  last_updated?: string;
  data_source?: "live" | "demo";
}

export interface DoctorOverviewData {
  summary_cards: {
    total_patients: number;
    high_risk: number;
    medium_risk: number;
    low_risk: number;
    unavailable: number;
  };
  risk_distribution: Array<{ name: string; value: number; color: string }>;
  priority_patients: Array<{
    patient_id: string;
    patient_code?: string;
    age?: number | null;
    assessment_type?: string | null;
    risk_score?: number | null;
    last_visit?: string | null;
    full_name: string;
    risk_category: string;
    priority_status: string;
  }>;
}

export interface PatientDetailWorkspace {
  patient: {
    patient_id: string;
    patient_code: string;
    full_name: string;
    age: number | null;
    sex: string | null;
    residence_type: string | null;
    phone?: string | null;
    email?: string | null;
  };
  digital_twin: {
    profile_data: Record<string, any>;
    provenance_map: Record<string, string>;
    completeness_score: number;
  };
  data_quality: {
    tier: string;
    completeness_pct: number;
    issues: string[];
  };
  vitals_history: PatientVitalPoint[];
  labs: LabResultItem[];
  risk_assessments: RiskAssessmentItem[];
  risk_trends: Array<{
    model_name: string;
    trend_status: string;
    delta_score: number | null;
    summary: string;
    recorded_at: string;
  }>;
  alerts: Array<{
    id: string;
    rule_code: string;
    severity: string;
    message: string;
    is_acknowledged: boolean;
    created_at: string;
  }>;
  triage: {
    priority_level: string;
    system_suggested?: string;
    reasons: string[];
    override_reason?: string | null;
  };
  care_plans: Array<{
    id: string;
    clinical_notes: string;
    follow_up_instructions?: string | null;
    requested_tests?: string[];
    created_at: string;
  }>;
  documents: Array<{
    id: string;
    file_name: string;
    document_type: string;
    uploaded_at: string;
  }>;
  care_support: Array<{
    barrier_type?: string;
    resource_title: string;
    resource_details: string;
    verification_required: boolean;
  }>;
  medications?: Array<{
    id: string;
    name: string;
    dosage: string;
    schedule_time: string;
  }>;
}
