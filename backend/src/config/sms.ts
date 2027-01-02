import { secret, type Env } from './env.js';

export interface SmsConfig {
  apiKey: string;
  from: string;
  apiUrl: string;
}

const DEFAULT_SEVEN_API_URL = 'https://gateway.seven.io/api/sms';
const DEFAULT_SENDER = 'Myslava';

/** Reads seven.io SMS gateway settings, or null when SMS is not configured. */
export function readSmsConfig(env: Env): SmsConfig | null {
  const apiKey = secret(env, 'SMS_API_KEY');
  if (!apiKey) return null;
  const from = env.SMS_FROM?.trim() || DEFAULT_SENDER;
  const apiUrl = env.SMS_API_URL?.trim() || DEFAULT_SEVEN_API_URL;
  return { apiKey, from, apiUrl };
}
