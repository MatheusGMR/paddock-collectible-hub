// Regras do aprendizado autônomo do scanner. Puras, para serem testadas fora das funções.
export const LESSON_MIN_CORRECTIONS = 3;
export const LESSON_MIN_REPORTERS = 2;
export const LESSON_DISABLE_CONTRARY = 2;
export const VARIANT_MIN_RATED = 20;
export const VARIANT_MAX_GAP = 0.1;
export const LEARNABLE_FIELDS = ["manufacturer", "brand", "model", "scale", "year"] as const;
export type LearnableField = (typeof LEARNABLE_FIELDS)[number];

export const isLearnableField = (f: unknown): f is LearnableField =>
  typeof f === "string" && (LEARNABLE_FIELDS as readonly string[]).includes(f);

export const normalizeValue = (v: unknown) =>
  String(v ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export interface CorrectionRow {
  corrected_field: string;
  validation_count: number | null;
  reporter_ids: string[] | null;
  created_at?: string;
  [key: string]: unknown;
}
export interface CorrectionGroup { field: LearnableField; original: string; corrected: string; corrections: number; reporters: number }

export function groupCorrections(rows: CorrectionRow[]): CorrectionGroup[] {
  const groups = new Map<string, CorrectionGroup & { people: Set<string> }>();
  for (const row of rows) {
    if (!isLearnableField(row.corrected_field)) continue;
    const original = String(row[`original_${row.corrected_field}`] ?? "").trim();
    const corrected = String(row[`corrected_${row.corrected_field}`] ?? "").trim();
    if (!original || !corrected || normalizeValue(original) === normalizeValue(corrected)) continue;
    const key = `${row.corrected_field}|${normalizeValue(original)}|${normalizeValue(corrected)}`;
    const group = groups.get(key) ?? { field: row.corrected_field, original, corrected, corrections: 0, reporters: 0, people: new Set<string>() };
    group.corrections += Math.max(1, row.validation_count ?? 1);
    for (const id of row.reporter_ids ?? []) group.people.add(id);
    group.reporters = group.people.size;
    groups.set(key, group);
  }
  return [...groups.values()].map(({ people: _people, ...g }) => g);
}

/** Uma lição só nasce com pelo menos 3 correções vindas de 2 pessoas diferentes. */
export const qualifiesAsLesson = (g: Pick<CorrectionGroup, "corrections" | "reporters">) =>
  g.corrections >= LESSON_MIN_CORRECTIONS && g.reporters >= LESSON_MIN_REPORTERS;

/** A lição só fica ativa se a prova com fotos confirmadas não piorar. */
export const passesSafetyCheck = (baselineAccuracy: number, lessonAccuracy: number) => lessonAccuracy >= baselineAccuracy;

/** Lição ativa é desligada quando o valor que ela ensinou passa a ser corrigido pelos colecionadores. */
export const shouldDisableLesson = (contraryCorrectionsSinceActivation: number) =>
  contraryCorrectionsSinceActivation >= LESSON_DISABLE_CONTRARY;

export function shouldRetireVariant(v: { isControl: boolean; rated: number; accuracy: number | null }, controlAccuracy: number | null) {
  if (v.isControl || v.rated < VARIANT_MIN_RATED || v.accuracy == null || controlAccuracy == null) return false;
  return v.accuracy < controlAccuracy - VARIANT_MAX_GAP;
}

const FIELD_LABEL: Record<LearnableField, string> = {
  manufacturer: "fabricante da miniatura", brand: "marca do carro", model: "modelo do carro", scale: "escala", year: "ano da miniatura",
};
export const lessonPrompt = (g: Pick<CorrectionGroup, "field" | "original" | "corrected">) =>
  `ATENÇÃO (${FIELD_LABEL[g.field]}): antes de responder "${g.original}", confira os detalhes — colecionadores corrigiram repetidamente para "${g.corrected}".`;

export const answersMatch = (expected: unknown, got: unknown) => {
  const a = normalizeValue(expected), b = normalizeValue(got);
  return Boolean(a) && Boolean(b) && (a === b || a.includes(b) || b.includes(a));
};
