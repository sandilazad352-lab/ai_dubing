import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { SubtitleCue, TranslationProviderEnum, ApiError, ErrorCodes } from "@avd/shared-types";

interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

interface ChatCompletionResponse {
  content: string;
}

@Injectable()
export class TranslationService {
  private readonly logger = new Logger(TranslationService.name);

  constructor(private readonly config: ConfigService) {}

  async translateCues(
    cues: SubtitleCue[],
    sourceLanguage: string,
    targetLanguage: string,
    provider: TranslationProviderEnum,
  ): Promise<SubtitleCue[]> {
    if (!cues.length) return [];
    if (sourceLanguage === targetLanguage) return cues;

    // Translate in batches to keep prompt context reasonable and respect rate limits.
    const batchSize = 30;
    const out: SubtitleCue[] = [];
    for (let i = 0; i < cues.length; i += batchSize) {
      const batch = cues.slice(i, i + batchSize);
      const translated = await this.translateBatch(batch, sourceLanguage, targetLanguage, provider);
      out.push(...translated);
    }
    return out;
  }

  private async translateBatch(
    batch: SubtitleCue[],
    sourceLanguage: string,
    targetLanguage: string,
    provider: TranslationProviderEnum,
  ): Promise<SubtitleCue[]> {
    const systemPrompt =
      `You are a professional subtitle translator. Translate the user's subtitles from ${sourceLanguage} to ${targetLanguage}. ` +
      "Preserve timing markers, line breaks, and speaker intent. Keep translations natural and concise so they fit the original cue duration. " +
      "Return JSON: { cues: [{ index: number, text: string }] } with the same number of items as the input. Do not add commentary.";
    const userPrompt = JSON.stringify({ cues: batch.map((c) => ({ index: c.index, text: c.text })) });

    let content: string;
    switch (provider) {
      case TranslationProviderEnum.OPENAI:
        content = await this.openaiTranslate(systemPrompt, userPrompt);
        break;
      case TranslationProviderEnum.ANTHROPIC:
        content = await this.anthropicTranslate(systemPrompt, userPrompt);
        break;
      case TranslationProviderEnum.GEMINI:
        content = await this.geminiTranslate(systemPrompt, userPrompt);
        break;
      default:
        content = await this.openaiTranslate(systemPrompt, userPrompt);
    }

    try {
      const parsed = JSON.parse(this.extractJson(content)) as { cues: Array<{ index: number; text: string }> };
      const byIndex = new Map(parsed.cues.map((c) => [c.index, c.text]));
      return batch.map((cue) => ({
        ...cue,
        translatedText: byIndex.get(cue.index) ?? cue.text,
      }));
    } catch (err) {
      this.logger.error(`Translation parse failed: ${(err as Error).message}; raw=${content.slice(0, 200)}`);
      // Fall back to original text so the user still gets audio.
      return batch.map((cue) => ({ ...cue, translatedText: cue.text }));
    }
  }

  private async openaiTranslate(system: string, user: string): Promise<string> {
    const key = this.config.get<string>("OPENAI_API_KEY");
    if (!key) throw new ApiError(503, ErrorCodes.PROVIDER_ERROR, "OpenAI API key not configured");
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        temperature: 0.2,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ] as ChatMessage[],
      }),
    });
    if (!res.ok) throw new ApiError(502, ErrorCodes.PROVIDER_ERROR, `OpenAI error: ${res.status}`);
    const json = (await res.json()) as { choices: Array<{ message: ChatCompletionResponse }> };
    return json.choices?.[0]?.message?.content ?? "{}";
  }

  private async anthropicTranslate(system: string, user: string): Promise<string> {
    const key = this.config.get<string>("ANTHROPIC_API_KEY");
    if (!key) throw new ApiError(503, ErrorCodes.PROVIDER_ERROR, "Anthropic API key not configured");
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": key,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-3-5-sonnet-latest",
        max_tokens: 4096,
        system,
        messages: [{ role: "user", content: user }],
      }),
    });
    if (!res.ok) throw new ApiError(502, ErrorCodes.PROVIDER_ERROR, `Anthropic error: ${res.status}`);
    const json = (await res.json()) as { content: Array<{ type: string; text?: string }> };
    const text = json.content?.find((c) => c.type === "text")?.text ?? "{}";
    return text;
  }

  private async geminiTranslate(system: string, user: string): Promise<string> {
    const key = this.config.get<string>("GEMINI_API_KEY");
    if (!key) throw new ApiError(503, ErrorCodes.PROVIDER_ERROR, "Gemini API key not configured");
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${key}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: user }] }],
        generationConfig: { temperature: 0.2, responseMimeType: "application/json" },
      }),
    });
    if (!res.ok) throw new ApiError(502, ErrorCodes.PROVIDER_ERROR, `Gemini error: ${res.status}`);
    const json = (await res.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
    return json.candidates?.[0]?.content?.parts?.[0]?.text ?? "{}";
  }

  private extractJson(text: string): string {
    const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (fenced) return fenced[1].trim();
    const first = text.indexOf("{");
    const last = text.lastIndexOf("}");
    if (first >= 0 && last > first) return text.slice(first, last + 1);
    return text;
  }
}
