import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { api } from './api/client';
import type { PendingGap } from './api/types';

interface AppContextValue {
  pendingGap: PendingGap;
  refreshPending: () => void;
  logout: () => void;
}

const AppContext = createContext<AppContextValue>({
  pendingGap: { count: 0, totalAmount: '0.00' },
  refreshPending: () => undefined,
  logout: () => undefined,
});

export function AppProvider({ children, onLogout }: { children: ReactNode; onLogout: () => void }) {
  const [pendingGap, setPendingGap] = useState<PendingGap>({ count: 0, totalAmount: '0.00' });

  const refreshPending = useCallback(() => {
    api
      .pendingGaps()
      .then(setPendingGap)
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    refreshPending();
  }, [refreshPending]);

  return (
    <AppContext.Provider value={{ pendingGap, refreshPending, logout: onLogout }}>
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  return useContext(AppContext);
}
