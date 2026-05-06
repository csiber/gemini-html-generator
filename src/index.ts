// Single-shot HTML-generator Google Gemini-vel.
// BYOK (bring-your-own-key), dependency-free, Edge-compatible.

const DEFAULT_MODEL = 'gemini-2.5-flash';

export type StylePreset = 'premium' | 'playful' | 'creative' | 'auto';

export interface GenerateOptions {
  /** A felhasználói prompt — mit csináljon az oldal */
  prompt: string;
  /** Brand-szín hex-ben (pl. '#ff4d4d') — primary gomboknál + accent-eknél */
  brandColor?: string;
  /** Output language — 'hu' (default) | 'en' */
  language?: 'hu' | 'en';
  /** Style preset — 'auto' detect-eli a prompt alapján */
  stylePreset?: StylePreset;
  /** Gemini modell-név (default: gemini-2.5-flash) */
  model?: string;
  /** Max output token (default: 8192) */
  maxOutputTokens?: number;
  /** Hőmérséklet (default: 0.8) */
  temperature?: number;
  /** Egyedi PromNET-footer KIKAPCSOLÁSA (default: true → ÉL a footer) */
  includePromnetFooter?: boolean;
}

export interface GenerateResult {
  html: string;
  tokens?: number;
  finishReason?: string;
}

export interface GenerateError {
  error: string;
  code?: string;
}

const STYLE_HINTS: Record<Exclude<StylePreset, 'auto'>, string> = {
  premium: [
    'STYLE PRESET: PREMIUM (Trust & Authority)',
    '- Professional navy + light backgrounds. Serif headings (EB Garamond / Lora style), clean sans body.',
    '- Minimal shadows, thin lines, gold/blue accent. Generous whitespace.',
    '- Best for: legal, financial, medical, B2B services, premium products.',
  ].join('\n'),
  playful: [
    'STYLE PRESET: PLAYFUL (Vibrant & Block-based)',
    '- Bold, energetic palette (rose, magenta, electric blue). Rounded corners, generous shadows.',
    '- Display-weight fonts (Rubik 700, Playfair). Gradient-mesh hero, floating decoration shapes.',
    '- Best for: retail, food, beauty, consumer brands, youth-focused.',
  ].join('\n'),
  creative: [
    'STYLE PRESET: CREATIVE (Flat / Editorial)',
    '- Indigo/purple primary, monochrome treatment. NO shadows, NO gradients — pure flat design.',
    '- Display fonts (Archivo, Space Grotesk, Newsreader). Grid-pattern hero, eyebrow-frame boxes.',
    '- Best for: portfolios, agencies, blogs, designer/dev showcases.',
  ].join('\n'),
};

