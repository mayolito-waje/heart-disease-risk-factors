export type FieldValue = string | number;

export interface FieldOptionObject {
  value: FieldValue;
  label: string;
}

export type FieldOption = string | FieldOptionObject;

export interface FieldDef {
  key: string;
  label: string;
  group: string;
  type: "select" | "segmented" | "slider";
  options?: FieldOption[];
  min?: number;
  max?: number;
  step?: number;
  default: FieldValue;
  unit?: string;
  help: string;
}

export type FormState = Record<string, FieldValue>;

export interface Schema {
  fields: FieldDef[];
  groups: string[];
  defaults: FormState;
  reference: FormState;
  model_labels: Record<string, string>;
  test_rows: number;
}

export interface Driver {
  field: string;
  label: string;
  value_label: string;
  reference_label: string;
  impact_pp: number;
  direction: "up" | "down";
}

export interface RiskBand {
  key: "low" | "moderate" | "high";
  label: string;
}

export interface Prediction {
  record_id: number;
  model: string;
  model_label: string;
  probability: number;
  alternate_model: string;
  alternate_probability: number;
  risk_band: RiskBand;
  percentile: number;
  drivers: Driver[];
  source: "manual" | "test_set";
  test_id: string | null;
  actual_revealed: boolean;
  note: string;
}

export interface Sample {
  test_id: string;
  fields: FormState;
}

export interface HistoryItem {
  id: number;
  created_at: string;
  source: "manual" | "test_set";
  model: string;
  model_label: string;
  age_group: string;
  female: number;
  bmi: number;
  probability: number;
  band: string;
  percentile: number;
  test_id: string | null;
  actual: number | null;
  revealed: boolean;
}

export interface HistoryResponse {
  items: HistoryItem[];
  count: number;
}

export interface Meta {
  dataset: string;
  created_utc: string;
  total_records: number;
  target_known: number;
  training_rows: number;
  test_rows: number;
  ui_test_rows: number;
  prevalence_unweighted: number;
  test_metrics: Record<
    string,
    {
      auc: number;
      pr_auc: number;
      brier: number;
      calibration_slope: number;
      calibration_intercept: number;
      n: number;
      positives: number;
    }
  >;
  complete_case_test_metrics: Record<string, { auc: number }>;
  model_labels: Record<string, string>;
}
