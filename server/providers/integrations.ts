import { ALL_COUNTRY_CODES, getCountryByCode, WORLD_COUNTRIES } from '../../src/lib/countries.ts';

export interface ProviderCapability {
  id: 'twilio' | 'telnyx' | 'retell' | 'vapi';
  name: string;
  supportsCountries: string[];
  supportsLocalNumbers: boolean;
  supportsVoiceAI: boolean;
  supportsCallTransfer: boolean;
  configured: boolean;
  missingVars: string[];
}

export interface IntegrationHealth {
  gemini: { configured: boolean; label: string };
  telephony: {
    activeProvider: string;
    providers: ProviderCapability[];
  };
  whatsapp: {
    configured: boolean;
    phoneNumberIdConfigured: boolean;
    missingVars: string[];
  };
  stripe: {
    configured: boolean;
    missingVars: string[];
  };
  googleCalendar: {
    mode: string;
    configured: boolean;
  };
}

export function getIntegrationHealth(): IntegrationHealth {
  const twilioSid = Boolean(process.env.TWILIO_ACCOUNT_SID);
  const twilioToken = Boolean(process.env.TWILIO_AUTH_TOKEN);
  const telnyxKey = Boolean(process.env.TELNYX_API_KEY);
  const retellKey = Boolean(process.env.RETELL_API_KEY);
  const vapiKey = Boolean(process.env.VAPI_API_KEY);
  const waToken = Boolean(process.env.WHATSAPP_ACCESS_TOKEN);
  const waPhoneId = Boolean(process.env.WHATSAPP_PHONE_NUMBER_ID);
  const stripeKey = Boolean(process.env.STRIPE_SECRET_KEY);
  const geminiOk = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY');

  return {
    gemini: {
      configured: geminiOk,
      label: geminiOk ? 'Connected (Server-Side)' : 'Missing GEMINI_API_KEY secret',
    },
    telephony: {
      activeProvider: process.env.TELEPHONY_PROVIDER || 'twilio',
      providers: [
        {
          id: 'twilio',
          name: 'Twilio Programmable Voice',
          supportsCountries: ALL_COUNTRY_CODES,
          supportsLocalNumbers: true,
          supportsVoiceAI: true,
          supportsCallTransfer: true,
          configured: twilioSid && twilioToken,
          missingVars: [
            ...(!twilioSid ? ['TWILIO_ACCOUNT_SID'] : []),
            ...(!twilioToken ? ['TWILIO_AUTH_TOKEN'] : []),
          ],
        },
        {
          id: 'telnyx',
          name: 'Telnyx Voice API',
          supportsCountries: ALL_COUNTRY_CODES,
          supportsLocalNumbers: true,
          supportsVoiceAI: true,
          supportsCallTransfer: true,
          configured: telnyxKey,
          missingVars: !telnyxKey ? ['TELNYX_API_KEY'] : [],
        },
        {
          id: 'retell',
          name: 'Retell AI',
          supportsCountries: ALL_COUNTRY_CODES,
          supportsLocalNumbers: true,
          supportsVoiceAI: true,
          supportsCallTransfer: true,
          configured: retellKey,
          missingVars: !retellKey ? ['RETELL_API_KEY'] : [],
        },
        {
          id: 'vapi',
          name: 'Vapi Voice Platform',
          supportsCountries: ALL_COUNTRY_CODES,
          supportsLocalNumbers: true,
          supportsVoiceAI: true,
          supportsCallTransfer: true,
          configured: vapiKey,
          missingVars: !vapiKey ? ['VAPI_API_KEY'] : [],
        },
      ],
    },
    whatsapp: {
      configured: waToken && waPhoneId,
      phoneNumberIdConfigured: waPhoneId,
      missingVars: [
        ...(!waToken ? ['WHATSAPP_ACCESS_TOKEN'] : []),
        ...(!waPhoneId ? ['WHATSAPP_PHONE_NUMBER_ID'] : []),
      ],
    },
    stripe: {
      configured: stripeKey,
      missingVars: !stripeKey ? ['STRIPE_SECRET_KEY'] : [],
    },
    googleCalendar: {
      mode: 'OAuth 2.0 / CalDAV',
      configured: Boolean(process.env.GOOGLE_CALENDAR_API_KEY),
    },
  };
}

export function verifyTelephonyEligibility(providerId: string, countryCode: string, phoneNumber: string) {
  const health = getIntegrationHealth();
  const provider = health.telephony.providers.find((p) => p.id === providerId);
  if (!provider) {
    return { eligible: false, reason: 'Unsupported telephony provider selected.' };
  }
  const normalizedCountry = countryCode.toUpperCase();
  const isKnownCountry = WORLD_COUNTRIES.some((c) => c.code === normalizedCountry);
  if (!isKnownCountry || !provider.supportsCountries.includes(normalizedCountry)) {
    return {
      eligible: false,
      reason: `Please select a valid ISO country code for ${provider.name}.`,
    };
  }
  const countryInfo = getCountryByCode(normalizedCountry);
  const cleanPhone = phoneNumber.replace(/[\s()-]/g, '');
  if (!/^\+[1-9]\d{6,14}$/.test(cleanPhone)) {
    return {
      eligible: false,
      reason: `Phone number must be in E.164 international format starting with ${countryInfo.dialCode} (e.g. ${countryInfo.dialCode}4155550192).`,
    };
  }
  if (!provider.configured) {
    return {
      eligible: false,
      requiresCredentials: true,
      missingVars: provider.missingVars,
      reason: `${provider.name} (${countryInfo.name} ${countryInfo.dialCode}) requires server environment credentials (${provider.missingVars.join(', ')}) before live PSTN calls can be activated.`,
    };
  }
  return { eligible: true, provider: provider.name, country: countryInfo.name };
}

export async function sendWhatsAppMessage(to: string, text: string) {
  const token = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!token || !phoneId) {
    return {
      sent: false,
      requiresCredentials: true,
      error: 'WhatsApp Business Cloud API credentials (WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID) are not configured on the server.',
    };
  }

  const response = await fetch(`https://graph.facebook.com/v21.0/${phoneId}/messages`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to: to.replace(/[^\d]/g, ''),
      type: 'text',
      text: { body: text },
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    return { sent: false, error: `WhatsApp API error (${response.status}): ${errText}` };
  }
  const data = await response.json();
  return { sent: true, data };
}

export async function initiateOutboundTestCall(to: string, webhookBaseUrl: string) {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_PHONE_NUMBER;
  if (!sid || !token || !from) {
    return {
      initiated: false,
      requiresCredentials: true,
      error: 'Twilio PSTN credentials (TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_PHONE_NUMBER) are not configured. Use the built-in Live AI Voice Test instead.',
    };
  }

  const params = new URLSearchParams({
    To: to,
    From: from,
    Url: `${webhookBaseUrl}/api/webhooks/twilio/voice`,
  });

  const auth = Buffer.from(`${sid}:${token}`).toString('base64');
  const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Calls.json`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: params.toString(),
  });

  if (!response.ok) {
    const errText = await response.text();
    return { initiated: false, error: `Twilio error (${response.status}): ${errText}` };
  }
  const data = await response.json();
  return { initiated: true, callSid: data.sid };
}
