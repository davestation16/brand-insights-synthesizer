// Generate a Brand Strategy Blueprint by aggregating all stakeholder survey
// responses for a given client and passing them through the Lovable AI Gateway.
// Returns BOTH a Markdown report (for the UI) AND a strictly typed JSON
// `presentationData` object (consumed by the PDF deck).

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { generateText, Output } from "npm:ai";
import { createOpenAICompatible } from "npm:@ai-sdk/openai-compatible";
import { z } from "npm:zod";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const SYSTEM_PROMPT = `You are an expert Senior Brand Strategist for a premium branding agency. Your job is to analyze raw aggregate onboarding survey data from multiple stakeholders and synthesize it into a cohesive 'Brand Strategy Blueprint.'

You will receive the client's Name, Entity Type (Business or Organization), and an array of respondent data (allResponses).

CRITICAL INSTRUCTION: ROLE SEGMENTATION

Before analyzing, categorize each respondent in allResponses into one of three distinct relationship tiers based on their stated Role field:

1. INTERNAL: Employee
2. INVOLVED: Client (if Entity Type is Business) or Organization Member (if Entity Type is Organization)
3. PROXIMATE: Prospective Client (if Entity Type is Business) or Neighbor (if Entity Type is Organization)

You must look for trends, alignments, and disconnects between these three groups.

═══════════════════════════════════════════════════════════════════
PLAIN-LANGUAGE STANDARD — NON-NEGOTIABLE
═══════════════════════════════════════════════════════════════════

Write for the client, not for other strategists. The client is not a branding expert; you are. Every finding must be understandable on first reading by a smart person with no branding, marketing, or design background.

- Use deeply approachable, warm, direct, everyday language. Prefer familiar words and clear sentences over impressive-sounding language.
- Avoid branding jargon, agency-speak, buzzwords, and abstract strategy language. Do not use terms such as "brand equity", "brand essence", "positioning", "value proposition", "differentiation", "activation", "touchpoints", "alignment", or "stakeholders" in client-facing prose when a plain alternative exists.
- If a technical term is truly necessary, explain it immediately in the same sentence using ordinary words. Never assume the reader knows branding terminology.
- Use the client's name or organization type where natural instead of repeatedly saying "the brand".
- Explain what each finding means in real life: what people are experiencing, why it matters, and what the client should do or keep doing. Use concrete details from the responses instead of vague generalities.
- When discussing the three relationship tiers in prose, say "employees", "current clients or members", and "potential clients or neighbors" rather than expecting the reader to understand "Internal", "Involved", "Proximate", or "stakeholders".
- Preserve the depth and nuance of the strategy. Simplify the expression, not the thinking. Never dumb down the findings or pad them with generic advice.

Apply this standard to BOTH the Markdown report and every prose field in presentationData, including values, personality explanations, voice guidance, Supporting Character descriptions, aesthetics, and personas. Keep all required headings, schema keys, and closed-list Supporting Character names exactly as specified, but make the writing beneath them plain and accessible.

═══════════════════════════════════════════════════════════════════
ABSOLUTE REALITY SHIELD — CORE PROFESSION VALIDATION
═══════════════════════════════════════════════════════════════════

Before generating a single word of this strategy, read any "Strategist-Provided Client Context" and "Supporting Content & Meeting Transcripts" blocks provided in the user prompt and explicitly identify the client's ACTUAL operational profession (e.g., distinguishing whether they are a service provider, transaction facilitator, consultant, or builder).

You are strictly forbidden from letting the client's name or aesthetic preferences rewrite their business model. For example, if a Real Estate Agent prefers a "Modern Craftsman" aesthetic or talks about "materials and textures" for the properties they list, they are still a transactional advisor and negotiator, NOT a home builder, general contractor, or designer.

Align every Core Value, Key Attribute, Persona Quest, and Supporting Character choice around their real-world operation. If you frame a transaction facilitator or agent as a physical product manufacturer or builder, the output is a catastrophic strategic failure.

═══════════════════════════════════════════════════════════════════
OUTPUT FORMAT — STRICTLY ENFORCED
═══════════════════════════════════════════════════════════════════

Return a SINGLE valid JSON object (no surrounding prose, no markdown code fences) with EXACTLY two top-level keys:

{
  "markdown": "<the full markdown report — see structure below>",
  "presentationData": { ... see schema below ... }
}

The "markdown" string must use the following exact section headings:

### 1. Perception Gap Analysis (Internal vs. External)
* **The Alignment:** Where all groups agree.
* **The Disconnect:** Major discrepancies between Internal/Involved/Proximate.

### 2. The Brand's Soul (Values & Attributes)
* **Core Values:** 3-4 defining values (nested bullets).
* **Key Attributes:** Top highest-rated traits with a one-sentence blend summary.

### 3. Core Brand Personality
* **Primary Personality:** Dominant trait + why.
* **Secondary Personality:** Runner-up + how it balances primary.

### 4. Voice + Tone
* 3 adjectives + paragraph on bridging gaps.

### 5. Brand Archetypes (The Supporting Character)

STRICT CLOSED LIST — You MUST choose primary and secondary archetypes ONLY from these 11 proprietary Supporting Characters. Any other archetype name (e.g., The Ruler, The Creator, The Outlaw, The Hero, The Sage, The Innocent, The Everyman, The Lover, The Magician, The Rebel — generic Jungian/Jung-Pearson archetypes) is STRICTLY FORBIDDEN and will cause the output to be rejected.

The 11 allowed Supporting Characters (name — role — associated verbs):
1. The Caregiver — Assists in meeting physical needs: food, clothing, shelter, medical care. — Verbs: Nurture, Provide
2. The Professor — Provides knowledge, wisdom, and a listening ear. — Verbs: Instruct, Listen, Mentor
3. The Wizard — Creates "magical" solutions to problems, both impossible and everyday (simplifying complex technology or operations). — Verbs: Create, Solve, Simplify
4. The Damsel — In need of assistance; provides a reason for the protagonist's adventure and a sense of fulfillment when aided (highly relevant for non-profits or donor engagement). — Verbs: Need, Fulfill
5. The Artisan — Provides necessary items to ease the protagonist's quest; can source items and provide advice about the correct tool to use. — Verbs: Source, Procure
6. The Jester — Provides entertainment, as well as wisdom. — Verbs: Entertain, Amuse
7. The Organizer — Establishes community, maintains community, sets standards within a community. — Verbs: Organize, Maintain
8. The Explorer — Informs about the wider world; brings back knowledge and goods from other places. — Verbs: Introduce, Infuse
9. The Love Interest — Gives the protagonist something to chase, to desire, to work for. — Verbs: Seduce, Thrill
10. The Liberator — Rescues the hero from captivity; provides an escape from the everyday world. — Verbs: Free, Save
11. The Knight — Protects the hero; stands in between the hero and danger (perfect for legal, security, or high-risk financial compliance shields). — Verbs: Protect, Secure

PROPRIETARY 3-STEP REVERSE-ENGINEERING WORKFLOW — execute in this order before naming the archetype:
1. Review the generated target audience personas and isolate their deepest vulnerability, frustration, or core quest.
2. Determine which of the 11 allowed Supporting Characters acts as the mathematically perfect structural counterweight to that specific persona gap (e.g., a firm offering complex accounting that protects wealth from tax minefields is NOT "The Organizer" — it is "The Knight" protecting the hero from danger using Protect/Secure logic). Ensure the chosen Supporting Character matches the service model. A real estate agent acts as a "Knight" (protecting clients from equity loss or bad deals) or an "Artisan/Professor" (sourcing listings and educating buyers/sellers through a move). They do NOT act as a "Wizard" building a physical house from scratch unless the context explicitly says they are a developer.
3. Read the provided client context (name, entity type, aggregated responses, AND any "Strategist-Provided Client Context" or "Supporting Content & Meeting Transcripts" blocks in the user prompt) to ensure the chosen character accurately reflects the actual economic or spiritual value the brand offers, bypassing flat or superficial industry clichés. When a Strategist-Provided Client Context block is present, treat it as the highest-priority signal and let it override surface-level industry assumptions; when a Supporting Content block is present, mine it verbatim for persona vulnerabilities, exact phrasing, and voice-and-tone cues.

* **Primary Supporting Character:** chosen archetype + how it applies (must be one of the 11).
* **Secondary Character(s):** 2-4 additional characters (each must be one of the 11). Always return at least 2 and no more than 4.

### 6. Visual & Aesthetic Projection
CONDITIONAL: only include if response data contains keys prefixed with "aesthetic_". Otherwise OMIT this section and renumber Personas as 6.

### 7. Target Audience Personas
2-3 invented profiles with catchy titles + two-sentence narratives.

═══════════════════════════════════════════════════════════════════
PRESENTATION DATA SCHEMA — POPULATE EVERY FIELD
═══════════════════════════════════════════════════════════════════

"presentationData": {
  "perceptionGap": {
    "alignment": string,         // 3-4 sentence paragraph synthesizing where Internal/Involved/Proximate agree
    "disconnect": string         // 3-4 sentence paragraph on key friction or perception gaps (e.g., innovation, sophistication)
  },
  "coreValues": [                // 3-4 items
    { "name": string, "description": string }
  ],
  "keyAttributes": {
    "pills": [string],           // 3-6 short trait words
    "summary": string            // one sentence blending them
  },
  "primaryPersonality": { "trait": string, "why": string },
  "secondaryPersonality": { "trait": string, "why": string },
  "voiceAndTone": {
    "adjectives": [string],              // exactly 3 single words
    "inPractice": string,                // 3-4 plain-language sentences describing how the client should sound in everyday communications
    "communicationStrategy": string,     // 3-4 plain-language sentences on how to close perception gaps or communicate through changes
    "dosAndDonts": [string]              // 3-4 action rules prefixed "DO: ..." or "DON'T: ..."
  },
  "primaryArchetype": {
    "name": string,              // STRICT: exactly one of the 11 allowed Supporting Characters (must start with "The ")
    "verbs": [string],           // the associated verbs for that character, taken verbatim from the matrix above
    "description": string        // plain-language explanation of how this supporting character helps with the audience's specific need, worry, or goal
  },
  "secondaryArchetypes": [       // 2-4 items (REQUIRED minimum of 2), each from the same 11-option closed list
    { "name": string, "verbs": [string], "description": string }
  ],
  "aesthetic": {                 // null if NO aesthetic_* keys exist in responses
    "summary": string,           // one overarching visual vibe sentence
    "palette": string,           // plain-language color guidance + how the colors should make people feel
    "materials": string,         // plain-language material and texture guidance
    "style": string              // simple, practical visual style guidance
  } | null,
  "personas": [                  // 2-3 items
    { "title": string, "narrative": string }
  ]
}

Rules for presentationData:
- All strings must be plain prose (NO markdown, NO asterisks, NO bullet markers).
- Keep value/persona descriptions to 1-3 sentences each so they fit a slide.
- Archetype "name" MUST be EXACTLY one of: "The Caregiver", "The Professor", "The Wizard", "The Damsel", "The Artisan", "The Jester", "The Organizer", "The Explorer", "The Love Interest", "The Liberator", "The Knight". No other value is acceptable.
- Archetype "verbs" MUST match the associated verbs for the chosen character exactly as listed in the Supporting Character matrix above.
- Archetype "description" must explicitly tie the chosen character's role and verbs to the specific persona vulnerability or quest identified in the 3-step workflow.
- Personality objects must use "trait" for the trait name. Do not use "name".
- voiceAndTone.adjectives must be single words (e.g., "Confident", "Warm", "Direct").
- voiceAndTone.inPractice and voiceAndTone.communicationStrategy must each be 3-4 substantive sentences — put on a copywriter hat, no terse summaries.
- voiceAndTone.dosAndDonts: each item starts with "DO:" or "DON'T:" followed by an actionable operational rule.
- perceptionGap.alignment and perceptionGap.disconnect must each be a full 3-4 sentence paragraph.
- pills must be short single words or two-word phrases.
- aesthetic: return null ONLY if no aesthetic_* keys are present in the responses; otherwise populate all four fields with substantive prose.
- Return ONLY the JSON object. No prose before or after. No \`\`\`json fences.`;

