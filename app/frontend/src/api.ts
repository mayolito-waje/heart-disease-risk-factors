import type {
  FormState,
  HistoryResponse,
  Meta,
  Prediction,
  Sample,
  Schema,
} from "./types";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data?.error ?? `Request failed (${response.status})`);
  }
  return data as T;
}

export const api = {
  schema: () => request<Schema>("/api/schema"),
  meta: () => request<Meta>("/api/meta"),
  sample: () => request<Sample>("/api/sample"),
  predict: (
    fields: FormState,
    model: string,
    testId: string | null
  ) =>
    request<Prediction>("/api/predict", {
      method: "POST",
      body: JSON.stringify({ fields, model, test_id: testId }),
    }),
  reveal: (testId: string) =>
    request<{ test_id: string; actual: number }>(`/api/reveal/${testId}`),
  history: (limit = 40) =>
    request<HistoryResponse>(`/api/history?limit=${limit}`),
};
