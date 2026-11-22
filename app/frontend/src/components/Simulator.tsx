import { useMemo, useRef, useState, type FormEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowDownRight,
  ArrowUpRight,
  Dices,
  Eye,
  HeartPulse,
  Info,
  LoaderCircle,
  RefreshCw,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { api } from "../api";
import type {
  FieldValue,
  FormState,
  Meta,
  Prediction,
  Schema,
} from "../types";
import { FieldControl } from "./FieldControl";
import { RiskGauge } from "./RiskGauge";

interface Props {
  schema: Schema;
  meta: Meta | null;
  onPredicted: () => void;
  notify: (message: string) => void;
}

export function Simulator({ schema, meta, onPredicted, notify }: Props) {
  const [form, setForm] = useState<FormState>({ ...schema.defaults });
  const [model, setModel] = useState<"logistic" | "hgb">("logistic");
  const [result, setResult] = useState<Prediction | null>(null);
  const [loading, setLoading] = useState(false);
  const [sampleId, setSampleId] = useState<string | null>(null);
  const [actual, setActual] = useState<number | null>(null);
  const [revealing, setRevealing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  const modelLabels = schema.model_labels;
  const metrics = meta?.test_metrics;

  const updateField = (key: string, value: FieldValue) => {
    setForm((current) => ({ ...current, [key]: value }));
    setResult(null);
    setActual(null);
    setSampleId(null);
    setError(null);
  };

  const runPrediction = async (
    fields: FormState,
    testId: string | null,
    chosenModel = model
  ) => {
    setLoading(true);
    setError(null);
    try {
      const prediction = await api.predict(fields, chosenModel, testId);
      setResult(prediction);
      onPredicted();
      if (window.matchMedia("(max-width: 1080px)").matches) {
        window.setTimeout(() => {
          resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 140);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not run the simulation");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void runPrediction(form, sampleId);
  };

  const chooseModel = (next: "logistic" | "hgb") => {
    setModel(next);
    if (result) {
      void runPrediction(form, sampleId, next);
    }
  };

  const loadSample = async () => {
    setError(null);
    try {
      const sample = await api.sample();
      setForm(sample.fields);
      setSampleId(sample.test_id);
      setActual(null);
      setResult(null);
      await runPrediction(sample.fields, sample.test_id);
      notify("A real survey respondent was loaded. Their answer stays hidden.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load a sample");
    }
  };

  const reveal = async () => {
    if (!sampleId) return;
    setRevealing(true);
    try {
      const data = await api.reveal(sampleId);
      setActual(data.actual);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reveal the answer");
    } finally {
      setRevealing(false);
    }
  };

  const reset = () => {
    setForm({ ...schema.defaults });
    setResult(null);
    setSampleId(null);
    setActual(null);
    setError(null);
  };

  const grouped = useMemo(
    () =>
      schema.groups.map((group) => ({
        group,
        fields: schema.fields.filter((field) => field.group === group),
      })),
    [schema]
  );

  return (
    <div className="simulator-grid">
      <motion.section
        className="panel form-panel"
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="panel-head">
          <div>
            <p className="eyebrow">Build a profile</p>
            <h2>Tell us about the person</h2>
            <p className="panel-sub">
              Fifteen simple inputs. The model compares this profile with
              356,158 survey respondents.
            </p>
          </div>
          <motion.button
            type="button"
            className="btn btn-ghost"
            onClick={loadSample}
            whileTap={{ scale: 0.97 }}
            disabled={loading}
          >
            <Dices size={16} />
            Load a test-set person
          </motion.button>
        </div>

        {sampleId && (
          <motion.div
            className="sample-banner"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
          >
            <Sparkles size={16} />
            <span>
              <strong>Real respondent loaded.</strong> Their survey answer is
              hidden until you reveal it after the estimate.
            </span>
          </motion.div>
        )}

        <form onSubmit={handleSubmit}>
          {grouped.map(({ group, fields }, index) => (
            <motion.div
              key={group}
              className="form-group"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.08 * index, duration: 0.4 }}
            >
              <div className="group-head">
                <span className="group-index">0{index + 1}</span>
                <h3>{group}</h3>
                <span className="group-line" />
              </div>
              <div className="field-grid">
                {fields.map((field) => (
                  <FieldControl
                    key={field.key}
                    field={field}
                    value={form[field.key]}
                    onChange={updateField}
                  />
                ))}
              </div>
            </motion.div>
          ))}

          {error && (
            <div className="inline-error">
              <ShieldAlert size={16} />
              {error}
            </div>
          )}

          <div className="form-actions">
            <motion.button
              type="submit"
              className="btn btn-primary"
              whileTap={{ scale: 0.97 }}
              disabled={loading}
            >
              {loading ? (
                <LoaderCircle size={18} className="spin" />
              ) : (
                <HeartPulse size={18} />
              )}
              {loading ? "Running the model…" : "Estimate likelihood"}
            </motion.button>
            <button type="button" className="btn btn-quiet" onClick={reset}>
              <RefreshCw size={15} />
              Reset
            </button>
          </div>
        </form>
      </motion.section>

      <div className="result-column" ref={resultRef}>
        <AnimatePresence mode="wait">
          {result ? (
            <motion.section
              key={`${result.record_id}-${result.model}`}
              className="panel result-panel"
              initial={{ opacity: 0, y: 20, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.99 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="result-head">
                <div>
                  <p className="eyebrow">Simulation result</p>
                  <h2>{result.model_label}</h2>
                </div>
                <span className={`band-pill band-${result.risk_band.key}`}>
                  {result.risk_band.label}
                </span>
              </div>

              <div className="gauge-row">
                <RiskGauge
                  probability={result.probability}
                  band={result.risk_band}
                />
                <div className="gauge-side">
                  <div className="side-stat">
                    <span className="side-value">{result.percentile.toFixed(0)}th</span>
                    <span className="side-label">percentile of the survey test set</span>
                  </div>
                  <div className="side-stat">
                    <span className="side-value">
                      {(result.alternate_probability * 100).toFixed(1)}%
                    </span>
                    <span className="side-label">
                      {modelLabels[result.alternate_model]} estimate
                    </span>
                  </div>
                  <div className="model-switch" role="radiogroup" aria-label="Model">
                    {(["logistic", "hgb"] as const).map((key) => (
                      <button
                        key={key}
                        type="button"
                        role="radio"
                        aria-checked={result.model === key}
                        className={`model-choice ${result.model === key ? "is-active" : ""}`}
                        onClick={() => chooseModel(key)}
                        disabled={loading}
                      >
                        <span>{modelLabels[key]}</span>
                        {metrics?.[key] && (
                          <small>AUC {metrics[key].auc.toFixed(3)}</small>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="drivers">
                <div className="drivers-head">
                  <h3>What is moving this estimate?</h3>
                  <span>vs a low-risk reference</span>
                </div>
                {result.drivers.length ? (
                  <div className="driver-list">
                    {result.drivers.map((driver, index) => {
                      const max = Math.max(
                        ...result.drivers.map((d) => Math.abs(d.impact_pp)),
                        1
                      );
                      const width = (Math.abs(driver.impact_pp) / max) * 100;
                      return (
                        <motion.div
                          className="driver"
                          key={driver.field}
                          initial={{ opacity: 0, x: -8 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ delay: 0.06 * index }}
                        >
                          <div className="driver-top">
                            <span className={`driver-icon ${driver.direction}`}>
                              {driver.direction === "up" ? (
                                <ArrowUpRight size={14} />
                              ) : (
                                <ArrowDownRight size={14} />
                              )}
                            </span>
                            <span className="driver-label">{driver.label}</span>
                            <span className={`driver-value ${driver.direction}`}>
                              {driver.impact_pp > 0 ? "+" : ""}
                              {driver.impact_pp.toFixed(1)} pp
                            </span>
                          </div>
                          <div className="driver-track">
                            <motion.div
                              className={`driver-bar ${driver.direction}`}
                              initial={{ width: 0 }}
                              animate={{ width: `${width}%` }}
                              transition={{ duration: 0.6, delay: 0.08 * index }}
                            />
                          </div>
                          <div className="driver-sub">
                            {driver.value_label} · compared with{" "}
                            {driver.reference_label}
                          </div>
                        </motion.div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="driver-empty">
                    This profile is already close to the low-risk reference
                    values, so no single input is moving the estimate much.
                  </p>
                )}
                <p className="driver-note">
                  One input is changed at a time; effects are not additive.
                </p>
              </div>

              {result.source === "test_set" && (
                <div className="reveal-box">
                  {actual === null ? (
                    <>
                      <div>
                        <strong>This is a real held-out respondent.</strong>
                        <p>Reveal the survey answer after seeing the estimate.</p>
                      </div>
                      <button
                        className="btn btn-ghost btn-small"
                        onClick={reveal}
                        disabled={revealing}
                      >
                        {revealing ? (
                          <LoaderCircle size={15} className="spin" />
                        ) : (
                          <Eye size={15} />
                        )}
                        Reveal answer
                      </button>
                    </>
                  ) : (
                    <div className="reveal-result">
                      <span className={`reveal-dot ${actual ? "yes" : "no"}`} />
                      <div>
                        <strong>
                          Survey answer: {actual ? "diagnosed" : "not diagnosed"}
                        </strong>
                        <p>
                          The estimate was{" "}
                          {(result.probability * 100).toFixed(1)}%. A single
                          respondent is not a test of model accuracy.
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <p className="result-note">
                <Info size={14} />
                {result.note}
              </p>
            </motion.section>
          ) : (
            <motion.section
              key="empty"
              className="panel empty-panel"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <div className="empty-orbit">
                <span />
                <span />
                <HeartPulse size={38} strokeWidth={1.4} />
              </div>
              <h2>Your result will appear here</h2>
              <p>
                Fill in the profile and press <strong>Estimate likelihood</strong>.
                Or load a real test-set person to see the model in action.
              </p>
              <div className="empty-hints">
                <span>15 inputs</span>
                <span>2 models</span>
                <span>44,519 held-out people</span>
              </div>
            </motion.section>
          )}
        </AnimatePresence>

        <div className="micro-card">
          <ShieldAlert size={16} />
          <p>
            <strong>Research tool, not medical advice.</strong> Estimates come
            from a one-time survey and describe associations, not a diagnosis or
            a future heart attack.
          </p>
        </div>

        {!result && (
          <motion.div
            className="panel guide-panel"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2, duration: 0.45 }}
          >
            <div className="guide-head">
              <p className="eyebrow">Reading the result</p>
              <h3>Three things to notice</h3>
            </div>
            <ol className="guide-steps">
              <li>
                <span>01</span>
                <p>
                  The gauge is an <strong>estimated likelihood</strong> from
                  survey patterns — not a diagnosis.
                </p>
              </li>
              <li>
                <span>02</span>
                <p>
                  The drivers show how each answer compares with a{" "}
                  <strong>low-risk reference</strong> profile.
                </p>
              </li>
              <li>
                <span>03</span>
                <p>
                  Test-set mode hides the person&apos;s real answer until you
                  choose to <strong>reveal it</strong>.
                </p>
              </li>
            </ol>
            <div className="global-drivers">
              <div className="global-head">
                <span>What usually matters most</span>
                <small>global permutation importance</small>
              </div>
              {[
                ["Age", 0.105],
                ["General health", 0.039],
                ["Sex", 0.016],
                ["High blood pressure", 0.012],
                ["High cholesterol", 0.009],
              ].map(([label, value]) => (
                <div className="global-driver" key={String(label)}>
                  <span>{label}</span>
                  <div className="global-track">
                    <motion.div
                      className="global-bar"
                      initial={{ width: 0 }}
                      animate={{ width: `${(Number(value) / 0.105) * 100}%` }}
                      transition={{ duration: 0.7, delay: 0.3 }}
                    />
                  </div>
                  <small>{Number(value).toFixed(3)}</small>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
}