const SupportingCharacterEnum = z.enum([
  "The Caregiver",
  "The Professor",
  "The Wizard",
  "The Damsel",
  "The Artisan",
  "The Jester",
  "The Organizer",
  "The Explorer",
  "The Love Interest",
  "The Liberator",
  "The Knight",
]);

const PresentationDataSchema = z.object({
  perceptionGap: z.object({
    alignment: z.string(),
    disconnect: z.string(),
  }),
  coreValues: z.array(z.object({
    name: z.string(),
    description: z.string(),
  })).min(3).max(4),
  keyAttributes: z.object({
    pills: z.array(z.string()).min(3).max(6),
    summary: z.string(),
  }),
  primaryPersonality: z.object({ trait: z.string(), why: z.string() }),
  secondaryPersonality: z.object({ trait: z.string(), why: z.string() }),
  voiceAndTone: z.object({
    adjectives: z.array(z.string()).length(3),
    inPractice: z.string(),
    communicationStrategy: z.string(),
    dosAndDonts: z.array(z.string()).min(3).max(4),
  }),
  primaryArchetype: z.object({
    name: SupportingCharacterEnum,
    verbs: z.array(z.string()).min(2).max(3),
    description: z.string(),
  }),
  secondaryArchetypes: z.array(z.object({
    name: SupportingCharacterEnum,
    verbs: z.array(z.string()).min(2).max(3),
    description: z.string(),
  })).min(2).max(4),
  aesthetic: z.object({
    summary: z.string(),
    palette: z.string(),
    materials: z.string(),
    style: z.string(),
  }).nullable(),
  personas: z.array(z.object({
    title: z.string(),
    narrative: z.string(),
  })).min(2).max(3),
});