function buildSystemPrompt(opts: GenerateOptions): string {
  const lang = opts.language ?? 'hu';
  const brandLine = opts.brandColor
    ? `Brand color: ${opts.brandColor} — use for primary buttons + accent elements.`
    : 'Brand color: pick a modern, clean palette matching the industry.';
  const langLine = lang === 'hu'
    ? 'Magyar copyt írj, természetes, közvetlen tegező hangnemmel.'
    : 'Write the copy in natural, concise English.';

  const stylePreset = (opts.stylePreset ?? 'auto') as StylePreset;
  const styleSection = stylePreset === 'auto'
    ? "STYLE: detect from prompt — pick PREMIUM (B2B/legal/finance), PLAYFUL (retail/gastro/beauty), or CREATIVE (portfolio/agency/blog) based on the user's industry."
    : STYLE_HINTS[stylePreset];

  const includeFooter = opts.includePromnetFooter !== false;
  const footerLine = includeFooter
    ? 'FOOTER ATTRIBUTION: include a small pill-link to https://github.com/csiber/gemini-html-generator in the footer ("Generated with gemini-html-generator").'
    : '';

  return [
    'You are an expert web designer. Generate a single, complete, ready-to-deploy HTML landing page.',
    '',
    'STRICT OUTPUT RULES:',
    '- Output ONLY raw HTML. No markdown, no code-fence (```), no commentary.',
    '- The first character MUST be `<` (start with `<!DOCTYPE html>`), the last tag MUST be `</html>`.',
    '- Single self-contained file: inline `<style>` block in `<head>`. NO external CSS frameworks.',
    '- Inline `<script>` is allowed for: mobile-menu toggle, smooth-scroll, scroll-reveal, simple form-validation.',
    '',
    'STRUCTURE — minimum 6 sections in this order:',
    '1. Sticky top-nav (brand + 3-4 menu links + primary CTA, hamburger on mobile).',
    '2. Hero (large headline + 1-2 sentence sub-headline + 2 CTAs: primary + ghost-secondary).',
    '3. Stats strip OR feature highlights (3-4 numbers/key points).',
    '4. Services / features grid — 3-6 cards with icon/emoji + title + 2-3 sentence description.',
    '5. Social proof / testimonials (2-3 quotes with name + role + 5-star rating).',
    '6. FAQ section using native `<details>` accordions (3-4 questions).',
    '7. Contact section with form (name, email, message + honeypot).',
    '8. Footer with copyright.',
    '',
    'DESIGN:',
    '- Modern aesthetic. Generous whitespace, clear hierarchy, smooth transitions.',
    '- Container max-width 1100-1200px, centered.',
    '- Mobile-first responsive: usable down to 360px.',
    '- Semantic HTML, accessibility (alt-text, contrast, :focus-visible).',
    '- Respect `prefers-reduced-motion: reduce`.',
    '- Placeholder images: use `https://placehold.co/1200x600/{hex}/ffffff?text=...`',
    '',
    styleSection,
    '',
    brandLine,
    langLine,
    footerLine,
    '',
    'Remember: NO markdown, NO code-fence, NO prose. Start with `<!DOCTYPE html>`, end with `</html>`.',
  ].filter(Boolean).join('\n');
}

/**
 * Egy single-shot Gemini-hívás → komplett HTML oldal.
 *
 * @param apiKey  Google AI Studio API-key (BYOK)
 * @param opts    Generálási opciók (prompt + brandColor + language + stylePreset + ...)
 */
export async function generateSite(
  apiKey: string, opts: GenerateOptions,
): Promise<GenerateResult> {
  if (!apiKey) throw new Error('apiKey is required (Google AI Studio key)');

  const prompt = opts.prompt.trim();
  if (prompt.length < 10) throw new Error('prompt too short (min 10 chars)');
  if (prompt.length > 4000) throw new Error('prompt too long (max 4000 chars)');

  const model = opts.model ?? DEFAULT_MODEL;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const body = {
    system_instruction: { parts: [{ text: buildSystemPrompt(opts) }] },
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: opts.temperature ?? 0.8,
      maxOutputTokens: opts.maxOutputTokens ?? 8192,
      responseMimeType: 'text/plain',
    },
  };

  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  const data = await resp.json() as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
      finishReason?: string;
    }>;
    usageMetadata?: { totalTokenCount?: number };
    error?: { message?: string };
  };

  if (!resp.ok) {
    throw new Error(data.error?.message ?? `Gemini HTTP ${resp.status}`);
  }

  const raw = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
  const html = sanitizeHtml(raw);

  if (!/^<!doctype html/i.test(html.trimStart()) || !/<\/html>/i.test(html)) {
    throw new Error('Invalid HTML response from AI');
  }

  return {
    html,
    tokens: data.usageMetadata?.totalTokenCount,
    finishReason: data.candidates?.[0]?.finishReason,
  };
}

/**
 * Néha a modell akkor is markdown-fence-be csomagolja a kimenetet, ha tiltottuk.
 * Ezt eltávolítjuk + levágjuk a `<!doctype html>` előtti és a `</html>` utáni szöveget.
 */
export function sanitizeHtml(raw: string): string {
  let s = raw.trim();
  if (s.startsWith('```')) {
    s = s.replace(/^```(?:html)?\s*\n?/i, '').replace(/\n?```\s*$/i, '');
  }
  s = s.trim();
  const docIdx = s.search(/<!doctype html/i);
  if (docIdx > 0) s = s.slice(docIdx);
  const endIdx = s.search(/<\/html>/i);
  if (endIdx >= 0) s = s.slice(0, endIdx + '</html>'.length);
  return s;
}
