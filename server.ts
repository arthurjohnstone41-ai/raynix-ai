import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer } from 'ws';
import { LiveServerMessage, Modality, ThinkingLevel } from '@google/genai';
import { hasGeminiKey, liveAi } from './server/ai/geminiClient.ts';
import {
  buildSystemInstruction,
  extractGeminiError,
  runReceptionistTurn,
  synthesizeReceptionistSpeech,
  transcribeAudioSample,
  type ReceptionistContext,
} from './server/ai/receptionistEngine.ts';
import {
  getIntegrationHealth,
  initiateOutboundTestCall,
  sendWhatsAppMessage,
  verifyTelephonyEligibility,
} from './server/providers/integrations.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '12mb' }));
app.use(express.urlencoded({ extended: true }));

// 1. Integration Health & Capability Discovery
app.get('/api/integrations/health', (_req, res) => {
  res.json(getIntegrationHealth());
});

app.post('/api/integrations/verify-telephony', (req, res) => {
  const { providerId, countryCode, phoneNumber } = req.body || {};
  if (!providerId || !countryCode || !phoneNumber) {
    res.status(400).json({ eligible: false, reason: 'Provider, country code, and phone number are required.' });
    return;
  }
  const result = verifyTelephonyEligibility(providerId, countryCode, phoneNumber);
  res.json(result);
});

// 2. AI Receptionist Text & Tool-Calling Turn (Voice & WhatsApp)
app.post('/api/ai/receptionist', async (req, res) => {
  try {
    if (!hasGeminiKey()) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets.',
      });
      return;
    }

    const { context, channel, history, userMessage } = req.body as {
      context: ReceptionistContext;
      channel: 'voice' | 'whatsapp';
      history: Array<{ role: 'user' | 'model'; text: string }>;
      userMessage: string;
    };

    if (!context || !userMessage) {
      res.status(400).json({ error: 'Missing business context or userMessage.' });
      return;
    }

    const result = await runReceptionistTurn({
      context,
      channel: channel || 'voice',
      history: history || [],
      userMessage,
    });
    res.json(result);
  } catch (err: unknown) {
    console.error('AI Receptionist error:', err);
    const parsed = extractGeminiError(err);
    res.status(parsed.status).json({ error: parsed.message, retryable: parsed.retryable });
  }
});

// 3. Gemini Text-to-Speech (WAV output for Receptionist Voice Preview & Testing)
app.post('/api/ai/tts', async (req, res) => {
  try {
    if (!hasGeminiKey()) {
      res.status(503).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
      return;
    }
    const { text, voiceName, style } = req.body || {};
    if (!text) {
      res.status(400).json({ error: 'Text is required for speech synthesis.' });
      return;
    }
    const audioBase64 = await synthesizeReceptionistSpeech({
      text,
      voiceName: voiceName || 'Kore',
      style,
    });
    res.json({ audioBase64, mimeType: 'audio/wav' });
  } catch (err: unknown) {
    console.error('TTS error:', err);
    const parsed = extractGeminiError(err);
    res.status(parsed.status).json({ error: parsed.message, retryable: parsed.retryable });
  }
});

// 4. Audio Transcription (Gemini 3.5 Transcribe)
app.post('/api/ai/transcribe', async (req, res) => {
  try {
    if (!hasGeminiKey()) {
      res.status(503).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
      return;
    }
    const { audioBase64, mimeType } = req.body || {};
    if (!audioBase64) {
      res.status(400).json({ error: 'Audio payload is required.' });
      return;
    }
    const transcript = await transcribeAudioSample(audioBase64, mimeType || 'audio/webm');
    res.json({ transcript });
  } catch (err: unknown) {
    console.error('Transcription error:', err);
    const parsed = extractGeminiError(err);
    res.status(parsed.status).json({ error: parsed.message, retryable: parsed.retryable });
  }
});

// 5. Real Telephony PSTN Outbound Test Call (Twilio)
app.post('/api/telephony/test-call', async (req, res) => {
  const { toPhone } = req.body || {};
  if (!toPhone) {
    res.status(400).json({ error: 'Destination phone number is required.' });
    return;
  }
  const baseUrl = process.env.APP_URL || `https://${req.headers.host}`;
  const result = await initiateOutboundTestCall(toPhone, baseUrl);
  if (!result.initiated) {
    res.status(result.requiresCredentials ? 422 : 502).json(result);
    return;
  }
  res.json(result);
});

// Twilio Inbound Voice Webhook (TwiML)
app.post('/api/webhooks/twilio/voice', (req, res) => {
  const businessName = (req.query.business as string) || 'Raynix AI Business';
  const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say voice="Polly.Joanna">Hello, thank you for calling ${businessName}. This call may be recorded for quality assurance. How can I assist you today?</Say>
  <Gather input="speech" action="/api/webhooks/twilio/gather" method="POST" speechTimeout="auto" />
</Response>`;
  res.type('text/xml').send(twiml);
});

app.post('/api/webhooks/twilio/gather', async (req, res) => {
  const speechResult = req.body?.SpeechResult || 'Hello';
  const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say voice="Polly.Joanna">Thank you. You said: ${speechResult.replace(/[<>&]/g, '')}. Our team has received your request and will confirm shortly.</Say>
</Response>`;
  res.type('text/xml').send(twiml);
});

