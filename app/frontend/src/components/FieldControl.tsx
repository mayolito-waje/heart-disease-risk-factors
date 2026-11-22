import type { CSSProperties } from "react";
import { motion } from "framer-motion";
import {
  Activity,
  BedDouble,
  Brain,
  CalendarDays,
  ChevronDown,
  Cigarette,
  Droplets,
  Dumbbell,
  GraduationCap,
  HeartHandshake,
  HeartPulse,
  Info,
  Scale,
  Stethoscope,
  UserRound,
  Wallet,
} from "lucide-react";
import type { FieldDef, FieldOption, FieldValue } from "../types";

const ICONS: Record<string, typeof Activity> = {
  age_group: CalendarDays,
  female: UserRound,
  race: HeartHandshake,
  education: GraduationCap,
  income: Wallet,
  marital: HeartHandshake,
  bmi: Scale,
  smoking: Cigarette,
  inactive: Dumbbell,
  diabetes: Droplets,
  hypertension: Stethoscope,
  high_chol: HeartPulse,
  genhlth: Activity,
  phys_days: BedDouble,
  ment_days: Brain,
};

function optionValue(option: FieldOption): FieldValue {
  return typeof option === "string" ? option : option.value;
}

function optionLabel(option: FieldOption): string {
  return typeof option === "string" ? option : option.label;
}

interface Props {
  field: FieldDef;
  value: FieldValue;
  onChange: (key: string, value: FieldValue) => void;
}

export function FieldControl({ field, value, onChange }: Props) {
  const Icon = ICONS[field.key] ?? Activity;
  const id = `field-${field.key}`;
  const wide = ["genhlth", "smoking", "bmi", "phys_days", "ment_days"].includes(
    field.key
  );

  return (
    <div className={`field field-${field.type} ${wide ? "field-wide" : ""}`}>
      <div className="field-head">
        <label htmlFor={id} className="field-label">
          <span className="field-icon">
            <Icon size={15} strokeWidth={1.8} />
          </span>
          {field.label}
        </label>
        <span className="tip" data-tip={field.help} aria-label={field.help}>
          <Info size={13} />
        </span>
        {field.unit && <span className="field-unit">{field.unit}</span>}
      </div>

      {field.type === "select" && (
        <div className="select-wrap">
          <select
            id={id}
            className="select"
            value={String(value)}
            onChange={(event) => {
              const chosen = (field.options ?? []).find(
                (option) => String(optionValue(option)) === event.target.value
              );
              onChange(field.key, chosen ? optionValue(chosen) : event.target.value);
            }}
          >
            {(field.options ?? []).map((option) => (
              <option key={String(optionValue(option))} value={String(optionValue(option))}>
                {optionLabel(option)}
              </option>
            ))}
          </select>
          <ChevronDown size={16} className="select-chevron" />
        </div>
      )}

      {field.type === "segmented" && (
        <div className="segmented" role="radiogroup" aria-labelledby={id}>
          {(field.options ?? []).map((option) => {
            const optionVal = optionValue(option);
            const active = optionVal === value;
            return (
              <button
                key={String(optionVal)}
                type="button"
                role="radio"
                aria-checked={active}
                className={`segment ${active ? "is-active" : ""}`}
                onClick={() => onChange(field.key, optionVal)}
              >
                {active && (
                  <motion.span
                    layoutId={`segment-${field.key}`}
                    className="segment-pill"
                    transition={{ type: "spring", stiffness: 520, damping: 38 }}
                  />
                )}
                <span className="segment-label">{optionLabel(option)}</span>
              </button>
            );
          })}
        </div>
      )}

      {field.type === "slider" && (
        <div className="slider-wrap">
          <div className="slider-value">
            <span>{Number(value).toFixed(field.step === 1 ? 0 : 1)}</span>
            <small>{field.unit}</small>
          </div>
          <input
            id={id}
            className="slider"
            type="range"
            min={field.min}
            max={field.max}
            step={field.step}
            value={Number(value)}
            onChange={(event) => onChange(field.key, Number(event.target.value))}
            style={
              {
                "--pct": `${
                  ((Number(value) - (field.min ?? 0)) /
                    ((field.max ?? 100) - (field.min ?? 0))) *
                  100
                }%`,
              } as CSSProperties
            }
          />
          <div className="slider-scale">
            <span>{field.min}</span>
            <span>{field.max}</span>
          </div>
        </div>
      )}
    </div>
  );
}
