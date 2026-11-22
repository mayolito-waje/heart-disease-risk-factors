import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  Dices,
  History,
  LoaderCircle,
  RefreshCw,
  ShieldAlert,
  UserRound,
} from "lucide-react";
import { api } from "../api";
import type { HistoryItem } from "../types";

const BAND_LABELS: Record<string, string> = {
  low: "Lower",
  moderate: "Moderate",
  high: "Higher",
};

function formatDate(iso: string) {
  const date = new Date(iso);
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export function HistoryView() {
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.history(60);
      setItems(response.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load history");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const testRuns = items.filter((item) => item.source === "test_set").length;
  const average = items.length
    ? items.reduce((sum, item) => sum + item.probability, 0) / items.length
    : 0;

  return (
    <motion.section
      className="history-view"
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45 }}
    >
      <div className="view-head">
        <div>
          <p className="eyebrow">Saved locally in SQLite</p>
          <h2>Simulation history</h2>
          <p className="panel-sub">
            Every estimate is stored with its inputs, model, and probability.
            Test-set answers stay hidden until revealed.
          </p>
        </div>
        <button className="btn btn-ghost" onClick={load} disabled={loading}>
          {loading ? (
            <LoaderCircle size={16} className="spin" />
          ) : (
            <RefreshCw size={16} />
          )}
          Refresh
        </button>
      </div>

      <div className="history-stats">
        <div className="stat-card">
          <History size={18} />
          <div>
            <strong>{items.length}</strong>
            <span>recent simulations</span>
          </div>
        </div>
        <div className="stat-card">
          <Dices size={18} />
          <div>
            <strong>{testRuns}</strong>
            <span>test-set people</span>
          </div>
        </div>
        <div className="stat-card">
          <UserRound size={18} />
          <div>
            <strong>{(average * 100).toFixed(1)}%</strong>
            <span>average estimate</span>
          </div>
        </div>
      </div>

      {error && (
        <div className="inline-error">
          <ShieldAlert size={16} />
          {error}
        </div>
      )}

      {!loading && !items.length ? (
        <div className="panel empty-history">
          <History size={30} strokeWidth={1.4} />
          <h3>No simulations yet</h3>
          <p>Run an estimate in the simulator and it will appear here.</p>
        </div>
      ) : (
        <div className="history-table-wrap">
          <table className="history-table">
            <thead>
              <tr>
                <th>When</th>
                <th>Profile</th>
                <th>Source</th>
                <th>Model</th>
                <th>Estimate</th>
                <th>Band</th>
                <th>Survey answer</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item, index) => (
                <motion.tr
                  key={item.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: Math.min(index * 0.025, 0.3) }}
                >
                  <td className="muted">{formatDate(item.created_at)}</td>
                  <td>
                    <strong>{item.age_group}</strong>
                    <span className="row-sub">
                      {item.female ? "Female" : "Male"} · BMI{" "}
                      {Number(item.bmi).toFixed(1)}
                    </span>
                  </td>
                  <td>
                    <span className={`source-pill ${item.source}`}>
                      {item.source === "test_set" ? "Test set" : "Manual"}
                    </span>
                  </td>
                  <td className="muted">{item.model_label}</td>
                  <td>
                    <strong>{(item.probability * 100).toFixed(1)}%</strong>
                    <span className="row-sub">
                      {item.percentile.toFixed(0)}th percentile
                    </span>
                  </td>
                  <td>
                    <span className={`band-pill band-${item.band}`}>
                      {BAND_LABELS[item.band] ?? item.band}
                    </span>
                  </td>
                  <td>
                    {item.actual === null ? (
                      <span className="muted">
                        {item.source === "test_set" ? "Hidden" : "—"}
                      </span>
                    ) : (
                      <span className={`answer-pill ${item.actual ? "yes" : "no"}`}>
                        {item.actual ? "Diagnosed" : "Not diagnosed"}
                      </span>
                    )}
                  </td>
                </motion.tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </motion.section>
  );
}
