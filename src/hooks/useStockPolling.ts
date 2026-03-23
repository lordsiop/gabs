import { useEffect, useRef, useState, useCallback } from 'react';
import { api } from '../services/api';

const POLL_INTERVAL = 15_000; // 15 segundos — ajuste conforme volume

export type StockMap = Record<string, number>; // { productId: qtdDisponível }

export function useStockPolling() {
  const [stock, setStock] = useState<StockMap>({});
  const [loading, setLoading] = useState(true);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetch = useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    try {
      // api.getStockAvailability() deve chamar GET /api/stock/availability
      const data: { product_id: string; available_qty: number }[] =
        await api.getStockAvailability();
      const map: StockMap = {};
      for (const item of data) {
        map[item.product_id] = item.available_qty;
      }
      setStock(map);
    } catch (err) {
      // Falha silenciosa — mantém último estado e não bloqueia o usuário
      console.warn('[StockPolling] falha ao buscar disponibilidade:', err);
    } finally {
      if (showSpinner) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetch(true);

    timerRef.current = setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetch(false);
      }
    }, POLL_INTERVAL);

    // Recarrega quando a aba volta ao foco
    const onVisible = () => {
      if (document.visibilityState === 'visible') fetch(false);
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [fetch]);

  /**
   * Retorna true se o produto está disponível para a quantidade desejada.
   * Se o produto NÃO estiver no mapa (ex: estoque não controlado), retorna true
   * para não bloquear indevidamente.
   */
  const isAvailable = useCallback(
    (productId: string, qty = 1): boolean => {
      if (!(productId in stock)) return true; // sem controle de estoque = sempre disponível
      return stock[productId] >= qty;
    },
    [stock],
  );

  /**
   * Verifica disponibilidade imediatamente no backend (chamada pontual,
   * usada ao adicionar ao carrinho para garantir dado fresco).
   * Retorna true se disponível.
   */
  const checkNow = useCallback(
    async (productId: string, qty = 1): Promise<boolean> => {
      try {
        // api.checkStockItem() deve chamar POST /api/stock/check { product_id, qty }
        const result = await api.checkStockItem(productId, qty);
        // Atualiza o mapa local com o valor retornado
        setStock(prev => ({ ...prev, [productId]: result.available_qty }));
        return result.available_qty >= qty;
      } catch {
        // Em caso de erro de rede, permite o fluxo e deixa o backend rejeitar
        return true;
      }
    },
    [],
  );

  return { stock, loading, isAvailable, checkNow };
}
