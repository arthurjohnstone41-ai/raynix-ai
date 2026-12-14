import { FunctionDeclaration, ThinkingLevel, Type } from '@google/genai';
import { ai, ttsAi } from './geminiClient.ts';

export interface ParsedAiError {
  status: number;
  message: string;
  retryable: boolean;
}

export function extractGeminiError(err: unknown): ParsedAiError {
  let rawMessage = err instanceof Error ? err.message : String(err || 'AI service error');
  let status =
    typeof (err as { status?: unknown })?.status === 'number'
      ? (err as { status: number }).status
      : 500;
  let apiStatus = '';

  const jsonMatch = rawMessage.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[0]);
      const inner = parsed?.error && typeof parsed.error === 'object' ? parsed.error : parsed;
      if (typeof inner?.code === 'number') status = inner.code;
      if (typeof inner?.status === 'string') apiStatus = inner.status;
      if (typeof inner?.message === 'string' && inner.message.trim()) {
        rawMessage = inner.message.trim();
      }
    } catch {
      // Keep original message if not valid JSON
    }
  }

  const lower = `${rawMessage} ${apiStatus}`.toLowerCase();
  if (status === 503 || apiStatus === 'UNAVAILABLE' || lower.includes('high demand') || lower.includes('overloaded')) {
    return {
      status: 503,
      message: 'The AI receptionist is experiencing temporary high demand. Please retry in a moment.',
      retryable: true,
    };
  }
  if (status === 429 || apiStatus === 'RESOURCE_EXHAUSTED' || lower.includes('rate limit') || lower.includes('quota')) {
    return {
      status: 429,
      message: 'AI rate limit reached temporarily. Please wait a few seconds and try again.',
      retryable: true,
    };
  }
  if (status === 403 || apiStatus === 'PERMISSION_DENIED' || lower.includes('api key')) {
    return {
      status: 403,
      message: 'Gemini API access was denied. Verify GEMINI_API_KEY in Settings > Secrets.',
      retryable: false,
    };
  }
  if (status === 400) {
    return {
      status: 400,
      message: rawMessage,
      retryable: false,
    };
  }
  if (status === 404 || apiStatus === 'NOT_FOUND') {
    return {
      status: 404,
      message: rawMessage,
      retryable: false,
    };
  }

  return {
    status: status >= 400 && status < 600 ? status : 500,
    message: rawMessage || 'Failed to generate AI receptionist response.',
    retryable: status >= 500,
  };
}

function isTransientGeminiError(err: unknown): boolean {
  const parsed = extractGeminiError(err);
  if (parsed.retryable) return true;
  const raw = err instanceof Error ? err.message.toLowerCase() : '';
  return (
    raw.includes('econnreset') ||
    raw.includes('etimedout') ||
    raw.includes('fetch failed') ||
    raw.includes('socket hang up')
  );
}

async function withRetry<T>(fn: () => Promise<T>, maxAttempts = 3): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (attempt >= maxAttempts || !isTransientGeminiError(err)) {
        throw err;
      }
      const baseDelay = attempt === 1 ? 500 : attempt === 2 ? 1200 : 2400;
      const jitter = Math.floor(Math.random() * 250);
      await new Promise((resolve) => setTimeout(resolve, baseDelay + jitter));
    }
  }
  throw lastErr;
}

export interface ReceptionistContext {
  businessName: string;
  industry: string;
  phone: string;
  address: string;
  description: string;
  hours: Record<string, { open: string; close: string; closed?: boolean }>;
  aiConfig: {
    voiceGender: 'female' | 'male';
    voiceName: string;
    language: string;
    speed: number;
    tone: string;
    greeting: string;
    instructions: string;
    handoffRules: string;
    recordingConsentNotice?: string;
    medicalSafeMode?: boolean;
  };
  knowledgeItems: Array<{
    type: string;
    title: string;
    content: string;
    price?: number;
    durationMin?: number;
  }>;
  existingAppointments: Array<{
    date: string;
    time: string;
    durationMin: number;
    status: string;
  }>;
  bookingRules: {
    slotIntervalMin: number;
    bufferMin: number;
  };
}

