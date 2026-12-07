import { prisma } from './prisma.js';
import { decrypt, encrypt } from './crypto.js';

export type SarvamConfig = { apiKey: string };
export type TwilioConfig = { accountSid: string; authToken: string; fromNumber: string };
type ProviderMap = { sarvam: SarvamConfig; twilio: TwilioConfig };

export async function getProviderConfig<P extends keyof ProviderMap>(workspaceId: string, provider: P): Promise<ProviderMap[P] | null> {
  const row = await prisma.providerConnection.findUnique({ where: { workspaceId_provider: { workspaceId, provider } } });
  if (!row?.encryptedApiKey) return null;
  try { return JSON.parse(decrypt(row.encryptedApiKey)) as ProviderMap[P]; }
  catch { return null; }
}

export async function saveProviderConfig<P extends keyof ProviderMap>(workspaceId: string, provider: P, config: ProviderMap[P], connected: boolean) {
  const encryptedApiKey = encrypt(JSON.stringify(config));
  const data = { encryptedApiKey, connected, lastTestedAt: new Date() };
  await prisma.providerConnection.upsert({
    where: { workspaceId_provider: { workspaceId, provider } },
    create: { workspaceId, provider, ...data },
    update: data,
  });
}

export async function providerStatus(workspaceId: string, provider: keyof ProviderMap) {
  const row = await prisma.providerConnection.findUnique({ where: { workspaceId_provider: { workspaceId, provider } } });
  return { configured: !!row?.encryptedApiKey, connected: row?.connected ?? false, lastTestedAt: row?.lastTestedAt ?? null };
}
