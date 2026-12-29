import { createContext, ReactNode, useCallback, useContext, useMemo, useState } from 'react';

export interface TableAdminDefault {
  pinnedColKeys?: string[];
  colWidths?: Record<string, number>;
  updatedAt?: string;
}

type TableDefaultsMap = Record<string, TableAdminDefault>;

interface TableDefaultsContextValue {
  isAdmin: boolean;
  defaultsMap: TableDefaultsMap;
  getTableDefault: (tableKey: string) => TableAdminDefault | undefined;
  saveTableDefaults: (
    tableKey: string,
    payload: { pinnedColKeys?: string[]; colWidths?: Record<string, number> },
    label?: string
  ) => void;
  resetTableDefaults: (tableKey: string, label?: string) => void;
}

const STORAGE_KEY = 'rk_table_admin_defaults_v1';

function loadInitialDefaults(): TableDefaultsMap {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return parsed as TableDefaultsMap;
    }
  } catch {
    // ignore storage errors
  }
  return {};
}

const TableDefaultsContext = createContext<TableDefaultsContextValue>({
  isAdmin: false,
  defaultsMap: {},
  getTableDefault: () => undefined,
  saveTableDefaults: () => {},
  resetTableDefaults: () => {},
});

interface TableDefaultsProviderProps {
  isAdmin: boolean;
  onNotify?: (message: string) => void;
  children: ReactNode;
}

export function TableDefaultsProvider({
  isAdmin,
  onNotify,
  children,
}: TableDefaultsProviderProps) {
  const [defaultsMap, setDefaultsMap] = useState<TableDefaultsMap>(loadInitialDefaults);

  const persist = useCallback((next: TableDefaultsMap) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }, []);

  const getTableDefault = useCallback(
    (tableKey: string) => defaultsMap[tableKey],
    [defaultsMap]
  );

  const saveTableDefaults = useCallback(
    (
      tableKey: string,
      payload: { pinnedColKeys?: string[]; colWidths?: Record<string, number> },
      label?: string
    ) => {
      if (!isAdmin) return;
      setDefaultsMap((prev) => {
        const existing = prev[tableKey] ?? {};
        const nextEntry: TableAdminDefault = {
          pinnedColKeys:
            payload.pinnedColKeys !== undefined
              ? payload.pinnedColKeys
              : existing.pinnedColKeys,
          colWidths:
            payload.colWidths !== undefined
              ? { ...existing.colWidths, ...payload.colWidths }
              : existing.colWidths,
          updatedAt: new Date().toISOString(),
        };
        const next: TableDefaultsMap = {
          ...prev,
          [tableKey]: nextEntry,
        };
        persist(next);
        return next;
      });
      onNotify?.(
        `บันทึกค่าเริ่มต้นตาราง${label ? ` (${label})` : ''} สำหรับผู้ใช้ทุกคนเรียบร้อยแล้ว`
      );
    },
    [isAdmin, persist, onNotify]
  );

  const resetTableDefaults = useCallback(
    (tableKey: string, label?: string) => {
      if (!isAdmin) return;
      setDefaultsMap((prev) => {
        if (!(tableKey in prev)) return prev;
        const next = { ...prev };
        delete next[tableKey];
        persist(next);
        return next;
      });
      onNotify?.(
        `รีเซ็ตค่าเริ่มต้นตาราง${label ? ` (${label})` : ''} กลับเป็นค่ามาตรฐานแล้ว`
      );
    },
    [isAdmin, persist, onNotify]
  );

  const value = useMemo<TableDefaultsContextValue>(
    () => ({
      isAdmin,
      defaultsMap,
      getTableDefault,
      saveTableDefaults,
      resetTableDefaults,
    }),
    [isAdmin, defaultsMap, getTableDefault, saveTableDefaults, resetTableDefaults]
  );

  return (
    <TableDefaultsContext.Provider value={value}>
      {children}
    </TableDefaultsContext.Provider>
  );
}

export function useTableDefaults() {
  return useContext(TableDefaultsContext);
}
