import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  BookOpen,
  Dices,
  HeartPulse,
  History,
  Info,
  LayoutDashboard,
  LoaderCircle,
  ShieldAlert,
  Sparkles,
  Stethoscope,
} from "lucide-react";
import { api } from "./api";
import { AboutView } from "./components/AboutView";
import { HistoryView } from "./components/HistoryView";
import { Simulator } from "./components/Simulator";
import type { Meta, Schema } from "./types";

type Tab = "simulator" | "history" | "about";

const TABS: { key: Tab; label: string; icon: typeof LayoutDashboard }[] = [
  { key: "simulator", label: "Simulator", icon: LayoutDashboard },
  { key: "history", label: "History", icon: History },
  { key: "about", label: "Model card", icon: BookOpen },
];

export default function App() {
  const [schema, setSchema] = useState<Schema | null>(null);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [tab, setTab] = useState<Tab>("simulator");
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const simulatorRef = useRef<HTMLDivElement>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    let alive = true;
    Promise.all([api.schema(), api.meta()])
      .then(([schemaData, metaData]) => {
        if (!alive) return;
        setSchema(schemaData);
        setMeta(metaData);
      })
      .catch((err) => {
        if (alive) setError(err instanceof Error ? err.message : "API unavailable");
      });
    return () => {
      alive = false;
    };
  }, []);

  const notify = (message: string) => {
    setToast(message);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 4200);
  };

  const goSimulator = () => {
    setTab("simulator");
    window.setTimeout(() => {
      simulatorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 80);
  };

  if (error) {
    return (
      <div className="boot-screen">
        <ShieldAlert size={34} />
        <h1>Could not reach the model API</h1>
        <p>{error}</p>
        <code>
          /home/mayo/anaconda3/bin/python app/backend/app.py
        </code>
      </div>
    );
  }

  if (!schema) {
    return (
      <div className="boot-screen">
        <div className="boot-pulse">
          <HeartPulse size={40} strokeWidth={1.5} />
        </div>
        <h1>Loading the Heart Risk Explorer</h1>
        <p>Connecting to the local model and SQLite history…</p>
        <LoaderCircle className="spin" size={20} />
      </div>
    );
  }

  const hgb = meta?.test_metrics?.hgb;

  return (
    <div className="app" id="top">
      <header className="topbar">
        <a className="brand" href="#top" onClick={() => setTab("simulator")}>
          <span className="brand-mark">
            <HeartPulse size={20} strokeWidth={2} />
          </span>
          <span className="brand-text">
            Heart Risk <em>Explorer</em>
          </span>
        </a>
        <nav className="tabs" aria-label="Main navigation">
          {TABS.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              className={`tab ${tab === key ? "is-active" : ""}`}
              onClick={() => setTab(key)}
            >
              {tab === key && (
                <motion.span
                  layoutId="tab-pill"
                  className="tab-pill"
                  transition={{ type: "spring", stiffness: 480, damping: 38 }}
                />
              )}
              <Icon size={15} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
        <div className="topbar-meta">
          <span className="live-dot" />
          Local · SQLite
        </div>
      </header>

      <main className="main">
        {tab === "simulator" && (
          <>
            <section className="hero">
              <div className="hero-blob blob-one" />
              <div className="hero-blob blob-two" />
              <div className="hero-copy">
                <motion.span
                  className="hero-kicker"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                >
                  <Sparkles size={14} />
                  CDC BRFSS 2025 · interactive model
                </motion.span>
                <motion.h1
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.05, duration: 0.55 }}
                >
                  See what moves the{" "}
                  <span className="underline-sketch">heart disease</span>{" "}
                  estimate.
                </motion.h1>
                <motion.p
                  className="hero-sub"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.12, duration: 0.5 }}
                >
                  Build a profile from simple, everyday questions. The simulator
                  shows how a survey-trained model weighs age, habits, and health
                  conditions — and lets you test it on a real held-out respondent.
                </motion.p>
                <motion.div
                  className="hero-actions"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.2, duration: 0.45 }}
                >
                  <button className="btn btn-primary" onClick={goSimulator}>
                    Start simulating
                    <ArrowRight size={17} />
                  </button>
                  <button className="btn btn-quiet" onClick={() => setTab("about")}>
                    <Stethoscope size={16} />
                    What the model is
                  </button>
                </motion.div>
                <motion.div
                  className="hero-footnote"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 0.35 }}
                >
                  <span>356,158 survey records</span>
                  <span>15 inputs</span>
                  <span>Transparent drivers</span>
                </motion.div>
              </div>

              <motion.div
                className="hero-card"
                initial={{ opacity: 0, y: 20, rotate: 1.5 }}
                animate={{ opacity: 1, y: 0, rotate: 0 }}
                transition={{ delay: 0.15, duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
              >
                <div className="hero-card-head">
                  <span className="mini-mark">
                    <HeartPulse size={15} />
                  </span>
                  <span>Model snapshot</span>
                  <span className="hero-card-tag">BRFSS 2025</span>
                </div>
                <div className="hero-metric">
                  <span>Boosting test AUC</span>
                  <strong>{hgb ? hgb.auc.toFixed(3) : "0.837"}</strong>
                  <div className="sparkline" aria-hidden="true">
                    <svg viewBox="0 0 180 34" preserveAspectRatio="none">
                      <path
                        d="M2 27 L18 24 L34 25 L50 20 L66 21 L82 15 L98 17 L114 11 L130 12 L146 7 L162 8 L178 3"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                      />
                    </svg>
                  </div>
                </div>
                <div className="hero-card-grid">
                  <div>
                    <span>Held-out people</span>
                    <strong>
                      {meta?.ui_test_rows?.toLocaleString() ?? "44,519"}
                    </strong>
                  </div>
                  <div>
                    <span>Calibration slope</span>
                    <strong>{hgb ? hgb.calibration_slope.toFixed(3) : "0.998"}</strong>
                  </div>
                  <div>
                    <span>Brier score</span>
                    <strong>{hgb ? hgb.brier.toFixed(3) : "0.069"}</strong>
                  </div>
                  <div>
                    <span>Inputs</span>
                    <strong>15</strong>
                  </div>
                </div>
                <div className="hero-card-foot">
                  <Dices size={14} />
                  Try a real respondent from the test set
                </div>
              </motion.div>
            </section>

            <div ref={simulatorRef} className="simulator-anchor">
              <Simulator
                schema={schema}
                meta={meta}
                onPredicted={() => undefined}
                notify={notify}
              />
            </div>
          </>
        )}

        {tab === "history" && <HistoryView />}

        {tab === "about" && <AboutView meta={meta} schema={schema} />}
      </main>

      <footer className="footer">
        <div className="footer-brand">
          <HeartPulse size={15} />
          Heart Risk Explorer
        </div>
        <p>
          Built from the CDC BRFSS 2025 public-use file. Research simulation,
          not medical advice.
        </p>
        <span className="footer-tag">
          <Info size={13} /> Local data · SQLite history
        </span>
      </footer>

      <AnimatePresence>
        {toast && (
          <motion.div
            className="toast"
            initial={{ opacity: 0, y: 18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
          >
            <Sparkles size={16} />
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
