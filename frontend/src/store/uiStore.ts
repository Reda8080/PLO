import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Mode } from '../api/types';

interface UiState {
  mode: Mode;
  sidebarCollapsed: boolean;
  setMode: (m: Mode) => void;
  toggleSidebar: () => void;
  setSidebarCollapsed: (v: boolean) => void;
}

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      mode: 'railway',
      sidebarCollapsed: false,
      setMode: (mode) => set({ mode }),
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      setSidebarCollapsed: (sidebarCollapsed) => set({ sidebarCollapsed }),
    }),
    { name: 'hawkflow-ui' },
  ),
);

export const useMode = () => useUiStore((s) => s.mode);
