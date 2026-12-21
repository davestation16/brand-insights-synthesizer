// Generate a Brand Strategy Blueprint by aggregating all stakeholder survey
// responses for a given client and passing them through the Lovable AI Gateway.
// Returns BOTH a Markdown report (for the UI) AND a strictly typed JSON
// `presentationData` object (consumed by the PDF deck).

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { generateText, Output } from "npm:ai";
import { createOpenAICompatible } from "npm:@ai-sdk/openai-compatible";
import { z } from "npm:zod";
import { SYSTEM_PROMPT, buildUserPrompt } from "./prompt.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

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