// 6. Official WhatsApp Business Cloud API Webhook & Outbound Dispatch
app.get('/api/webhooks/whatsapp', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];
  const verifyToken = process.env.WHATSAPP_VERIFY_TOKEN || 'raynix_verify_token';
  if (mode === 'subscribe' && token === verifyToken) {
    res.status(200).send(challenge);
    return;
  }
  res.sendStatus(403);
});

app.post('/api/whatsapp/send', async (req, res) => {
  const { to, text } = req.body || {};
  if (!to || !text) {
    res.status(400).json({ error: 'Recipient phone number and message text are required.' });
    return;
  }
  const result = await sendWhatsAppMessage(to, text);
  if (!result.sent) {
    res.status(result.requiresCredentials ? 422 : 502).json(result);
    return;
  }
  res.json(result);
});

// 7. Stripe Subscription Billing Integration Endpoint
app.post('/api/billing/checkout', async (req, res) => {
  const stripeKey = process.env.STRIPE_SECRET_KEY;
  if (!stripeKey) {
    res.status(422).json({
      requiresCredentials: true,
      error: 'Stripe billing key (STRIPE_SECRET_KEY) is not configured on the server. Plan selection has been saved to your workspace profile.',
    });
    return;
  }
  const { planId, priceMonthly, businessId } = req.body || {};
  try {
    const params = new URLSearchParams({
      mode: 'subscription',
      'line_items[0][price_data][currency]': 'usd',
      'line_items[0][price_data][product_data][name]': `Raynix AI ${planId} Plan`,
      'line_items[0][price_data][unit_amount]': String(Math.round((priceMonthly || 39) * 100)),
      'line_items[0][price_data][recurring][interval]': 'month',
      'line_items[0][quantity]': '1',
      success_url: `${process.env.APP_URL || 'http://localhost:3000'}/?billing=success&plan=${planId}&businessId=${businessId}`,
      cancel_url: `${process.env.APP_URL || 'http://localhost:3000'}/?billing=cancelled`,
    });
    const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${stripeKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params.toString(),
    });
    const session = await stripeRes.json();
    if (!stripeRes.ok) {
      res.status(400).json({ error: session.error?.message || 'Stripe checkout failed' });
      return;
    }
    res.json({ checkoutUrl: session.url });
  } catch (err: unknown) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Billing error' });
  }
});

const server = http.createServer(app);

// 8. Real-Time Gemini Live API Voice Receptionist WebSocket (/ws/live-receptionist)
const wss = new WebSocketServer({ noServer: true });

server.on('upgrade', (request, socket, head) => {
  const url = request.url || '';
  if (url.startsWith('/ws/live-receptionist')) {
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  }
});

wss.on('connection', (clientWs) => {
  let liveSession: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;

  clientWs.on('message', async (raw) => {
    try {
      const msg = JSON.parse(raw.toString());

      if (msg.type === 'init') {
        if (!hasGeminiKey()) {
          clientWs.send(JSON.stringify({ type: 'error', message: 'GEMINI_API_KEY is not configured.' }));
          return;
        }
        const context = msg.context as ReceptionistContext;
        const allowedVoices = ['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr'];
        const voiceName = allowedVoices.includes(context?.aiConfig?.voiceName)
          ? context.aiConfig.voiceName
          : 'Kore';
        const sysPrompt = buildSystemInstruction(context, 'voice');

        liveSession = await liveAi.live.connect({
          model: 'gemini-4-live',
          config: {
            responseModalities: [Modality.AUDIO],
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
            speechConfig: {
              voiceConfig: { prebuiltVoiceConfig: { voiceName } },
            },
            systemInstruction: sysPrompt,
          },
          callbacks: {
            onmessage: (message: LiveServerMessage) => {
              const content = message.serverContent;
              if (content?.inputTranscription?.text) {
                clientWs.send(JSON.stringify({ type: 'input_transcript', text: content.inputTranscription.text }));
              }
              if (content?.outputTranscription?.text) {
                clientWs.send(JSON.stringify({ type: 'output_transcript', text: content.outputTranscription.text }));
              }
              for (const part of content?.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  clientWs.send(JSON.stringify({ type: 'audio', data: part.inlineData.data }));
                }
              }
              if (content?.interrupted) {
                clientWs.send(JSON.stringify({ type: 'interrupted' }));
              }
            },
            onerror: (e: unknown) => {
              console.error('Gemini Live error:', e);
              const parsed = extractGeminiError(e);
              clientWs.send(JSON.stringify({ type: 'error', message: parsed.message }));
            },
          },
        });

        clientWs.send(JSON.stringify({ type: 'ready' }));
        // Trigger initial greeting
        liveSession.sendRealtimeInput({
          text: `The caller just connected. Please deliver your greeting: "${context?.aiConfig?.greeting || `Hello! Thanks for calling ${context?.businessName}. How can I help you today?`}"`,
        });
      } else if (msg.type === 'audio' && liveSession) {
        liveSession.sendRealtimeInput({
          audio: { data: msg.data, mimeType: 'audio/pcm;rate=16000' },
        });
      } else if (msg.type === 'text' && liveSession) {
        liveSession.sendRealtimeInput({ text: msg.text });
      }
    } catch (err) {
      console.error('WebSocket message error:', err);
      const parsed = extractGeminiError(err);
      clientWs.send(JSON.stringify({ type: 'error', message: parsed.message }));
    }
  });

  clientWs.on('close', () => {
    try {
      liveSession?.close();
    } catch {
      // ignore close errors
    }
  });
});

async function startServer() {
  const PORT = 3000;
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: { server },
        hmr: hmrDisabled ? false : { server },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Raynix AI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
