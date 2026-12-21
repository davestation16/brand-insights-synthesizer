import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import StrategyEditor from "@/components/StrategyEditor";
import { SECTION_KEYS, SECTION_FIELDS, SECTION_LABELS, mergeSection, updateSectionMarkdown } from "../../supabase/functions/generate-blueprint/sections";
import type { PresentationData } from "@/components/BlueprintDeck";

export const fixture: PresentationData = {
  perceptionGap: { alignment: "Original agreement.", disconnect: "Original disconnect." },
  coreValues: [{ name: "Care", description: "Original care." }],
  keyAttributes: { pills: ["Kind"], summary: "Original attributes." },
  primaryPersonality: { trait: "Warm", why: "Original primary." },
  secondaryPersonality: { trait: "Honest", why: "Original secondary." },
  voiceAndTone: { adjectives: ["Warm", "Clear", "Direct"], inPractice: "Original practice.", communicationStrategy: "Original guidance.", dosAndDonts: ["DO: Listen."] },
  primaryArchetype: { name: "The Caregiver", description: "Original character." },
  secondaryArchetypes: [{ name: "The Professor", description: "Original support." }],
  personas: [{ title: "Neighbor", narrative: "Original persona." }],
  aesthetic: { summary: "Original feel.", palette: "Original color.", materials: "Original texture.", style: "Original style." },
};
export const markdown = `### 1. Perception Gap Analysis (Internal vs. External)
* **The Alignment:** Original agreement.
* **The Disconnect:** Original disconnect.

### 2. The Brand's Soul (Values & Attributes)
* **Core Values:**
  * **Care:** Original care.
* **Key Attributes:** Kind. Original attributes.

### 3. Core Brand Personality
* **Primary Personality:** Warm. Original primary.
* **Secondary Personality:** Honest. Original secondary.

### 4. Voice + Tone
* Original voice.

### 5. Brand Archetypes (The Supporting Character)
* **Primary Supporting Character:** The Caregiver. Original character.
* **Secondary Character(s):**
  * The Professor. Original support.

### 6. Visual & Aesthetic Projection
* Original aesthetic.

### 7. Target Audience Personas
* Original persona.
`;

describe("section-only regeneration", () => {
  it("changes Disconnect alone, retaining Alignment and every other field and Markdown character", () => {
    const patch = { perceptionGap: { alignment: "Unwanted change", disconnect: "New finding." }, coreValues: [] };
    const next = mergeSection(fixture as unknown as Record<string, unknown>, "disconnect", patch);
    expect(next).toEqual({ ...fixture, perceptionGap: { ...fixture.perceptionGap, disconnect: "New finding." } });
    expect(fixture.perceptionGap.disconnect).toBe("Original disconnect.");
    expect(updateSectionMarkdown(markdown, "disconnect", patch)).toBe(markdown.replace("Original disconnect.", "New finding."));
  });

  for (const section of SECTION_KEYS) {
    it(`preserves unrelated fields when regenerating ${section}`, () => {
      const patch = section === "alignment" || section === "disconnect"
        ? { perceptionGap: { [section]: "Updated finding." } }
        : Object.fromEntries(SECTION_FIELDS[section].map(field => [field, (fixture as unknown as Record<string, unknown>)[field]]));
      const next = mergeSection(fixture as unknown as Record<string, unknown>, section, { ...patch, rogue: "discard me" });
      for (const key of Object.keys(fixture)) {
        if (!SECTION_FIELDS[section].includes(key)) expect(next[key]).toEqual((fixture as unknown as Record<string, unknown>)[key]);
      }
      expect(next).not.toHaveProperty("rogue");
      const updated = updateSectionMarkdown(markdown, section, patch);
      expect(updated.match(/^### /gm)).toHaveLength(7);
      if (section !== "personas") expect(updated).toContain("* Original persona.");
      if (section !== "voiceAndTone") expect(updated).toContain("* Original voice.");
    });
  }

  it("rejects unsafe missing Markdown targets instead of replacing the whole report", () => {
    expect(() => updateSectionMarkdown("Unstructured old report", "disconnect", { perceptionGap: { disconnect: "New" } })).toThrow("No changes saved");
    expect(() => mergeSection(fixture as unknown as Record<string, unknown>, "disconnect", {})).toThrow("Missing perception finding");
  });

  it("sends the exact section key from each regeneration button", () => {
    const onRegenerate = vi.fn();
    render(<StrategyEditor value={fixture} onFieldCommit={vi.fn()} onRegenerate={onRegenerate} />);
    for (const section of SECTION_KEYS) {
      fireEvent.click(screen.getByRole("button", { name: `Regenerate ${SECTION_LABELS[section]}` }));
      expect(onRegenerate).toHaveBeenLastCalledWith(section);
    }
    cleanup();
  });

  it("prevents edits and duplicate section requests while generation is running", () => {
    render(<StrategyEditor value={fixture} onFieldCommit={vi.fn()} onRegenerate={vi.fn()} regeneratingSection="disconnect" />);
    expect(screen.getByRole("button", { name: "Regenerate Disconnect" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Regenerate Core Values" })).toBeDisabled();
    expect(screen.getAllByRole("textbox").every(input => input.closest("fieldset")?.disabled)).toBe(true);
    cleanup();
  });
});
