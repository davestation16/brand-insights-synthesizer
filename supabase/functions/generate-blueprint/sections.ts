export const SECTION_KEYS = ["perceptionGap", "alignment", "disconnect", "coreValues", "keyAttributes", "personality", "voiceAndTone", "primaryArchetype", "secondaryArchetypes", "personas", "aesthetic"] as const;
export type SectionKey = typeof SECTION_KEYS[number];
export const SECTION_LABELS: Record<SectionKey, string> = {
  perceptionGap: "Perception Gap", alignment: "Alignment", disconnect: "Disconnect",
  coreValues: "Core Values", keyAttributes: "Key Attributes", personality: "Personality",
  voiceAndTone: "Voice & Tone", primaryArchetype: "Primary Archetype",
  secondaryArchetypes: "Secondary Archetypes", personas: "Personas", aesthetic: "Aesthetic (Visual Identity)",
};
export const SECTION_FIELDS: Record<SectionKey, readonly string[]> = {
  perceptionGap: ["perceptionGap"], alignment: ["perceptionGap"], disconnect: ["perceptionGap"],
  coreValues: ["coreValues"], keyAttributes: ["keyAttributes"], personality: ["primaryPersonality", "secondaryPersonality"],
  voiceAndTone: ["voiceAndTone"], primaryArchetype: ["primaryArchetype"], secondaryArchetypes: ["secondaryArchetypes"],
  personas: ["personas"], aesthetic: ["aesthetic"],
};

export function mergeSection(current: Record<string, unknown>, section: SectionKey, patch: Record<string, unknown>) {
  const next = { ...current };
  if (section === "alignment" || section === "disconnect") {
    const gap = patch.perceptionGap as Record<string, unknown>;
    if (typeof gap?.[section] !== "string") throw new Error("Missing perception finding");
    next.perceptionGap = { ...(current.perceptionGap as object), [section]: gap[section] };
  } else {
    for (const field of SECTION_FIELDS[section]) {
      if (!(field in patch)) throw new Error(`Missing ${field}`);
      next[field] = patch[field];
    }
  }
  return next;
}

const text = (v: unknown): string => typeof v === "string" ? v.replace(/\n+/g, " ") : "";
const record = (v: unknown): Record<string, unknown> => v && typeof v === "object" ? v as Record<string, unknown> : {};
const items = (v: unknown): Record<string, unknown>[] => Array.isArray(v) ? v.map(record) : [];
const words = (v: unknown): string => Array.isArray(v) ? v.map(text).join(", ") : "";
const bullet = (name: string, content: string) => `* **${name}:** ${content}`;
const character = (v: unknown) => { const a = record(v); return `${text(a.name)}. ${text(a.description)}`; };

// Only the selected Markdown span is replaced; every other character is retained.
export function updateSectionMarkdown(markdown: string, section: SectionKey, patch: Record<string, unknown>): string {
  const replaceSpan = (start: number, end: number, content: string) => {
    const old = markdown.slice(start, end);
    const trailing = old.match(/\s*$/)?.[0] ?? "";
    return markdown.slice(0, start) + content.trimEnd() + trailing + markdown.slice(end);
  };
  const replaceBullet = (label: string, content: string) => {
    const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const match = new RegExp(`^[*\\-] \\*\\*${escaped}:\\*\\*`, "m").exec(markdown);
    if (!match) throw new Error(`Cannot safely locate ${label} in the report. No changes saved.`);
    const after = markdown.slice(match.index + match[0].length);
    const boundary = /\n(?=[*\-] \*\*|### )/.exec(after);
    const end = boundary ? match.index + match[0].length + boundary.index : markdown.length;
    return replaceSpan(match.index, end, bullet(label, content));
  };
  const replaceHeading = (title: string, content: string) => {
    const escaped = title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const match = new RegExp(`^### \\d+\\. ${escaped}[^\\n]*\\n`, "m").exec(markdown);
    if (!match) throw new Error(`Cannot safely locate ${title} in the report. No changes saved.`);
    const start = match.index + match[0].length;
    const next = /^### /m.exec(markdown.slice(start));
    return replaceSpan(start, next ? start + next.index : markdown.length, content);
  };
  const gap = record(patch.perceptionGap);
  switch (section) {
    case "alignment": return replaceBullet("The Alignment", text(gap.alignment));
    case "disconnect": return replaceBullet("The Disconnect", text(gap.disconnect));
    case "perceptionGap": return replaceHeading("Perception Gap Analysis", `${bullet("The Alignment", text(gap.alignment))}\n${bullet("The Disconnect", text(gap.disconnect))}`);
    case "coreValues": return replaceBullet("Core Values", "\n" + items(patch.coreValues).map(v => `  * **${text(v.name)}:** ${text(v.description)}`).join("\n"));
    case "keyAttributes": { const a = record(patch.keyAttributes); return replaceBullet("Key Attributes", `${words(a.pills)}. ${text(a.summary)}`); }
    case "personality": { const a = record(patch.primaryPersonality); const b = record(patch.secondaryPersonality); return replaceHeading("Core Brand Personality", `${bullet("Primary Personality", `${text(a.trait)}. ${text(a.why)}`)}\n${bullet("Secondary Personality", `${text(b.trait)}. ${text(b.why)}`)}`); }
    case "voiceAndTone": { const a = record(patch.voiceAndTone); return replaceHeading("Voice + Tone", `* ${words(a.adjectives)}.\n* ${text(a.inPractice)}\n* ${text(a.communicationStrategy)}\n${Array.isArray(a.dosAndDonts) ? a.dosAndDonts.map(v => `* ${text(v)}`).join("\n") : ""}`); }
    case "primaryArchetype": return replaceBullet("Primary Supporting Character", character(patch.primaryArchetype));
    case "secondaryArchetypes": return replaceBullet("Secondary Character(s)", "\n" + items(patch.secondaryArchetypes).map(v => `  * ${character(v)}`).join("\n"));
    case "personas": return replaceHeading("Target Audience Personas", items(patch.personas).map(v => bullet(text(v.title), text(v.narrative))).join("\n"));
    case "aesthetic": { const a = record(patch.aesthetic); return replaceHeading("Visual & Aesthetic Projection", [text(a.summary), bullet("Palette", text(a.palette)), bullet("Materials", text(a.materials)), bullet("Style", text(a.style))].join("\n")); }
  }
}