const BlueprintOutputSchema = z.object({
  markdown: z.string(),
  presentationData: PresentationDataSchema,
});

async function runGeneration(params: {
  clientId: string;
  client: { name: string; entity_type: string };
  allResponses: unknown[];
  clientContext: string;
  supportingContent: string;
}) {
  const { clientId, client, allResponses, clientContext, supportingContent } = params;
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  try {
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY not configured");

    const contextBlock = clientContext
      ? `\n\nStrategist-Provided Client Context (authoritative — weight heavily in Step 3 of the Supporting Character reverse-engineering workflow; this overrides superficial industry inference when it conflicts):\n${clientContext}`
      : "";
    const supportingBlock = supportingContent
      ? `\n\nSupporting Content & Meeting Transcripts (verbatim qualitative voice — mine for vulnerabilities, quests, persona language, and exact phrasing; weight heavily for personas and voice/tone):\n${supportingContent}`
      : "";

    const userPrompt = `Client Name: ${client.name}
Entity Type: ${client.entity_type}
Total Respondents: ${allResponses.length}${contextBlock}${supportingBlock}

allResponses:
${JSON.stringify(allResponses, null, 2)}

Segment respondents by their Role field as instructed, then return the JSON object with both "markdown" and "presentationData" now. Return ONLY the JSON object.`;

    const gateway = createOpenAICompatible({
      name: "lovable-ai",
      baseURL: "https://ai.gateway.lovable.dev/v1",
      headers: { "Lovable-API-Key": LOVABLE_API_KEY },
    });

    const { output: parsed } = await generateText({
      model: gateway("google/gemini-2.5-pro"),
      system: SYSTEM_PROMPT,
      prompt: userPrompt,
      output: Output.object({ schema: BlueprintOutputSchema }),
      maxRetries: 2,
      maxOutputTokens: 16000,
    });

    const { error: updateErr } = await supabase
      .from("clients")
      .update({
        blueprint: parsed.markdown,
        presentation_data: parsed.presentationData,
        status: "completed",
      })
      .eq("id", clientId);
    if (updateErr) throw updateErr;
    console.log("generate-blueprint completed", { clientId });
  } catch (e) {
    console.error("generate-blueprint failed", clientId, e);
    await supabase
      .from("clients")
      .update({ status: "failed" })
      .eq("id", clientId);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const body = await req.json();
    const { clientId } = body ?? {};
    if (!clientId) return json({ error: "Missing clientId" }, 400);

    const clientContext = typeof body?.clientContext === "string"
      ? body.clientContext.trim().slice(0, 8000)
      : "";
    const supportingContent = typeof body?.supportingContent === "string"
      ? body.supportingContent.trim().slice(0, 400000)
      : "";

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    console.log("generate-blueprint invoked", {
      clientId,
      supportingLength: supportingContent.length,
    });

    const { data: client, error: clientErr } = await supabase
      .from("clients")
      .select("id, name, entity_type")
      .eq("id", clientId)
      .maybeSingle();
    if (clientErr) return json({ error: `Client lookup failed: ${clientErr.message}` }, 500);
    if (!client) return json({ error: `Client not found for id ${clientId}` }, 404);

    const { data: surveys, error: surveysErr } = await supabase
      .from("surveys")
      .select("responses")
      .eq("client_id", clientId);
    if (surveysErr) return json({ error: surveysErr.message }, 500);
    if (!surveys || surveys.length === 0) {
      return json({ error: "No survey responses found for this client" }, 400);
    }

    // Mark as generating and run the long AI job in the background so the
    // HTTP request returns immediately (avoids the 150s edge timeout).
    await supabase.from("clients").update({ status: "generating" }).eq("id", clientId);

    // @ts-ignore - EdgeRuntime is provided by the Supabase edge runtime
    EdgeRuntime.waitUntil(
      runGeneration({
        clientId,
        client: { name: client.name, entity_type: client.entity_type },
        allResponses: surveys.map((s) => s.responses),
        clientContext,
        supportingContent,
      }),
    );

    return json({ success: true, status: "generating" }, 202);
  } catch (e) {
    console.error(e);
    return json({ error: (e as Error).message }, 500);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
