import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useErp } from '../context/ErpContext';
import { formatBRL } from '../data/mockData';
import { Modal, PageHeader, StatusBadge } from '../components/ui/SharedUI';
import type { CashShift } from '../types/erp';

export function CashFlowPage() {
  const navigate = useNavigate();
  const { shifts, refreshData } = useErp();
  const [closingShift, setClosingShift] = useState<CashShift | null>(null);
  const [countedCash, setCountedCash] = useState('');
  const [closeNotes, setCloseNotes] = useState('');
  const [closing, setClosing] = useState(false);
  const [closeError, setCloseError] = useState<string | null>(null);

  async function handleCloseShift(e: React.FormEvent) {
    e.preventDefault();
    if (!closingShift || closing) return;
    setClosing(true);
    setCloseError(null);
    try {
      const res = await fetch(`/api/shifts/${closingShift.id}/close`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          countedCash: Number(countedCash) || 0,
          notes: closeNotes.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error || 'Erro ao fechar caixa.');
      }
      await refreshData();
      setClosingShift(null);
      setCountedCash('');
      setCloseNotes('');
    } catch (err) {
      setCloseError((err as Error).message);
    } finally {
      setClosing(false);
    }
  }

  return (
    <div className="flex flex-col gap-space-lg">
      <PageHeader
        badge="Financeiro & Gestão"
        title="Fluxo de Caixa e Turnos"
        subtitle="Abertura, conferência de gaveta e fechamento por operador."
        actions={
          <button
            type="button"
            onClick={() => navigate('/fluxo-de-caixa/abertura-fechamento')}
            className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-tertiary-fixed hover:bg-tertiary-fixed-dim text-tertiary font-label-lg font-bold shadow-sm"
          >
            <span className="material-symbols-outlined text-[20px]">lock_open</span>
            <span>Abertura / Fechamento de Caixa</span>
          </button>
        }
      />

      <div className="bg-surface-container-lowest rounded-xl border border-slate-200/80 shadow-sm overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-surface-container-low text-on-surface-variant font-label-sm uppercase">
              <th className="px-space-lg py-3">Terminal</th>
              <th className="px-space-lg py-3">Operador</th>
              <th className="px-space-lg py-3">Abertura</th>
              <th className="px-space-lg py-3 text-right">Fundo Inicial</th>
              <th className="px-space-lg py-3 text-right">Vendas Turno</th>
              <th className="px-space-lg py-3 text-right">Saldo Esperado</th>
              <th className="px-space-lg py-3">Status</th>
              <th className="px-space-lg py-3 text-right">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-surface-container">
            {shifts.map((s) => (
              <tr key={s.id} className="hover:bg-surface-container-low/50">
                <td className="px-space-lg py-3 font-label-lg font-bold text-primary">{s.register}</td>
                <td className="px-space-lg py-3">{s.operator}</td>
                <td className="px-space-lg py-3 text-body-sm text-on-surface-variant">{s.openedAt}</td>
                <td className="px-space-lg py-3 text-right tabular-nums">{formatBRL(s.openingBalance)}</td>
                <td className="px-space-lg py-3 text-right tabular-nums">{formatBRL(s.totalSales)}</td>
                <td className="px-space-lg py-3 text-right font-label-lg font-bold tabular-nums">
                  {formatBRL(s.expectedBalance)}
                </td>
                <td className="px-space-lg py-3">
                  <StatusBadge label={s.status} tone={s.status === 'Aberto' ? 'success' : 'neutral'} />
                </td>
                <td className="px-space-lg py-3 text-right">
                  {s.status === 'Aberto' ? (
                    <button
                      type="button"
                      onClick={() => {
                        setClosingShift(s);
                        setCountedCash(String(s.expectedBalance ?? 0));
                        setCloseNotes('');
                        setCloseError(null);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-error-container/70 hover:bg-error-container text-on-error-container font-label-sm font-bold inline-flex items-center gap-1"
                    >
                      <span className="material-symbols-outlined text-[15px]">lock</span>
                      <span>Fechar</span>
                    </button>
                  ) : (
                    <span className="text-xs text-on-surface-variant">—</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal
        open={Boolean(closingShift)}
        title={closingShift ? `Fechar ${closingShift.register} — ${closingShift.operator}` : 'Fechar Caixa'}
        onClose={() => setClosingShift(null)}
      >
        {closingShift && (
          <form onSubmit={(e) => void handleCloseShift(e)} className="space-y-4">
            <div className="p-3.5 rounded-xl bg-surface-container-low border border-slate-200 flex justify-between items-center">
              <div>
                <p className="font-label-sm text-on-surface-variant">Abertura: {closingShift.openedAt}</p>
                <p className="font-label-md font-bold text-on-surface">
                  Saldo Esperado: {formatBRL(closingShift.expectedBalance)}
                </p>
              </div>
              <StatusBadge label="Aberto" tone="success" />
            </div>

            <div>
              <label className="block font-label-md mb-1">Valor Contado na Gaveta (R$)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={countedCash}
                onChange={(e) => setCountedCash(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 font-bold tabular-nums"
              />
            </div>

            <div>
              <label className="block font-label-md mb-1">Observação do Fechamento (opcional)</label>
              <input
                value={closeNotes}
                onChange={(e) => setCloseNotes(e.target.value)}
                placeholder="Ex: Conferência manual / fechamento tardio"
                className="w-full h-10 px-3 rounded-lg border border-slate-200"
              />
            </div>

            {closeError && (
              <div className="p-3 rounded-lg bg-error-container/40 border border-error/30 text-error font-label-md font-bold">
                {closeError}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setClosingShift(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 font-label-md font-bold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={closing}
                className="px-4 py-2 rounded-lg bg-primary-container text-white font-label-md font-bold disabled:opacity-50"
              >
                {closing ? 'Fechando...' : 'Confirmar Fechamento'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
