import { describe, expect, it } from "vitest";
import { groupCorrections, passesSafetyCheck, qualifiesAsLesson, shouldDisableLesson, shouldRetireVariant } from "../../supabase/functions/_shared/scannerLearningRules";

const row = (reporters: string[], count = 1) => ({
  corrected_field: "manufacturer", original_manufacturer: "Matchbox", corrected_manufacturer: "Majorette",
  validation_count: count, reporter_ids: reporters,
});

describe("aprendizado do scanner", () => {
  it("só cria lição com 3 correções de 2 pessoas diferentes", () => {
    expect(qualifiesAsLesson(groupCorrections([row(["a"], 3)])[0])).toBe(false);
    expect(qualifiesAsLesson(groupCorrections([row(["a", "b"], 2)])[0])).toBe(false);
    expect(qualifiesAsLesson(groupCorrections([row(["a", "b"], 3)])[0])).toBe(true);
  });

  it("soma correções iguais escritas de formas diferentes", () => {
    const groups = groupCorrections([row(["a"], 2), { ...row(["b"]), original_manufacturer: " matchbox " }]);
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ corrections: 3, reporters: 2 });
  });

  it("ignora campos não aprendidos e correções sem mudança", () => {
    expect(groupCorrections([{ ...row(["a"]), corrected_field: "color" }, { ...row(["a"]), corrected_manufacturer: "MATCHBOX" }])).toHaveLength(0);
  });

  it("só ativa a lição quando a prova não piora", () => {
    expect(passesSafetyCheck(0.75, 0.74)).toBe(false);
    expect(passesSafetyCheck(0.75, 0.75)).toBe(true);
  });

  it("desliga a lição após 2 correções contrárias", () => {
    expect(shouldDisableLesson(1)).toBe(false);
    expect(shouldDisableLesson(2)).toBe(true);
  });

  it("nunca aposenta o controle e exige 20 avaliações", () => {
    expect(shouldRetireVariant({ isControl: true, rated: 50, accuracy: 0.1 }, 0.9)).toBe(false);
    expect(shouldRetireVariant({ isControl: false, rated: 19, accuracy: 0.1 }, 0.9)).toBe(false);
    expect(shouldRetireVariant({ isControl: false, rated: 20, accuracy: 0.85 }, 0.9)).toBe(false);
    expect(shouldRetireVariant({ isControl: false, rated: 20, accuracy: 0.7 }, 0.9)).toBe(true);
  });
});
