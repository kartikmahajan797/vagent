import type { Customer, VoiceAgent, Workspace } from '@prisma/client';
import type { ChatMessage } from './sarvam.js';

export const END_TOKEN = '[END_CALL]';
export type TranscriptTurn = { role: 'agent' | 'customer'; text: string; at?: string };

const languageRules: Record<string, string> = {
  English: 'Speak in simple Indian English.',
  Hindi: 'Speak only in Hindi, written in Devanagari script.',
  Hinglish: 'Speak in natural Hinglish (Hindi + English mix) written in Roman script, the way people talk on the phone in India.',
};

export function speechLocale(language: string) {
  return language === 'English' ? 'en-IN' : 'hi-IN';
}

// Map UI voice names to Twilio <Say> voices (Google TTS voices supported by Twilio).
export function twilioVoice(voice: string, language: string) {
  const locale = speechLocale(language);
  const variant = voice.startsWith('Arjun') ? 'B' : voice.startsWith('Neha') ? 'D' : 'A';
  return `Google.${locale}-Standard-${variant}`;
}

export function buildSystemPrompt(agent: Pick<VoiceAgent, 'systemPrompt' | 'language' | 'name'>, workspace: Pick<Workspace, 'name'>, customer?: Pick<Customer, 'name' | 'outstandingAmount' | 'dueDate' | 'status'> | null) {
  const lines = [
    `You are "${agent.name}", a phone voice agent calling on behalf of ${workspace.name}.`,
    agent.systemPrompt || 'Be polite and helpful.',
    '',
    'Voice call rules:',
    `- ${languageRules[agent.language] ?? languageRules.English}`,
    '- Reply in 1-2 short sentences. This text is spoken aloud over the phone.',
    '- No markdown, emojis, bullet points, or lists. Write amounts like "12,500 rupees" and dates like "8 December".',
    '- Never invent facts about the customer that are not given below.',
    `- When the conversation is finished (goal achieved, customer wants to end, or wrong person), say a short goodbye and add ${END_TOKEN} at the very end.`,
  ];
  if (customer) {
    lines.push('', 'Customer details:', `- Name: ${customer.name}`);
    if (customer.outstandingAmount > 0) lines.push(`- Outstanding amount: ${customer.outstandingAmount.toLocaleString('en-IN')} rupees`);
    if (customer.dueDate) lines.push(`- Due date: ${customer.dueDate.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}`);
    lines.push(`- Payment status: ${customer.status.replace('_', ' ').toLowerCase()}`);
  }
  return lines.join('\n');
}

export function toChatMessages(system: string, welcome: string, turns: TranscriptTurn[]): ChatMessage[] {
  const msgs: ChatMessage[] = [{ role: 'system', content: system }];
  if (welcome && turns[0]?.role !== 'agent') msgs.push({ role: 'assistant', content: welcome });
  for (const t of turns) msgs.push({ role: t.role === 'agent' ? 'assistant' : 'user', content: t.text });
  return msgs;
}

export function splitEnd(reply: string) {
  const ended = reply.includes(END_TOKEN);
  return { text: reply.replaceAll(END_TOKEN, '').trim(), ended };
}

export function fillTemplate(text: string, ctx: { customer?: { name: string } | null; business: string }) {
  return text.replace(/\{\{\s*(customer|name)\s*\}\}/gi, ctx.customer?.name ?? '').replace(/\{\{\s*business\s*\}\}/gi, ctx.business);
}
