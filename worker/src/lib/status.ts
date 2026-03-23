// Normalize Mercado Pago status to internal status
export type InternalStatus = 'CREATED' | 'PENDING' | 'PAID' | 'CANCELED' | 'REFUNDED';

export function normalizeStatus(mpStatus: string, mpStatusDetail?: string): InternalStatus {
    const s = (mpStatus || '').toLowerCase();
    const d = (mpStatusDetail || '').toLowerCase();

    if (['approved', 'authorized'].includes(s)) return 'PAID';
    if (s === 'refunded' || d === 'refunded' || s === 'charged_back') return 'REFUNDED';
    if (['cancelled', 'canceled', 'rejected', 'invalid_payment_method', 'bank_error'].includes(s)) return 'CANCELED';
    if (['pending', 'in_process', 'in_mediation'].includes(s)) return 'PENDING';

    return 'PENDING'; // safe default for unknown statuses
}