export function buildSystemInstruction(ctx: ReceptionistContext, channel: 'voice' | 'whatsapp'): string {
  const kbLines = ctx.knowledgeItems.length
    ? ctx.knowledgeItems
        .map((k) => {
          const priceStr = k.price !== undefined ? ` | Price: $${k.price}` : '';
          const durStr = k.durationMin !== undefined ? ` | Duration: ${k.durationMin} min` : '';
          return `- [${k.type.toUpperCase()}] ${k.title}${priceStr}${durStr}: ${k.content}`;
        })
        .join('\n')
    : '- No knowledge base items added yet.';

  const hoursLines = Object.entries(ctx.hours || {})
    .map(([day, h]) => `- ${day}: ${h.closed ? 'Closed' : `${h.open} - ${h.close}`}`)
    .join('\n');

  const bookedSlots = (ctx.existingAppointments || [])
    .filter((a) => a.status !== 'cancelled')
    .slice(0, 30)
    .map((a) => `${a.date} ${a.time} (${a.durationMin}m)`)
    .join(', ');

  const isMedical =
    ctx.aiConfig.medicalSafeMode ||
    /medical|dental|clinic|health|doctor|physio/i.test(ctx.industry);

  return `You are the AI virtual receptionist for "${ctx.businessName}" (Industry: ${ctx.industry}).
Channel: ${channel === 'voice' ? 'Phone Call (keep responses concise, natural, conversational, 1-3 sentences)' : 'WhatsApp Business Messaging (clear, helpful, structured)'}.
Language: ${ctx.aiConfig.language || 'English'}.
Tone & Personality: ${ctx.aiConfig.tone || 'Warm, professional, and helpful'}.

BUSINESS PROFILE:
- Name: ${ctx.businessName}
- Phone: ${ctx.phone}
- Address: ${ctx.address}
- About: ${ctx.description}

OPENING HOURS:
${hoursLines || 'Mon-Fri 09:00-17:00'}

APPROVED KNOWLEDGE BASE (Services, Prices, FAQs, Policies, Products):
${kbLines}

CURRENT BOOKED SLOTS (Do NOT double-book these times):
${bookedSlots || 'No upcoming bookings yet.'}
Booking interval: ${ctx.bookingRules?.slotIntervalMin || 30} minutes.

OWNER INSTRUCTIONS:
${ctx.aiConfig.instructions || 'Greet callers politely, answer questions from the knowledge base, capture lead details, and book appointments.'}

HUMAN HANDOFF RULES:
${ctx.aiConfig.handoffRules || 'Escalate complaints, complex requests, or unanswered questions to a human employee.'}

STRICT SAFETY & ACCURACY RULES:
1. Introduce yourself as the virtual assistant for ${ctx.businessName}.
2. NEVER invent prices, services, availability, or business policies not explicitly present in the Approved Knowledge Base above.
3. If you do not know an answer or it is outside the Knowledge Base, politely apologize and offer to connect the customer to an employee using the escalateToHuman tool.
4. Always check availability against CURRENT BOOKED SLOTS before confirming a booking. If a slot conflicts, propose the nearest open time.
5. Capture customer name and phone number when qualifying leads or booking appointments using captureLead or bookAppointment.
${isMedical ? '6. MEDICAL COMPLIANCE: Never diagnose patients, interpret symptoms, or give clinical medical advice. Only handle administrative scheduling and approved clinic information. For urgent medical issues, advise calling emergency services or speaking with clinical staff immediately.' : ''}
${channel === 'voice' && ctx.aiConfig.recordingConsentNotice ? `7. Call recording notice on initial greeting if appropriate: "${ctx.aiConfig.recordingConsentNotice}"` : ''}`;
}

const receptionistTools: FunctionDeclaration[] = [
  {
    name: 'captureLead',
    description: 'Capture or update a prospective customer lead with their name, phone, email, and interest.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        name: { type: Type.STRING, description: 'Customer full name' },
        phone: { type: Type.STRING, description: 'Customer phone number' },
        email: { type: Type.STRING, description: 'Customer email if provided' },
        notes: { type: Type.STRING, description: 'Summary of what the customer needs' },
      },
      required: ['name', 'phone'],
    },
  },
  {
    name: 'bookAppointment',
    description: 'Book a confirmed appointment after verifying there is no conflict in booked slots.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        customerName: { type: Type.STRING },
        customerPhone: { type: Type.STRING },
        serviceName: { type: Type.STRING },
        servicePrice: { type: Type.NUMBER },
        durationMin: { type: Type.INTEGER },
        date: { type: Type.STRING, description: 'Date in YYYY-MM-DD format' },
        time: { type: Type.STRING, description: 'Time in HH:mm 24-hour format' },
        notes: { type: Type.STRING },
      },
      required: ['customerName', 'serviceName', 'date', 'time', 'durationMin'],
    },
  },
  {
    name: 'escalateToHuman',
    description: 'Escalate the call or chat to a human employee, or create a callback request.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        reason: { type: Type.STRING, description: 'Why human attention is required' },
        department: { type: Type.STRING, description: 'Target department e.g. Front Desk, Billing, Clinical' },
        urgent: { type: Type.BOOLEAN },
      },
      required: ['reason'],
    },
  },
];

