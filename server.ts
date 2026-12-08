import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '30mb' }));

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function clampString(val: unknown, maxLen: number, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  return trimmed.length > maxLen ? trimmed.slice(0, maxLen) : trimmed;
}

function sanitizeId(val: unknown, fallback: string): string {
  const raw = typeof val === 'string' ? val.replace(/[^a-zA-Z0-9_-]/g, '_') : '';
  return raw.length > 0 ? raw.slice(0, 64) : fallback;
}

async function withRetry<T>(fn: () => Promise<T>, retries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('400') || msg.includes('403') || msg.includes('API_KEY_INVALID')) {
        throw err;
      }
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
      }
    }
  }
  throw lastError;
}

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

app.post('/api/pdf/convert', async (req: Request, res: Response) => {
  try {
    const { fileName, pdfBase64, difficultyLevel } = req.body as {
      fileName?: unknown;
      pdfBase64?: unknown;
      difficultyLevel?: unknown;
    };

    if (typeof fileName !== 'string' || fileName.trim().length === 0) {
      res.status(400).json({ error: 'A valid PDF file name is required.' });
      return;
    }

    if (typeof pdfBase64 !== 'string' || pdfBase64.trim().length < 20) {
      res.status(400).json({ error: 'PDF content is missing or invalid.' });
      return;
    }

    const cleanBase64 = pdfBase64.replace(/^data:application\/pdf;base64,/, '').trim();
    const levelLabel =
      difficultyLevel === 'everyday'
        ? 'ultra-simple everyday language (avoid technical jargon)'
        : difficultyLevel === 'detailed'
          ? 'thorough study-guide depth with clear plain-language definitions'
          : 'clear student-friendly plain language';

    const ai = getAiClient();

    const prompt = [
      `Read the attached PDF document ("${clampString(fileName, 160)}") thoroughly.`,
      `Convert its content into structured, authentic handwritten-style study notes written in ${levelLabel}.`,
      `Rules:`,
      `1. Write concise, natural handwritten-style bullet points (like real pen-and-paper lecture notes, not robotic paragraphs).`,
      `2. For each section, write a short 2-5 word Cornell margin cue or study question.`,
      `3. Include a clear technical summary AND a warm, jargon-free plain-English summary anyone can understand.`,
      `4. Extract 3 to 8 complex concepts or key terms from the document and explain each in plain language with a relatable everyday analogy.`,
      `5. Include optional short formula/key-rule highlights or simple text flow arrows (e.g. "Step A -> Step B -> Result") when helpful.`,
      `6. Stay strictly grounded in the uploaded PDF content.`,
    ].join('\n');

    const response = await withRetry(() =>
      ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: 'application/pdf',
                data: cleanBase64,
              },
            },
            { text: prompt },
          ],
        },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING, description: 'Clear notebook title based on the PDF.' },
              estimatedPageCount: {
                type: Type.INTEGER,
                description: 'Estimated number of pages in the source PDF (minimum 1).',
              },
              summary: {
                type: Type.STRING,
                description: 'Crisp 2-4 sentence structured summary of the document.',
              },
              plainEnglishSummary: {
                type: Type.STRING,
                description: 'Jargon-free plain-language summary explaining the big picture.',
              },
              keyTakeaways: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '3 to 8 concise handwritten bullet takeaways.',
              },
              sections: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    heading: { type: Type.STRING },
                    cue: {
                      type: Type.STRING,
                      description: 'Short 2-5 word margin cue or question for Cornell layout.',
                    },
                    bullets: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    highlight: {
                      type: Type.STRING,
                      description: 'Optional key formula, rule, or takeaway callout.',
                    },
                    diagramNote: {
                      type: Type.STRING,
                      description: 'Optional simple text flow or diagram sketch line.',
                    },
                  },
                  required: ['id', 'heading', 'cue', 'bullets'],
                },
              },
              concepts: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    term: { type: Type.STRING },
                    technicalDefinition: { type: Type.STRING },
                    plainExplanation: { type: Type.STRING },
                    everydayAnalogy: { type: Type.STRING },
                  },
                  required: ['id', 'term', 'technicalDefinition', 'plainExplanation', 'everydayAnalogy'],
                },
              },
            },
            required: [
              'title',
              'estimatedPageCount',
              'summary',
              'plainEnglishSummary',
              'keyTakeaways',
              'sections',
              'concepts',
            ],
          },
        },
      })
    );

    const rawText = (response.text ?? '{}').trim();
    const parsed = JSON.parse(rawText) as Record<string, unknown>;

    const rawSections = Array.isArray(parsed.sections) ? parsed.sections.slice(0, 35) : [];
    const sections = rawSections.map((sec, idx) => {
      const s = (sec ?? {}) as Record<string, unknown>;
      const rawBullets = Array.isArray(s.bullets) ? s.bullets.slice(0, 10) : [];
      return {
        id: sanitizeId(s.id, `sec_${idx + 1}`),
        heading: clampString(s.heading, 120, `Section ${idx + 1}`),
        cue: clampString(s.cue, 80, 'Key Idea'),
        bullets: rawBullets
          .map((b) => clampString(b, 350))
          .filter((b) => b.length > 0),
        highlight: clampString(s.highlight, 280) || undefined,
        diagramNote: clampString(s.diagramNote, 240) || undefined,
      };
    });

    const rawConcepts = Array.isArray(parsed.concepts) ? parsed.concepts.slice(0, 20) : [];
    const concepts = rawConcepts.map((con, idx) => {
      const c = (con ?? {}) as Record<string, unknown>;
      return {
        id: sanitizeId(c.id, `concept_${idx + 1}`),
        term: clampString(c.term, 100, `Concept ${idx + 1}`),
        technicalDefinition: clampString(c.technicalDefinition, 500, ''),
        plainExplanation: clampString(c.plainExplanation, 700, ''),
        everydayAnalogy: clampString(c.everydayAnalogy, 500, ''),
      };
    });

    const rawTakeaways = Array.isArray(parsed.keyTakeaways) ? parsed.keyTakeaways.slice(0, 12) : [];
    const keyTakeaways = rawTakeaways
      .map((t) => clampString(t, 360))
      .filter((t) => t.length > 0);

    const pageCountNum =
      typeof parsed.estimatedPageCount === 'number' && Number.isFinite(parsed.estimatedPageCount)
        ? Math.max(1, Math.min(500, Math.round(parsed.estimatedPageCount)))
        : 1;

    res.json({
      title: clampString(parsed.title, 150, fileName.replace(/\.pdf$/i, '')),
      pageCount: pageCountNum,
      summary: clampString(parsed.summary, 5500, 'Summary extracted from document.'),
      plainEnglishSummary: clampString(
        parsed.plainEnglishSummary,
        5500,
        'Plain-language overview generated from your PDF.'
      ),
      keyTakeaways,
      sections,
      concepts,
    });
  } catch (err) {
    console.error('PDF conversion error:', err);
    const message = err instanceof Error ? err.message : 'Failed to convert PDF into handwritten notes.';
    const status = message.includes('RESOURCE_EXHAUSTED') || message.includes('429') ? 429 : 500;
    res.status(status).json({ error: message });
  }
});

