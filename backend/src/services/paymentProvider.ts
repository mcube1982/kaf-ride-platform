import crypto from 'crypto';
import { MoMoNetwork, PaymentMethod } from '@kaf/shared';
import { config } from '../config';

export interface InitiateMoMoInput {
  reference: string;
  amountGhs: number;
  email: string;
  momoPhone: string;
  momoNetwork: MoMoNetwork;
  method: PaymentMethod;
}

export interface InitiateMoMoResult {
  provider: 'SANDBOX_MOMO' | 'PAYSTACK';
  status: 'PENDING' | 'PAID' | 'FAILED';
  promptMessage: string;
  rawResponse: Record<string, unknown>;
}

function mapNetworkToPaystackProvider(network: MoMoNetwork): string {
  switch (network) {
    case 'MTN':
      return 'mtn';
    case 'TELECEL':
      return 'vod';
    case 'AIRTELTIGO':
      return 'tgo';
  }
}

export async function initiateMobileMoneyCharge(
  input: InitiateMoMoInput
): Promise<InitiateMoMoResult> {
  // Production Paystack Ghana Mobile Money Charge API
  if (config.paymentProvider === 'paystack' && config.paystackSecretKey.startsWith('sk_')) {
    const response = await fetch('https://api.paystack.co/charge', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.paystackSecretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email: input.email || 'passenger@kaf.gh',
        amount: Math.round(input.amountGhs * 100), // Pesewas (100 pesewas = 1 GHS)
        currency: 'GHS',
        reference: input.reference,
        mobile_money: {
          phone: input.momoPhone.replace('+233', '0'),
          provider: mapNetworkToPaystackProvider(input.momoNetwork),
        },
      }),
    });
    const json = (await response.json()) as Record<string, unknown>;
    return {
      provider: 'PAYSTACK',
      status: response.ok ? 'PENDING' : 'FAILED',
      promptMessage:
        (json.message as string) ||
        `Approve the GH₵ ${input.amountGhs.toFixed(2)} ${input.momoNetwork} MoMo prompt on ${input.momoPhone}.`,
      rawResponse: json,
    };
  }

  // Interactive Sandbox MoMo Simulator (Zero external keys needed for local testing)
  return {
    provider: 'SANDBOX_MOMO',
    status: 'PENDING',
    promptMessage: `[Sandbox ${input.momoNetwork} MoMo] Payment prompt for GH₵ ${input.amountGhs.toFixed(
      2
    )} sent to ${input.momoPhone}. Tap "Approve MoMo Prompt" to authorize with your PIN.`,
    rawResponse: {
      mode: 'sandbox',
      reference: input.reference,
      network: input.momoNetwork,
      phone: input.momoPhone,
      amountPesewas: Math.round(input.amountGhs * 100),
      currency: 'GHS',
    },
  };
}

export function verifyPaystackSignature(rawBody: string, signatureHeader?: string): boolean {
  if (!config.paystackSecretKey || !signatureHeader) return false;
  const hash = crypto
    .createHmac('sha512', config.paystackSecretKey)
    .update(rawBody)
    .digest('hex');
  return hash === signatureHeader;
}
