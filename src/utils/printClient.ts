import type { ReceiptData } from '../components/PrintableReceipt';
import type { CompanyData } from '../types/erp';

const LOCAL_AGENT_URLS = ['http://127.0.0.1:3131', 'http://localhost:3131'];
let preferredAgentUrl: string | null = null;

function getAgentUrls(): string[] {
  if (!preferredAgentUrl) return LOCAL_AGENT_URLS;
  return [preferredAgentUrl, ...LOCAL_AGENT_URLS.filter((u) => u !== preferredAgentUrl)];
}

export interface PrinterOption {
  name: string;
  driverName: string;
  portName: string;
  status: string;
  isDefault: boolean;
}

export interface PrintResult {
  ok: boolean;
  printerName?: string;
  widthMm?: string;
  fallbackBrowser?: boolean;
  error?: string;
}

async function postJsonWithTimeout(url: string, body: unknown, timeoutMs = 4000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const data = await res.json().catch(() => null);
    return { res, data };
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchAvailablePrinters(): Promise<{
  supported: boolean;
  printers: PrinterOption[];
  error?: string;
}> {
  try {
    const res = await fetch('/api/print/printers');
    if (res.ok) {
      const data = await res.json();
      if (data?.supported) {
        return { supported: true, printers: data.printers ?? [] };
      }
    }
  } catch {
    // Tenta o agente local
  }

  let lastErr = '';
  for (const baseUrl of getAgentUrls()) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      const res = await fetch(`${baseUrl}/printers`, { signal: controller.signal });
      clearTimeout(timer);
      if (res.ok) {
        preferredAgentUrl = baseUrl;
        const data = await res.json();
        return {
          supported: Boolean(data?.supported),
          printers: data?.printers ?? [],
          error: data?.error,
        };
      }
      lastErr = `HTTP ${res.status} em ${baseUrl}`;
    } catch (err) {
      lastErr = `${baseUrl}: ${(err as Error).message || 'bloqueado ou offline'}`;
    }
  }

  return { supported: false, printers: [], error: lastErr };
}

export async function printReceiptDirect(params: {
  receipt: ReceiptData;
  twoCopies: boolean;
  store?: Partial<CompanyData> | null;
  printerName?: string;
  width?: '80mm' | '58mm';
}): Promise<PrintResult> {
  try {
    const { res, data } = await postJsonWithTimeout('/api/print/receipt', {
      receipt: params.receipt,
      twoCopies: params.twoCopies,
      printerName: params.printerName,
      width: params.width,
    });
    if (res.ok && data?.ok) {
      return { ok: true, printerName: data.printerName, widthMm: data.widthMm };
    }
  } catch {
    // Tenta agente local
  }

  // Modo produção (Vercel): envia direto para o agente local no Windows
  let lastAgentErr = 'Agente de impressão local não está rodando.';
  for (const baseUrl of getAgentUrls()) {
    try {
      let printerName = params.printerName;
      let width = params.width;
      if (!printerName || !width) {
        const cfgRes = await fetch('/api/settings').catch(() => null);
        const cfgData = cfgRes?.ok ? await cfgRes.json().catch(() => null) : null;
        if (!printerName) printerName = cfgData?.config?.nome_impressora || 'VOX(U) 1';
        if (!width) width = cfgData?.config?.largura_bobina === '58mm' ? '58mm' : '80mm';
      }

      const { res, data } = await postJsonWithTimeout(
        `${baseUrl}/print/receipt`,
        {
          receipt: params.receipt,
          store: params.store ?? {},
          twoCopies: params.twoCopies,
          printerName,
          width,
        },
        20000
      );
      if (res.ok && data?.ok) {
        preferredAgentUrl = baseUrl;
        return { ok: true, printerName: data.printerName, widthMm: data.widthMm };
      }
      lastAgentErr = data?.error || `Erro HTTP ${res.status}`;
    } catch (err) {
      lastAgentErr = (err as Error).message || lastAgentErr;
    }
  }
  return {
    ok: false,
    fallbackBrowser: true,
    error: lastAgentErr,
  };
}

export async function printTestDirect(params: {
  printerName?: string;
  width?: '80mm' | '58mm';
  store?: Partial<CompanyData> | null;
}): Promise<PrintResult> {
  try {
    const { res, data } = await postJsonWithTimeout('/api/print/test', {
      printerName: params.printerName,
      width: params.width,
    });
    if (res.ok && data?.ok) {
      return { ok: true, printerName: data.printerName, widthMm: data.widthMm };
    }
  } catch {
    // Tenta agente local
  }

  for (const baseUrl of getAgentUrls()) {
    try {
      const { res, data } = await postJsonWithTimeout(
        `${baseUrl}/print/test`,
        {
          printerName: params.printerName || 'VOX(U) 1',
          width: params.width || '80mm',
          store: params.store ?? {},
        },
        20000
      );
      if (res.ok && data?.ok) {
        preferredAgentUrl = baseUrl;
        return { ok: true, printerName: data.printerName, widthMm: data.widthMm };
      }
      return { ok: false, fallbackBrowser: true, error: data?.error };
    } catch {
      // tenta próxima URL
    }
  }
  return { ok: false, fallbackBrowser: true };
}
