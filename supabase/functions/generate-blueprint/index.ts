// Generate a Brand Strategy Blueprint by aggregating all stakeholder survey
// responses for a given client and passing them through the Lovable AI Gateway.
// Returns BOTH a Markdown report (for the UI) AND a strictly typed JSON
// `presentationData` object (consumed by the PDF deck).

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { generateText, Output } from "npm:ai";
import { createOpenAICompatible } from "npm:@ai-sdk/openai-compatible";
import { z } from "npm:zod@3.25.76";
import { zodToJsonSchema } from "npm:zod-to-json-schema@3.25.1";
import { streamResponse, GatewayError } from "npm:@lovable.dev/ai-gateway@0.3.8";
import type {} from "../_shared/ai-gateway/models.d.ts";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { SYSTEM_PROMPT, buildUserPrompt } from "./prompt.ts";
import { SECTION_KEYS, SECTION_FIELDS, SECTION_LABELS, mergeSection, updateSectionMarkdown } from "./sections.ts";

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

    const userPrompt = buildUserPrompt({ client, allResponses, clientContext, supportingContent });

    const gateway = createOpenAICompatible({
      name: "lovable-ai",
      baseURL: "https://ai.gateway.lovable.dev/v1",
      headers: { "Lovable-API-Key": LOVABLE_API_KEY },
    });

    const { output: parsed } = await generateText({
      model: gateway("google/gemini-3.8-flash"),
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
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const authorization = req.headers.get("Authorization");
    if (!authorization?.startsWith("Bearer ")) return json({ error: "Sign in to generate strategy content" }, 401);
    const caller = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authorization } },
    });
    const { data: auth, error: authError } = await caller.auth.getUser(authorization.slice(7));
    if (authError || !auth.user) return json({ error: "Invalid sign-in session" }, 401);
    const { data: admin, error: roleError } = await caller.rpc("has_role", { _user_id: auth.user.id, _role: "admin" });
    if (roleError || !admin) return json({ error: "Administrator access required" }, 403);

    const parsedBody = z.object({
      clientId: z.string().uuid(),
      section: z.enum(SECTION_KEYS).optional(),
      clientContext: z.string().max(8000).optional(),
      supportingContent: z.string().max(400000).optional(),
    }).safeParse(await req.json().catch(() => null));
    if (!parsedBody.success) return json({ error: "Invalid generation request" }, 400);
    const body = parsedBody.data;
    const { clientId, section } = body;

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
      .select("id, name, entity_type, status, blueprint, presentation_data, client_context, supporting_content")
      .eq("id", clientId)
      .maybeSingle();
    if (clientErr) return json({ error: `Client lookup failed: ${clientErr.message}` }, 500);
    if (!client) return json({ error: `Client not found for id ${clientId}` }, 404);

    const surveys: { responses: unknown }[] = [];
    for (let offset = 0; ;) {
      const { data: page, error: surveysErr } = await supabase.from("surveys")
        .select("responses").eq("client_id", clientId).order("id").range(offset, offset + 499);
      if (surveysErr) return json({ error: "Could not load survey responses" }, 500);
      if (!page?.length) break;
      surveys.push(...page);
      offset += page.length;
    }
    if (surveys.length === 0) {
      return json({ error: "No survey responses found for this client" }, 400);
    }

    if (section) {
      if (client.status !== "completed" || !client.presentation_data || !client.blueprint) {
        return json({ error: "A completed strategy is required for section regeneration" }, 409);
      }
      if (section === "aesthetic" && !surveys.some(s => Object.keys((s.responses ?? {}) as object).some(k => k.startsWith("aesthetic_")))) {
        return json({ error: "This survey has no aesthetic answers to analyze" }, 400);
      }
      const shape: Record<string, z.ZodTypeAny> = {};
      for (const field of SECTION_FIELDS[section]) shape[field] = PresentationDataSchema.shape[field as keyof typeof PresentationDataSchema.shape];
      if (section === "alignment" || section === "disconnect") shape.perceptionGap = z.object({ [section]: z.string().min(1) }).strict();
      if (section === "aesthetic") shape.aesthetic = PresentationDataSchema.shape.aesthetic.unwrap();
      const sectionSchema = z.object(shape).strict();
      const outputSchema = z.object({ sectionData: sectionSchema }).strict();
      // Strict schema limits output to the selected section; the server also whitelists the merge.
      const schema = zodToJsonSchema(outputSchema, { $refStrategy: "none" });
      const stream = await streamResponse({
        model: "openai/gpt-6-astra",
        instructions: SYSTEM_PROMPT + `\nSECTION-ONLY OVERRIDE: Generate ONLY ${SECTION_LABELS[section]}. Ignore the full-report output format. Return JSON with exactly one key, sectionData, matching the supplied schema. Preserve all other sections. Use the saved strategy only for consistency, never as survey evidence.`,
        input: [{ role: "user", content: buildUserPrompt({
          client, allResponses: surveys.map(s => s.responses),
          clientContext: client.client_context ?? "", supportingContent: client.supporting_content ?? "",
        }) + `\nSaved strategy (reference only): ${JSON.stringify(client.presentation_data)}\nRegenerate only ${SECTION_LABELS[section]}. Return only JSON with sectionData; no Markdown or other sections.` }],
        text: { format: { type: "json_schema", name: "strategy_section", strict: true, schema } },
        reasoning: { effort: "low" },
        max_output_tokens: 16000,
      });
      let output = "";
      let completed = false;
      for await (const event of stream) {
        if (event.type === "response.output_text.delta") output += event.delta;
        if (event.type === "response.completed") completed = true;
        if (event.type === "response.incomplete" || event.type === "response.refusal.done") throw new Error("Section generation did not complete");
      }
      if (!completed) throw new Error("Section generation did not complete");
      const generated = outputSchema.safeParse(JSON.parse(output));
      if (!generated.success) throw new Error("Invalid section output; existing strategy retained");
      const patch = generated.data.sectionData;
      const presentationData = mergeSection(client.presentation_data, section, patch);
      const blueprint = updateSectionMarkdown(client.blueprint, section, patch);
      // Compare-and-swap avoids replacing edits or another generation made while this call ran.
      const { data: saved, error: saveError } = await supabase.from("clients")
        .update({ presentation_data: presentationData, blueprint })
        .eq("id", clientId).eq("status", "completed")
        .eq("presentation_data", JSON.stringify(client.presentation_data)).eq("blueprint", client.blueprint)
        .select("id").maybeSingle();
      if (saveError) throw saveError;
      if (!saved) return json({ error: "The strategy changed during regeneration. Reopen it before trying again; no content was replaced." }, 409);
      return json({ success: true, section, presentationData, blueprint });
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
    if (e instanceof GatewayError) console.error("Strategy AI request failed", e.toJSON());
    else console.error("Strategy generation failed", e);
    return json({ error: "Could not regenerate strategy content. Existing section content has been kept." }, 500);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
