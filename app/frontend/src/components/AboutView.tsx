import { motion } from "framer-motion";
import {
  Activity,
  BadgeCheck,
  BookOpen,
  CircleAlert,
  Database,
  FlaskConical,
  HeartPulse,
  Microscope,
  ShieldAlert,
  Sparkles,
  Target,
} from "lucide-react";
import type { Meta, Schema } from "../types";

interface Props {
  meta: Meta | null;
  schema: Schema;
}

export function AboutView({ meta, schema }: Props) {
  const logistic = meta?.test_metrics?.logistic;
  const hgb = meta?.test_metrics?.hgb;

  return (
    <motion.section
      className="about-view"
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45 }}
    >
      <div className="view-head">
        <div>
          <p className="eyebrow">Model card</p>
          <h2>What this simulator is built on</h2>
          <p className="panel-sub">
            A transparent, questionnaire-based model trained on the CDC BRFSS
            2025 public-use survey.
          </p>
        </div>
        <div className="model-badge">
          <BadgeCheck size={18} />
          Reproducible · seed 42
        </div>
      </div>

      <div className="about-grid">
        <motion.article className="about-card wide" whileHover={{ y: -3 }}>
          <div className="about-icon">
            <Target size={20} />
          </div>
          <h3>The question</h3>
          <p>
            The target is <code>_MICHD</code>: “Has a doctor or nurse ever told
            you that you had a heart attack or coronary heart disease?” It is a
            yes/no survey answer, not a future-risk prediction.
          </p>
          <div className="about-stats">
            <div>
              <strong>{meta?.total_records?.toLocaleString() ?? "356,158"}</strong>
              <span>survey records</span>
            </div>
            <div>
              <strong>
                {meta ? (meta.prevalence_unweighted * 100).toFixed(2) : "9.00"}%
              </strong>
              <span>unweighted prevalence</span>
            </div>
            <div>
              <strong>{meta?.ui_test_rows?.toLocaleString() ?? "44,519"}</strong>
              <span>held-out complete records</span>
            </div>
          </div>
        </motion.article>

        <motion.article className="about-card" whileHover={{ y: -3 }}>
          <div className="about-icon">
            <Database size={20} />
          </div>
          <h3>The data</h3>
          <p>
            CDC BRFSS 2025 LLCP file, downloaded from CDC and verified by
            SHA-256. The UI uses 15 plain-language inputs from the 26-column
            analysis subset.
          </p>
          <p className="mini-note">
            47 states + DC + Guam + Puerto Rico. California, Mississippi,
            Nevada, and the U.S. Virgin Islands are absent.
          </p>
        </motion.article>

        <motion.article className="about-card" whileHover={{ y: -3 }}>
          <div className="about-icon">
            <FlaskConical size={20} />
          </div>
          <h3>Two models</h3>
          <p>
            <strong>{schema.model_labels.logistic}</strong> gives an exact,
            directional explanation for each input.{" "}
            <strong>{schema.model_labels.hgb}</strong> is the higher-AUC
            benchmark and handles nonlinearities and interactions.
          </p>
          <p className="mini-note">
            Predictions use the same imputation + one-hot pipeline as the
            notebook. The test set is frozen by a stratified 80/20 split.
          </p>
        </motion.article>

        <motion.article className="about-card wide metrics-card" whileHover={{ y: -3 }}>
          <div className="about-icon">
            <Activity size={20} />
          </div>
          <h3>Held-out performance</h3>
          <div className="metric-grid">
            <div className="metric">
              <span>Logistic AUC</span>
              <strong>{logistic ? logistic.auc.toFixed(3) : "0.833"}</strong>
              <small>PR-AUC {logistic ? logistic.pr_auc.toFixed(3) : "0.331"}</small>
            </div>
            <div className="metric">
              <span>Boosting AUC</span>
              <strong>{hgb ? hgb.auc.toFixed(3) : "0.837"}</strong>
              <small>PR-AUC {hgb ? hgb.pr_auc.toFixed(3) : "0.335"}</small>
            </div>
            <div className="metric">
              <span>Brier score</span>
              <strong>{hgb ? hgb.brier.toFixed(3) : "0.069"}</strong>
              <small>lower is better</small>
            </div>
            <div className="metric">
              <span>Calibration slope</span>
              <strong>{hgb ? hgb.calibration_slope.toFixed(3) : "0.998"}</strong>
              <small>1.0 is perfect</small>
            </div>
          </div>
          <p className="mini-note">
            At ~9% prevalence, a high AUC still means many false positives at a
            0.5 threshold. This is not a screening test.
          </p>
        </motion.article>

        <motion.article className="about-card" whileHover={{ y: -3 }}>
          <div className="about-icon">
            <Microscope size={20} />
          </div>
          <h3>What it can do</h3>
          <ul className="check-list">
            <li>
              <BadgeCheck size={15} /> Show which factors are associated with a
              reported diagnosis.
            </li>
            <li>
              <BadgeCheck size={15} /> Compare two models and see how the
              estimate changes.
            </li>
            <li>
              <BadgeCheck size={15} /> Test the model on real held-out survey
              respondents.
            </li>
          </ul>
        </motion.article>

        <motion.article className="about-card" whileHover={{ y: -3 }}>
          <div className="about-icon">
            <CircleAlert size={20} />
          </div>
          <h3>What it cannot do</h3>
          <ul className="check-list warn">
            <li>
              <ShieldAlert size={15} /> Diagnose heart disease or predict a
              future heart attack.
            </li>
            <li>
              <ShieldAlert size={15} /> Prove that a factor causes heart
              disease.
            </li>
            <li>
              <ShieldAlert size={15} /> Replace a clinician or a validated
              risk score.
            </li>
          </ul>
        </motion.article>
      </div>

      <div className="about-foot">
        <BookOpen size={18} />
        <p>
          Full methods, formulas, diagnostics, and sensitivity analyses are in
          <code> heart_disease_brfss_2025.ipynb</code>; the data dictionary is
          in <code>docs/brfss_2025_heart_subset.md</code>. The simulator stores
          runs in a local SQLite database at <code>app/data/simulations.db</code>.
        </p>
      </div>
    </motion.section>
  );
}
