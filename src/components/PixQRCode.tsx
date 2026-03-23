/**
 * PixQRCode — EST-02
 * Renders the PIX EMV payload as a QR code in a <canvas>.
 * Uses the 'qrcode' npm package (zero-network dependency).
 * Falls back gracefully if the package is unavailable.
 */
import { useEffect, useRef, useState } from 'react';

interface Props {
  value: string;
  size?: number;
  className?: string;
}

export function PixQRCode({ value, size = 240, className = '' }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!value) return;
    setLoading(true);
    setError(false);

    // Dynamic import so tree-shaking works and bundle only loads when needed
    import('qrcode')
      .then((QRCode) => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        return QRCode.toCanvas(canvas, value, {
          width: size,
          margin: 2,
          color: { dark: '#1a1a2e', light: '#ffffff' },
          errorCorrectionLevel: 'M',
        });
      })
      .then(() => setLoading(false))
      .catch(() => {
        setError(true);
        setLoading(false);
      });
  }, [value, size]);

  if (error) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-red-50 border border-red-200 rounded-2xl p-6 text-center ${className}`}
        style={{ width: size, height: size }}
      >
        <p className="text-red-600 font-bold text-sm mb-2">QR não disponível</p>
        <p className="text-xs text-red-400">Use o código PIX Copia e Cola abaixo.</p>
      </div>
    );
  }

  return (
    <div className={`relative inline-block ${className}`} style={{ width: size, height: size }}>
      {loading && (
        <div
          className="absolute inset-0 flex items-center justify-center bg-gray-50 rounded-2xl"
        >
          <div className="animate-spin w-8 h-8 border-4 border-pink-500 border-t-transparent rounded-full" />
        </div>
      )}
      <canvas
        ref={canvasRef}
        className="rounded-2xl shadow-md"
        style={{ display: loading ? 'none' : 'block' }}
      />
    </div>
  );
}
