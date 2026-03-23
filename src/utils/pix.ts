// ── CRC-16/CCITT-FALSE ────────────────────────────────────────────────────────
function crc16(str: string): string {
  let crc = 0xFFFF;
  for (let i = 0; i < str.length; i++) {
    crc ^= str.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1;
    }
  }
  return (crc & 0xFFFF).toString(16).toUpperCase().padStart(4, '0');
}

function emvField(id: string, value: string): string {
  return id + value.length.toString().padStart(2, '0') + value;
}

function sanitize(s: string, max: number): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9 ]/g, '')
    .slice(0, max)
    .trim();
}

export interface PixCodeOptions {
  key: string;
  merchantName: string;
  merchantCity: string;
  amount: number;
  txId?: string;
}

export function generatePixCode({ key, merchantName, merchantCity, amount, txId }: PixCodeOptions): string {
  const safeName = sanitize(merchantName, 25);
  const safeCity = sanitize(merchantCity, 15);
  const safeId   = sanitize(txId || 'PAGAMENTO', 25).replace(/\s/g, '') || 'PAGAMENTO';

  const merchantInfo   = emvField('00', 'br.gov.bcb.pix') + emvField('01', key);
  const additionalData = emvField('05', safeId);

  const payload =
    emvField('00', '01') +
    emvField('26', merchantInfo) +
    emvField('52', '0000') +
    emvField('53', '986') +
    emvField('54', amount.toFixed(2)) +
    emvField('58', 'BR') +
    emvField('59', safeName) +
    emvField('60', safeCity) +
    emvField('62', additionalData) +
    '6304';

  return payload + crc16(payload);
}

export function pixQrCodeUrl(pixCode: string): string {
  return `https://api.qrserver.com/v1/create-qr-code/?size=300x300&format=png&ecc=M&data=${encodeURIComponent(pixCode)}`;
}