app.post('/api/ai/explain', async (req: Request, res: Response) => {
  try {
    const { notebookTitle, summary, contextSnippet, questionOrConcept, mode } = req.body as {
      notebookTitle?: unknown;
      summary?: unknown;
      contextSnippet?: unknown;
      questionOrConcept?: unknown;
      mode?: unknown;
    };

    if (typeof questionOrConcept !== 'string' || questionOrConcept.trim().length === 0) {
      res.status(400).json({ error: 'Please enter a concept or question to explain.' });
      return;
    }

    const ai = getAiClient();
    const modeInstruction =
      mode === 'analogy'
        ? 'Focus heavily on a memorable, concrete everyday analogy.'
        : mode === 'breakdown'
          ? 'Break it down into 3 to 4 super small, logical building blocks.'
          : 'Explain it in warm, crystal-clear plain English as if helping a friend study.';

    const prompt = [
      `Notebook: "${clampString(notebookTitle, 160, 'Study Notebook')}"`,
      `Document Summary: ${clampString(summary, 1500)}`,
      contextSnippet ? `Relevant Note Context: ${clampString(contextSnippet, 1500)}` : '',
      `User wants to understand: "${clampString(questionOrConcept, 500)}"`,
      `Instruction: ${modeInstruction} Avoid unnecessary jargon. Keep the marginNote concise so it looks great handwritten in a notebook margin.`,
    ]
      .filter(Boolean)
      .join('\n\n');

    const response = await withRetry(() =>
      ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              heading: { type: Type.STRING },
              plainExplanation: { type: Type.STRING },
              analogy: { type: Type.STRING },
              stepByStep: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              marginNote: {
                type: Type.STRING,
                description: '1-2 sentence handwritten sticky/margin note summary.',
              },
            },
            required: ['heading', 'plainExplanation', 'analogy', 'stepByStep', 'marginNote'],
          },
        },
      })
    );

    const parsed = JSON.parse((response.text ?? '{}').trim()) as Record<string, unknown>;
    const steps = Array.isArray(parsed.stepByStep)
      ? parsed.stepByStep
          .slice(0, 5)
          .map((s) => clampString(s, 280))
          .filter(Boolean)
      : [];

    res.json({
      heading: clampString(parsed.heading, 120, clampString(questionOrConcept, 80)),
      plainExplanation: clampString(parsed.plainExplanation, 1600),
      analogy: clampString(parsed.analogy, 700),
      stepByStep: steps,
      marginNote: clampString(parsed.marginNote, 320),
    });
  } catch (err) {
    console.error('AI explain error:', err);
    const message = err instanceof Error ? err.message : 'Failed to generate plain-language explanation.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/ai/summarize', async (req: Request, res: Response) => {
  try {
    const { notebookTitle, sectionsText, tone } = req.body as {
      notebookTitle?: unknown;
      sectionsText?: unknown;
      tone?: unknown;
    };

    if (typeof sectionsText !== 'string' || sectionsText.trim().length === 0) {
      res.status(400).json({ error: 'Notebook content is required to generate a summary.' });
      return;
    }

    const ai = getAiClient();
    const toneGuide =
      tone === 'eli12'
        ? 'Explain the entire notebook as if talking to a curious 12-year-old using zero academic jargon.'
        : tone === 'executive'
          ? 'Give a sharp, crystal-clear executive takeaway highlighting cause, effect, and key conclusions.'
          : 'Write 4 ultra-memorable Q&A style summary points to reinforce active recall.';

    const response = await withRetry(() =>
      ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Notebook: "${clampString(notebookTitle, 160)}"\n\nNotes:\n${clampString(sectionsText, 6000)}\n\nTask: ${toneGuide}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              plainEnglishSummary: { type: Type.STRING },
              keyTakeaways: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ['plainEnglishSummary', 'keyTakeaways'],
          },
        },
      })
    );

    const parsed = JSON.parse((response.text ?? '{}').trim()) as Record<string, unknown>;
    const takeaways = Array.isArray(parsed.keyTakeaways)
      ? parsed.keyTakeaways
          .slice(0, 10)
          .map((t) => clampString(t, 360))
          .filter(Boolean)
      : [];

    res.json({
      plainEnglishSummary: clampString(parsed.plainEnglishSummary, 5000),
      keyTakeaways: takeaways,
    });
  } catch (err) {
    console.error('AI summarize error:', err);
    const message = err instanceof Error ? err.message : 'Failed to refresh AI summary.';
    res.status(500).json({ error: message });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FolioInk server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
