import { describe, expect, it } from "vitest";
import { buildUserPrompt, SYSTEM_PROMPT } from "../../supabase/functions/generate-blueprint/prompt";

const client = { name: "Example Church", entity_type: "Church" };

describe("survey-first blueprint prompt", () => {
  it("places unchanged survey evidence before separately labeled strategist background", () => {
    const allResponses = [
      { role: "Leadership (Committee/Council/Employee)", perception_sincere: 3 },
      { role: "Member/Regular Attendee", perception_sincere: 5 },
    ];
    const prompt = buildUserPrompt({
      client,
      allResponses,
      clientContext: "A neighborhood church.",
      supportingContent: "Leaders want more polished graphics.",
    });
    const evidenceStart = prompt.indexOf("allResponses (PRIMARY EVIDENCE");
    const backgroundStart = prompt.indexOf("Strategist-Provided Client Context");
    const evidence = prompt.slice(evidenceStart, backgroundStart);
    expect(evidenceStart).toBeGreaterThan(-1);
    expect(backgroundStart).toBeGreaterThan(evidenceStart);
    expect(evidence).toContain(JSON.stringify(allResponses, null, 2));
    expect(evidence).not.toContain("polished graphics");
    expect(prompt).toContain("Total Respondents: 2");
    expect(prompt).toContain("operational background only, NOT survey evidence");
    expect(prompt).toContain("separate background for recommendations, NOT survey responses");
  });

  it("does not invent background blocks or respondent groups when none are supplied", () => {
    const prompt = buildUserPrompt({ client, allResponses: [], clientContext: "", supportingContent: "" });
    expect(prompt).toContain("Total Respondents: 0");
    expect(prompt).not.toContain("Strategist-Provided Client Context");
    expect(prompt).not.toContain("Supporting Content & Meeting Transcripts");
    expect(prompt).toContain("if there is no clear gap, say so");
  });

  it("requires survey-only findings in both report formats without competing context-priority rules", () => {
    expect(SYSTEM_PROMPT).toContain("For BOTH the Markdown Perception Gap Analysis and presentationData.perceptionGap, use survey answers ONLY");
    expect(SYSTEM_PROMPT).toContain("Do not turn a strategist's concern into a leadership-versus-members disconnect");
    expect(SYSTEM_PROMPT).toContain("There isn't any strong disconnect present in the survey data.");
    expect(SYSTEM_PROMPT).not.toMatch(/highest-priority signal|weight heavily|Before generating a single word/);
  });

  it("replaces the long-paragraph requirement with concise, plain-language perception instructions", () => {
    expect(SYSTEM_PROMPT).toContain("Keep alignment and disconnect EACH to 1–2 short sentences and at most 60 words");
    expect(SYSTEM_PROMPT).toContain('Never use "strategic perception gap", "brand consistency", "touchpoints"');
    expect(SYSTEM_PROMPT).not.toContain("perceptionGap.alignment and perceptionGap.disconnect must each be a full 3-4 sentence paragraph");
  });

  it("keeps the no-disconnect instruction even when supplied context describes a conflict", () => {
    const allResponses = [
      { role: "Leadership", perception_sincere: 5 },
      { role: "Member", perception_sincere: 5 },
    ];
    const prompt = buildUserPrompt({
      client,
      allResponses,
      clientContext: "Leaders want polish but members dislike it.",
      supportingContent: "There may be a subtle tension around communications.",
    });
    expect(prompt).toContain(JSON.stringify(allResponses, null, 2));
    const finalInstructions = prompt.slice(prompt.lastIndexOf("Compare the survey answers"));
    expect(finalInstructions).toContain('using exactly "There isn\'t any strong disconnect present in the survey data."');
    expect(finalInstructions).toContain("Do not fish for a disconnect, fall back to context, or append a speculative concern");
    expect(SYSTEM_PROMPT).toContain("Stop after the no-disconnect sentence");
    expect(SYSTEM_PROMPT).toContain("a complete and valid disconnect finding in BOTH the Markdown report and presentationData.perceptionGap.disconnect");
  });

  it("instructs both aesthetic outputs to translate feeling into website choices instead of construction features", () => {
    expect(SYSTEM_PROMPT).toContain("Apply this translation to BOTH the Markdown Visual & Aesthetic Projection section and every presentationData.aesthetic field");
    expect(SYSTEM_PROMPT).toContain("Craftsman architecture and exposed timbers can suggest a down-to-earth, DIY sensibility");
    expect(SYSTEM_PROMPT).toContain("It does NOT mean recommending timber beams, construction materials, or a wood-grain background");
    expect(SYSTEM_PROMPT).toContain("The aesthetic.materials field describes the visual treatment of digital surfaces");
    expect(SYSTEM_PROMPT).not.toContain("// plain-language material and texture guidance");
  });

  it("preserves selections as evidence while requesting a separate, qualified aesthetic interpretation", () => {
    const allResponses = [{ aesthetic_architecture: "Craftsman", aesthetic_material: "Wood" }];
    const prompt = buildUserPrompt({ client, allResponses, clientContext: "", supportingContent: "" });
    expect(prompt).toContain(JSON.stringify(allResponses, null, 2));
    expect(prompt).toContain("interpret the feeling behind the combined selections and translate it into website direction");
    expect(SYSTEM_PROMPT).toContain("Separate observation from interpretation");
    expect(SYSTEM_PROMPT).toContain("Examples above are illustrations, not a fixed recipe for every client");
  });
});