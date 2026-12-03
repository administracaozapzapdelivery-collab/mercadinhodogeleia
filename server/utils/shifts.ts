import { pool } from '../db.ts';

/**
 * Fecha automaticamente turnos de caixa de dias anteriores (fuso America/Sao_Paulo)
 * que ficaram com status ABERTO após a virada do dia.
 */
export async function autoCloseExpiredShifts(): Promise<number> {
  const result = await pool.query(`
    UPDATE caixas
    SET
      data_fechamento = NOW(),
      valor_informado_fechamento = valor_inicial + valor_sistema_dinheiro,
      diferenca_quebra = 0.00,
      status = 'FECHADO',
      observacao_fechamento = COALESCE(
        NULLIF(observacao_fechamento, ''),
        'Fechamento automático por virada de dia'
      )
    WHERE status = 'ABERTO'
      AND (data_abertura AT TIME ZONE 'America/Sao_Paulo')::date < (NOW() AT TIME ZONE 'America/Sao_Paulo')::date
  `);
  return result.rowCount ?? 0;
}