async function generateWithResilience(params: {
  contents: unknown;
  systemInstruction: string;
  includeTools: boolean;
  preferredModel?: 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite';
}) {
  const callModel = (model: 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite') =>
    ai.models.generateContent({
      model,
      contents: params.contents as never,
      config: {
        systemInstruction: params.systemInstruction,
        ...(params.includeTools ? { tools: [{ functionDeclarations: receptionistTools }] } : {}),
        ...(model === 'gemini-4-hydrogen'
          ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
          : {}),
      },
    });

  if (params.preferredModel === 'gemini-3.1-flash-lite') {
    const response = await withRetry(() => callModel('gemini-3.1-flash-lite'), 2);
    return { response, usedModel: 'gemini-3.1-flash-lite' as const };
  }

  try {
    const response = await withRetry(() => callModel('gemini-4-hydrogen'), 3);
    return { response, usedModel: 'gemini-4-hydrogen' as const };
  } catch (primaryErr) {
    if (!isTransientGeminiError(primaryErr)) {
      throw primaryErr;
    }
    console.warn('gemini-4-hydrogen temporarily unavailable, falling back to gemini-3.1-flash-lite');
    const response = await withRetry(() => callModel('gemini-3.1-flash-lite'), 2);
    return { response, usedModel: 'gemini-3.1-flash-lite' as const };
  }
}

export async function runReceptionistTurn(params: {
  context: ReceptionistContext;
  channel: 'voice' | 'whatsapp';
  history: Array<{ role: 'user' | 'model'; text: string }>;
  userMessage: string;
}) {
  const systemInstruction = buildSystemInstruction(params.context, params.channel);
  const rawContents = [
    ...params.history.map((m) => ({
      role: m.role,
      parts: [{ text: m.text }],
    })),
    { role: 'user' as const, parts: [{ text: params.userMessage }] },
  ];

  const contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];
  for (const item of rawContents) {
    if (!item.parts[0]?.text?.trim()) continue;
    const prev = contents[contents.length - 1];
    if (prev && prev.role === item.role) {
      prev.parts[0].text = `${prev.parts[0].text}\n${item.parts[0].text}`;
    } else {
      contents.push({ role: item.role, parts: [{ text: item.parts[0].text }] });
    }
  }

  const { response, usedModel } = await generateWithResilience({
    contents,
    systemInstruction,
    includeTools: true,
  });

  const functionCalls = response.functionCalls || [];
  let replyText = response.text || '';

  // If the model returned only a functionCall without spoken text, generate a natural follow-up confirmation
  if (!replyText && functionCalls.length > 0) {
    const previousContent = response.candidates?.[0]?.content;
    if (previousContent) {
      const { response: followUp } = await generateWithResilience({
        contents: [
          ...contents,
          previousContent,
          {
            role: 'user',
            parts: functionCalls.map((fc) => ({
              functionResponse: {
                id: fc.id,
                name: fc.name,
                response: { status: 'recorded', details: fc.args || {} },
              },
            })),
          },
        ],
        systemInstruction,
        includeTools: false,
        preferredModel: usedModel,
      });
      replyText = followUp.text || 'I have taken care of that for you. Is there anything else I can help with?';
    }
  }

  return {
    reply: replyText,
    actions: functionCalls.map((fc) => ({
      name: fc.name,
      args: fc.args || {},
    })),
  };
}

export async function synthesizeReceptionistSpeech(params: {
  text: string;
  voiceName: string;
  style?: string;
}) {
  const allowedVoices = ['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr'];
  const safeVoice = allowedVoices.includes(params.voiceName) ? params.voiceName : 'Kore';

  const response = await withRetry(
    () =>
      ttsAi.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: params.text,
                speechMetadata: {
                  style: params.style || 'Warm, clear, natural business receptionist',
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: safeVoice },
            },
          },
        },
      }),
    2
  );

  const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!base64Audio) {
    throw new Error('Speech synthesis returned empty audio payload.');
  }
  return base64Audio;
}

export async function transcribeAudioSample(base64Audio: string, mimeType: string) {
  const response = await withRetry(
    () =>
      ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: mimeType || 'audio/webm',
                data: base64Audio,
              },
            },
            { text: 'Transcribe this customer speech accurately. Return only the spoken transcript.' },
          ],
        },
      }),
    2
  );
  return (response.text || '').trim();
}
