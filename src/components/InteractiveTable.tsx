import {
  isValidElement,
  ReactNode,
  MouseEvent as ReactMouseEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDownZA,
  ArrowUpAZ,
  BookmarkCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Filter,
  FilterX,
  Lock,
  Monitor,
  Pin,
  PinOff,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { useTableDefaults } from '../context/TableDefaultsContext';
import { getDeviceDefaultFontPx } from '../utils/deviceFont';

export interface TableActionItem {
  id: string;
  label: string;
  icon?: ReactNode;
  variant?: 'primary' | 'secondary' | 'danger' | 'amber' | 'indigo';
  requiresSelection?: boolean;
  disabled?: boolean;
  title?: string;
  onClick: () => void;
}

export interface InteractiveTableColumn<T> {
  key: string;
  label: string;
  align?: 'left' | 'right' | 'center';
  headerTitle?: string;
  render: (row: T) => ReactNode;
  getValue?: (row: T) => string | number | null | undefined;
  minWidth?: number;
  sticky?: boolean;
}

interface InteractiveTableProps<T> {
  tableId?: string;
  rows: T[];
  getRowId: (row: T) => string;
  columns: InteractiveTableColumn<T>[];
  selectedIds: string[];
  onSelectionChange: (nextIds: string[]) => void;
  actions?: TableActionItem[];
  emptyState?: ReactNode;
  title?: string;
  subtitle?: string;
  maxBodyHeightClass?: string;
  onRowClick?: (row: T) => void;
  onRowDoubleClick?: (row: T) => void;
  isRowHighlighted?: (row: T) => boolean;
  isRowMuted?: (row: T) => boolean;
  headerRightExtra?: ReactNode;
}

const MIN_FONT_PX = 2;
const MAX_FONT_PX = 30;
const MIN_COL_WIDTH = 24;
const MAX_COL_WIDTH = 1200;
const DEFAULT_COL_WIDTH = 96;
const MIN_ROW_HEIGHT = 12;
const MAX_ROW_HEIGHT = 360;
const BLANK_KEY = '__RK_BLANK__';

function extractReactNodeText(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) {
    return node.map(extractReactNodeText).filter(Boolean).join(' ');
  }
  if (isValidElement<{ children?: ReactNode }>(node)) {
    return extractReactNodeText(node.props?.children);
  }
  return '';
}

function normalizeCellValue(raw: string): string {
  const cleaned = raw.replace(/\s+/g, ' ').trim();
  if (cleaned === '' || cleaned === '—') return BLANK_KEY;
  return cleaned;
}

function formatFilterLabel(valKey: string): string {
  return valKey === BLANK_KEY ? '(ค่าว่าง)' : valKey;
}

function toSortableDateKey(val: string): string | null {
  const m = val.match(/^(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}):(\d{2}))?/);
  if (!m) return null;
  const [, dd, mm, yyyy, hh = '00', min = '00'] = m;
  return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
}

function compareColumnValues(
  aKey: string,
  bKey: string,
  direction: 'asc' | 'desc'
): number {
  const aBlank = aKey === BLANK_KEY;
  const bBlank = bKey === BLANK_KEY;
  if (aBlank && bBlank) return 0;
  if (aBlank) return 1;
  if (bBlank) return -1;

  const aDate = toSortableDateKey(aKey);
  const bDate = toSortableDateKey(bKey);
  let cmp: number;
  if (aDate && bDate) {
    cmp = aDate.localeCompare(bDate);
  } else {
    cmp = aKey.localeCompare(bKey, 'th', { numeric: true, sensitivity: 'base' });
  }
  return direction === 'asc' ? cmp : -cmp;
}

export function InteractiveTable<T>({
  tableId,
  rows,
  getRowId,
  columns,
  selectedIds,
  onSelectionChange,
  actions = [],
  emptyState,
  title,
  subtitle,
  maxBodyHeightClass = 'max-h-[540px]',
  onRowClick,
  onRowDoubleClick,
  isRowHighlighted,
  isRowMuted,
  headerRightExtra,
}: InteractiveTableProps<T>) {
  const { isAdmin, getTableDefault, saveTableDefaults, resetTableDefaults } =
    useTableDefaults();

  // Default font size: Desktop 16px, Mobile 10px; range 2px to 30px
  const [defaultTableFontPx, setDefaultTableFontPx] = useState<number>(() =>
    getDeviceDefaultFontPx()
  );
  const [fontSize, setFontSize] = useState<number>(() => getDeviceDefaultFontPx());
  const hasManualFontRef = useRef(false);
  const preferredMaxFontRef = useRef<number>(getDeviceDefaultFontPx());

  const containerRef = useRef<HTMLDivElement>(null);
  const topScrollRef = useRef<HTMLDivElement>(null);
  const tableRef = useRef<HTMLTableElement>(null);
  const checkboxThRef = useRef<HTMLTableCellElement>(null);
  const columnThRefs = useRef<Record<string, HTMLTableCellElement | null>>({});
  const rowTrRefs = useRef<Record<string, HTMLTableRowElement | null>>({});
  const justResizedRef = useRef(false);

  const [tableScrollWidth, setTableScrollWidth] = useState<number>(800);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [canScrollUp, setCanScrollUp] = useState(false);
  const [canScrollDown, setCanScrollDown] = useState(false);
  const syncingScrollRef = useRef(false);

  // Floating popup click-hold state for 40% -> 15% blur clarity feedback
  const [isPopupPressed, setIsPopupPressed] = useState(false);

  // Unique stable key per table schema
  const colSignature = useMemo(() => columns.map((c) => c.key).join('|'), [columns]);
  const tableKey = tableId ?? colSignature;
  const colKeySet = useMemo(() => new Set(columns.map((c) => c.key)), [columns]);

  const adminDefault = getTableDefault(tableKey);

  // Built-in fallback pinned columns from column definitions
  const codeDefaultPinnedKeys = useMemo(
    () => columns.filter((c) => c.sticky).map((c) => c.key),
    [columns]
  );

  // Effective default pinned keys: Admin-saved overrides code default (filtered to existing columns)
  const effectiveDefaultPinnedKeys = useMemo(() => {
    const source =
      adminDefault?.pinnedColKeys !== undefined
        ? adminDefault.pinnedColKeys
        : codeDefaultPinnedKeys;
    return source.filter((k) => colKeySet.has(k));
  }, [adminDefault?.pinnedColKeys, codeDefaultPinnedKeys, colKeySet]);

  const adminPinnedSig = effectiveDefaultPinnedKeys.join('|');

  // Effective base column widths: Admin-saved overrides fallback width
  const effectiveDefaultWidths = useMemo(() => {
    const next: Record<string, number> = {};
    columns.forEach((col) => {
      const adminW = adminDefault?.colWidths?.[col.key];
      if (typeof adminW === 'number' && Number.isFinite(adminW)) {
        next[col.key] = Math.min(MAX_COL_WIDTH, Math.max(MIN_COL_WIDTH, Math.round(adminW)));
      } else {
        next[col.key] = Math.min(
          MAX_COL_WIDTH,
          Math.max(MIN_COL_WIDTH, col.minWidth ?? DEFAULT_COL_WIDTH)
        );
      }
    });
    return next;
  }, [columns, adminDefault?.colWidths]);

  const adminWidthsSig = useMemo(
    () => columns.map((c) => `${c.key}:${effectiveDefaultWidths[c.key]}`).join('|'),
    [columns, effectiveDefaultWidths]
  );

  const [adminPinnedDraft, setAdminPinnedDraft] = useState<string[]>(
    effectiveDefaultPinnedKeys
  );
  const [colWidths, setColWidths] = useState<Record<string, number>>(
    effectiveDefaultWidths
  );
  const [rowHeights, setRowHeights] = useState<Record<string, number>>({});
  const [sortState, setSortState] = useState<{
    colKey: string;
    direction: 'asc' | 'desc';
  } | null>(null);
  const [columnFilters, setColumnFilters] = useState<Record<string, Set<string>>>({});

  // Keep non-admin pinned columns strictly locked to Admin default, and sync on schema / admin-default changes
  useEffect(() => {
    setAdminPinnedDraft(effectiveDefaultPinnedKeys);
  }, [colSignature, adminPinnedSig]); // eslint-disable-line react-hooks/exhaustive-deps

  // Sync column widths when schema changes or when Admin updates default widths
  useEffect(() => {
    setColWidths(effectiveDefaultWidths);
  }, [colSignature, adminWidthsSig]); // eslint-disable-line react-hooks/exhaustive-deps

  // Reset filters/sorting/row heights/open menu when column schema changes
  useEffect(() => {
    setSortState(null);
    setColumnFilters({});
    setRowHeights({});
    setOpenColMenu(null);
  }, [colSignature]);

  // Actual active pinned columns: Non-admins ALWAYS use Admin default ONLY
  const pinnedColKeys = isAdmin ? adminPinnedDraft : effectiveDefaultPinnedKeys;

  // Check if any column width was customized locally away from effective default
  const hasCustomWidths = useMemo(
    () =>
      columns.some(
        (c) =>
          Math.round(colWidths[c.key] ?? effectiveDefaultWidths[c.key]) !==
          Math.round(effectiveDefaultWidths[c.key])
      ),
    [columns, colWidths, effectiveDefaultWidths]
  );

  const hasCustomPinnedFromSaved = useMemo(
    () => isAdmin && pinnedColKeys.join('|') !== effectiveDefaultPinnedKeys.join('|'),
    [isAdmin, pinnedColKeys, effectiveDefaultPinnedKeys]
  );

  const hasSavedAdminDefault = Boolean(
    adminDefault &&
      (adminDefault.pinnedColKeys !== undefined || adminDefault.colWidths !== undefined)
  );

  const hasCustomRowHeights = Object.keys(rowHeights).length > 0;

  // Checkbox column width stays tight at small font sizes
  const checkboxColWidth = Math.max(20, Math.min(34, fontSize + 16));

  // Total table width sum for crisp table-layout: fixed + horizontal overflow scrolling
  const totalTableWidth = useMemo(() => {
    const sumCols = columns.reduce(
      (acc, c) => acc + (colWidths[c.key] ?? effectiveDefaultWidths[c.key] ?? DEFAULT_COL_WIDTH),
      0
    );
    return Math.max(checkboxColWidth + sumCols, 100);
  }, [columns, colWidths, effectiveDefaultWidths, checkboxColWidth]);

  // Active Column Header Dropdown State
  const [openColMenu, setOpenColMenu] = useState<{
    colKey: string;
    label: string;
    top: number;
    left: number;
  } | null>(null);
  const [colMenuSearch, setColMenuSearch] = useState('');
  const colMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openColMenu) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (colMenuRef.current && colMenuRef.current.contains(target)) return;
      const thBtn = columnThRefs.current[openColMenu.colKey];
      if (thBtn && thBtn.contains(target)) return;
      setOpenColMenu(null);
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenColMenu(null);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [openColMenu]);

  // Column Width Resize Dragging (available to ALL users)
  const [resizingColKey, setResizingColKey] = useState<string | null>(null);
  const handleStartColResize = (
    e: ReactMouseEvent<HTMLSpanElement>,
    colKey: string
  ) => {
    e.preventDefault();
    e.stopPropagation();

    const startX = e.clientX;
    const thEl = columnThRefs.current[colKey];
    const startWidth =
      colWidths[colKey] ??
      (thEl ? Math.round(thEl.getBoundingClientRect().width) : DEFAULT_COL_WIDTH);

    setResizingColKey(colKey);
    const prevCursor = document.body.style.cursor;
    const prevUserSelect = document.body.style.userSelect;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    let moved = false;
    const onMove = (moveEvent: MouseEvent) => {
      const delta = moveEvent.clientX - startX;
      if (Math.abs(delta) > 2) moved = true;
      const nextW = Math.min(
        MAX_COL_WIDTH,
        Math.max(MIN_COL_WIDTH, Math.round(startWidth + delta))
      );
      setColWidths((prev) => ({ ...prev, [colKey]: nextW }));
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      document.body.style.cursor = prevCursor;
      document.body.style.userSelect = prevUserSelect;
      setResizingColKey(null);
      if (moved) {
        justResizedRef.current = true;
        window.setTimeout(() => {
          justResizedRef.current = false;
        }, 120);
      }
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  // Row Height Resize Dragging (hover bottom border of any row and drag to expand/shrink)
  const [resizingRowId, setResizingRowId] = useState<string | null>(null);
  const handleStartRowResize = (
    e: ReactMouseEvent<HTMLElement>,
    rowId: string
  ) => {
    e.preventDefault();
    e.stopPropagation();

    const startY = e.clientY;
    const trEl = rowTrRefs.current[rowId];
    const startHeight =
      rowHeights[rowId] ?? (trEl ? Math.round(trEl.getBoundingClientRect().height) : 16);

    setResizingRowId(rowId);
    const prevCursor = document.body.style.cursor;
    const prevUserSelect = document.body.style.userSelect;
    document.body.style.cursor = 'row-resize';
    document.body.style.userSelect = 'none';

    const onMove = (moveEvent: MouseEvent) => {
      const delta = moveEvent.clientY - startY;
      const nextH = Math.min(
        MAX_ROW_HEIGHT,
        Math.max(MIN_ROW_HEIGHT, Math.round(startHeight + delta))
      );
      setRowHeights((prev) => ({ ...prev, [rowId]: nextH }));
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      document.body.style.cursor = prevCursor;
      document.body.style.userSelect = prevUserSelect;
      setResizingRowId(null);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleSaveAdminTableDefaults = () => {
    if (!isAdmin) return;
    const snapshotWidths: Record<string, number> = {};
    columns.forEach((col) => {
      const explicit = colWidths[col.key];
      const measured = columnThRefs.current[col.key]?.getBoundingClientRect().width;
      const val = explicit ?? (measured ? Math.round(measured) : DEFAULT_COL_WIDTH);
      snapshotWidths[col.key] = Math.min(
        MAX_COL_WIDTH,
        Math.max(MIN_COL_WIDTH, Math.round(val))
      );
    });
    saveTableDefaults(
      tableKey,
      {
        pinnedColKeys: [...pinnedColKeys],
        colWidths: snapshotWidths,
      },
      title
    );
  };

  // Precompute normalized text values for each row & column
  const cellTextMap = useMemo(() => {
    const map = new Map<string, Record<string, string>>();
    rows.forEach((row) => {
      const id = getRowId(row);
      const record: Record<string, string> = {};
      columns.forEach((col) => {
        const raw =
          col.getValue !== undefined
            ? String(col.getValue(row) ?? '')
            : extractReactNodeText(col.render(row));
        record[col.key] = normalizeCellValue(raw);
      });
      map.set(id, record);
    });
    return map;
  }, [rows, columns, getRowId]);

  // Apply column value filters + sorting
  const displayedRows = useMemo(() => {
    const activeFilterEntries = Object.entries(columnFilters);
    let result = rows;
    if (activeFilterEntries.length > 0) {
      result = rows.filter((row) => {
        const rec = cellTextMap.get(getRowId(row));
        if (!rec) return false;
        return activeFilterEntries.every(([colKey, allowedSet]) =>
          allowedSet.has(rec[colKey] ?? BLANK_KEY)
        );
      });
    }
    if (sortState) {
      result = [...result].sort((a, b) => {
        const aVal = cellTextMap.get(getRowId(a))?.[sortState.colKey] ?? BLANK_KEY;
        const bVal = cellTextMap.get(getRowId(b))?.[sortState.colKey] ?? BLANK_KEY;
        return compareColumnValues(aVal, bVal, sortState.direction);
      });
    }
    return result;
  }, [rows, columnFilters, sortState, cellTextMap, getRowId]);

  // Unique values & counts for currently opened column header menu
  const openColUniqueValues = useMemo(() => {
    if (!openColMenu) return [];
    const targetKey = openColMenu.colKey;
    const otherFilters = Object.entries(columnFilters).filter(
      ([k]) => k !== targetKey
    );

    const counts = new Map<string, number>();
    rows.forEach((row) => {
      const rec = cellTextMap.get(getRowId(row));
      if (!rec) return;
      const passesOthers = otherFilters.every(([k, allowedSet]) =>
        allowedSet.has(rec[k] ?? BLANK_KEY)
      );
      if (!passesOthers) return;
      const val = rec[targetKey] ?? BLANK_KEY;
      counts.set(val, (counts.get(val) ?? 0) + 1);
    });

    const entries = Array.from(counts.entries()).sort(([a], [b]) =>
      compareColumnValues(a, b, 'asc')
    );

    const q = colMenuSearch.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter(([valKey]) =>
      formatFilterLabel(valKey).toLowerCase().includes(q)
    );
  }, [openColMenu, rows, columnFilters, cellTextMap, getRowId, colMenuSearch]);

  // Sticky left column offsets (checkbox column + pinned columns computed directly from exact widths)
  const pinnedSet = useMemo(() => new Set(pinnedColKeys), [pinnedColKeys]);
  const lastPinnedColKey = useMemo(() => {
    let last: string | null = null;
    columns.forEach((c) => {
      if (pinnedSet.has(c.key)) last = c.key;
    });
    return last;
  }, [columns, pinnedSet]);

  const stickyOffsetsMap = useMemo(() => {
    const nextMap: Record<string, number> = {};
    let acc = checkboxColWidth;
    columns.forEach((col) => {
      if (!pinnedSet.has(col.key)) return;
      nextMap[col.key] = Math.round(acc);
      acc += colWidths[col.key] ?? effectiveDefaultWidths[col.key] ?? DEFAULT_COL_WIDTH;
    });
    return nextMap;
  }, [columns, pinnedSet, checkboxColWidth, colWidths, effectiveDefaultWidths]);

  const updateScrollIndicators = useCallback(() => {
    const el = containerRef.current;
    const tbl = tableRef.current;
    if (!el) return;
    if (tbl) {
      setTableScrollWidth(tbl.scrollWidth);
    }
    setCanScrollLeft(el.scrollLeft > 2);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
    setCanScrollUp(el.scrollTop > 2);
    setCanScrollDown(el.scrollTop + el.clientHeight < el.scrollHeight - 2);
  }, []);

  const fitTableToScreen = useCallback(() => {
    const el = containerRef.current;
    if (!el || columns.length === 0) return;
    const availableWidth = el.clientWidth;
    if (availableWidth <= 0) return;
    const usableWidth = Math.max(columns.length * MIN_COL_WIDTH, availableWidth - checkboxColWidth - 2);
    const currentSum = columns.reduce(
      (acc, c) => acc + (colWidths[c.key] ?? effectiveDefaultWidths[c.key] ?? DEFAULT_COL_WIDTH),
      0
    );
    if (currentSum <= 0) return;
    const scale = usableWidth / currentSum;
    const nextWidths: Record<string, number> = {};
    columns.forEach((col) => {
      const base = colWidths[col.key] ?? effectiveDefaultWidths[col.key] ?? DEFAULT_COL_WIDTH;
      nextWidths[col.key] = Math.min(
        MAX_COL_WIDTH,
        Math.max(MIN_COL_WIDTH, Math.floor(base * scale))
      );
    });
    setColWidths(nextWidths);
    preferredMaxFontRef.current = defaultTableFontPx;
  }, [columns, checkboxColWidth, colWidths, effectiveDefaultWidths, defaultTableFontPx]);

  useLayoutEffect(() => {
    updateScrollIndicators();
  }, [fontSize, displayedRows, columns, pinnedColKeys, colWidths, totalTableWidth, updateScrollIndicators]);

  // Keep scrollbars updated when rotating screen, resizing window, or toggling sidebar menu
  useEffect(() => {
    const containerEl = containerRef.current;
    const handleViewportOrLayoutChange = () => {
      window.requestAnimationFrame(() => {
        const nextDefault = getDeviceDefaultFontPx();
        setDefaultTableFontPx(nextDefault);
        if (!hasManualFontRef.current) {
          setFontSize(nextDefault);
          preferredMaxFontRef.current = nextDefault;
        }
        updateScrollIndicators();
      });
    };

    let ro: ResizeObserver | null = null;
    if (containerEl && typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => {
        handleViewportOrLayoutChange();
      });
      ro.observe(containerEl);
    }

    window.addEventListener('resize', handleViewportOrLayoutChange);
    window.addEventListener('orientationchange', handleViewportOrLayoutChange);
    window.addEventListener('rk-layout-change', handleViewportOrLayoutChange);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', handleViewportOrLayoutChange);
      window.removeEventListener('orientationchange', handleViewportOrLayoutChange);
      window.removeEventListener('rk-layout-change', handleViewportOrLayoutChange);
    };
  }, [updateScrollIndicators]);

  const handleMainScroll = () => {
    const el = containerRef.current;
    const topEl = topScrollRef.current;
    if (!el) return;
    if (!syncingScrollRef.current && topEl) {
      syncingScrollRef.current = true;
      topEl.scrollLeft = el.scrollLeft;
      window.requestAnimationFrame(() => {
        syncingScrollRef.current = false;
      });
    }
    updateScrollIndicators();
  };

  const handleTopBarScroll = () => {
    const el = containerRef.current;
    const topEl = topScrollRef.current;
    if (!el || !topEl) return;
    if (!syncingScrollRef.current) {
      syncingScrollRef.current = true;
      el.scrollLeft = topEl.scrollLeft;
      window.requestAnimationFrame(() => {
        syncingScrollRef.current = false;
      });
    }
    updateScrollIndicators();
  };

  const scrollByOffset = (dx: number, dy: number) => {
    const el = containerRef.current;
    if (!el) return;
    el.scrollBy({ left: dx, top: dy, behavior: 'smooth' });
  };

  const rowIds = useMemo(
    () => displayedRows.map(getRowId),
    [displayedRows, getRowId]
  );
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const allChecked =
    rowIds.length > 0 && rowIds.every((id) => selectedSet.has(id));
  const someChecked =
    rowIds.some((id) => selectedSet.has(id)) && !allChecked;

  const handleToggleAll = () => {
    if (allChecked) {
      const visibleSet = new Set(rowIds);
      onSelectionChange(selectedIds.filter((id) => !visibleSet.has(id)));
    } else {
      onSelectionChange(Array.from(new Set([...selectedIds, ...rowIds])));
    }
  };

  const handleToggleRow = (id: string) => {
    if (selectedSet.has(id)) {
      onSelectionChange(selectedIds.filter((x) => x !== id));
    } else {
      onSelectionChange([...selectedIds, id]);
    }
  };

  const handleRowDoubleClickInternal = (
    e: ReactMouseEvent<HTMLTableRowElement>,
    row: T
  ) => {
    if (!onRowDoubleClick) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, input, select, a, label, [data-resize-handle="true"]')) return;
    onRowDoubleClick(row);
  };

  const handleOpenColumnMenu = (
    e: ReactMouseEvent<HTMLTableCellElement>,
    col: InteractiveTableColumn<T>
  ) => {
    if (justResizedRef.current) return;
    e.stopPropagation();
    if (openColMenu?.colKey === col.key) {
      setOpenColMenu(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const menuWidth = 288;
    const menuMaxH = 440;
    const left = Math.max(
      8,
      Math.min(rect.left, window.innerWidth - menuWidth - 12)
    );
    const top = Math.min(rect.bottom + 4, window.innerHeight - menuMaxH - 12);
    setColMenuSearch('');
    setOpenColMenu({
      colKey: col.key,
      label: col.label,
      top: Math.max(8, top),
      left,
    });
  };

  // Column Filter Checkbox Handlers
  const getAllRawUniqueKeysForColumn = (colKey: string): string[] => {
    const otherFilters = Object.entries(columnFilters).filter(([k]) => k !== colKey);
    const set = new Set<string>();
    rows.forEach((row) => {
      const rec = cellTextMap.get(getRowId(row));
      if (!rec) return;
      if (otherFilters.every(([k, allowed]) => allowed.has(rec[k] ?? BLANK_KEY))) {
        set.add(rec[colKey] ?? BLANK_KEY);
      }
    });
    return Array.from(set);
  };

  const handleToggleColumnValueCheckbox = (colKey: string, valKey: string) => {
    const allKeys = getAllRawUniqueKeysForColumn(colKey);
    setColumnFilters((prev) => {
      const currentSet = prev[colKey] ? new Set(prev[colKey]) : new Set(allKeys);
      if (currentSet.has(valKey)) {
        currentSet.delete(valKey);
      } else {
        currentSet.add(valKey);
      }
      const next = { ...prev };
      if (allKeys.length > 0 && allKeys.every((k) => currentSet.has(k))) {
        delete next[colKey];
      } else {
        next[colKey] = currentSet;
      }
      return next;
    });
  };

  const handleSelectOnlyColumnValue = (colKey: string, valKey: string) => {
    setColumnFilters((prev) => ({
      ...prev,
      [colKey]: new Set([valKey]),
    }));
  };

  const handleSelectAllColumnValues = (colKey: string) => {
    setColumnFilters((prev) => {
      const next = { ...prev };
      delete next[colKey];
      return next;
    });
  };

  const handleClearAllColumnValues = (colKey: string) => {
    setColumnFilters((prev) => ({
      ...prev,
      [colKey]: new Set<string>(),
    }));
  };

  const activeFilterColCount = Object.keys(columnFilters).length;
  const hasFilterOrSortTweaks = activeFilterColCount > 0 || sortState !== null;

  // Ultra-compact cell padding so rows sit tightly stacked together
  const compactCellStyle = {
    paddingTop: '1px',
    paddingBottom: '1px',
    paddingLeft: '4px',
    paddingRight: '4px',
  };

  const checkboxSizePx = Math.max(8, Math.min(14, fontSize + 2));

  const renderActionButton = (action: TableActionItem, compact = false) => {
    const isDisabled =
      action.disabled || (action.requiresSelection && selectedIds.length === 0);

    const variantClass =
      action.variant === 'primary'
        ? 'bg-gradient-to-r from-blue-700 to-sky-500 hover:from-blue-800 hover:to-sky-600 text-white border-blue-600 shadow-sm shadow-blue-600/20'
        : action.variant === 'danger'
          ? 'bg-rose-50/95 dark:bg-rose-950/75 hover:bg-rose-100 dark:hover:bg-rose-900/85 text-rose-800 dark:text-rose-200 border-rose-200 dark:border-rose-800'
          : action.variant === 'amber'
            ? 'bg-amber-50/95 dark:bg-amber-950/75 hover:bg-amber-100 dark:hover:bg-amber-900/85 text-amber-900 dark:text-amber-200 border-amber-300 dark:border-amber-800'
            : action.variant === 'indigo'
              ? 'bg-indigo-50/95 dark:bg-indigo-950/75 hover:bg-indigo-100 dark:hover:bg-indigo-900/85 text-indigo-800 dark:text-indigo-200 border-indigo-200 dark:border-indigo-800'
              : 'bg-white/85 dark:bg-slate-800/85 hover:bg-white dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border-slate-200 dark:border-slate-700';

    return (
      <button
        key={action.id}
        type="button"
        disabled={isDisabled}
        title={action.title ?? action.label}
        onClick={action.onClick}
        className={`inline-flex items-center gap-1.5 border rounded-lg font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
          compact ? 'px-2.5 py-1.5 text-xs' : 'px-3 py-1.5 text-xs'
        } ${variantClass}`}
      >
        {action.icon}
        <span>{action.label}</span>
      </button>
    );
  };

  return (
    <div className="glass-panel rounded-2xl overflow-hidden">
      {/* Optional Title Strip */}
      {(title || subtitle || headerRightExtra) && (
        <div className="px-4 py-3 border-b border-blue-100/70 dark:border-slate-700/60 flex flex-wrap items-center justify-between gap-2">
          <div>
            {title && (
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                {title}
              </h3>
            )}
            {subtitle && (
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 tabular-nums">
                {subtitle}
              </p>
            )}
          </div>
          {headerRightExtra}
        </div>
      )}

      {/* Top-Left Table Control Bar: T- / T+ (2px-30px, default Desktop 16px / Mobile 10px) / Resize Screen / Admin Defaults + Actions */}
      <div className="px-3 sm:px-4 py-2 border-b border-blue-100/70 dark:border-slate-700/60 bg-white/35 dark:bg-slate-900/35 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {/* T- / Font Size / T+ / Resize Table Screen */}
          <div
            className="inline-flex items-center bg-white/85 dark:bg-slate-800/85 border border-blue-200/80 dark:border-slate-700 rounded-xl overflow-hidden shrink-0 shadow-xs"
            role="group"
            aria-label="ควบคุมขนาดตัวอักษรและขนาดตาราง"
          >
            <button
              type="button"
              onClick={() => {
                hasManualFontRef.current = true;
                setFontSize((f) => {
                  const next = Math.max(MIN_FONT_PX, f - 1);
                  preferredMaxFontRef.current = next;
                  return next;
                });
              }}
              disabled={fontSize <= MIN_FONT_PX}
              title={`ลดขนาดตัวอักษร (ต่ำสุด ${MIN_FONT_PX}px)`}
              aria-label="ลดขนาดตัวหนังสือในตาราง T-"
              className="px-2.5 py-1.5 text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-blue-50 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed border-r border-blue-100 dark:border-slate-700 cursor-pointer"
            >
              T-
            </button>
            <button
              type="button"
              onClick={() => {
                hasManualFontRef.current = false;
                const nextDefault = getDeviceDefaultFontPx();
                setDefaultTableFontPx(nextDefault);
                preferredMaxFontRef.current = nextDefault;
                setFontSize(nextDefault);
              }}
              className="px-2 py-1.5 text-xs font-mono-tabular font-semibold text-slate-900 dark:text-slate-100 bg-slate-50/70 dark:bg-slate-900/50 min-w-[44px] text-center cursor-pointer"
              title={`ขนาดตัวอักษรปัจจุบัน ${fontSize}px (คลิกเพื่อรีเซ็ต ${defaultTableFontPx}px · รองรับ ${MIN_FONT_PX}px–${MAX_FONT_PX}px)`}
            >
              {fontSize}px
            </button>
            <button
              type="button"
              onClick={() => {
                hasManualFontRef.current = true;
                setFontSize((f) => {
                  const next = Math.min(MAX_FONT_PX, f + 1);
                  preferredMaxFontRef.current = next;
                  return next;
                });
              }}
              disabled={fontSize >= MAX_FONT_PX}
              title={`เพิ่มขนาดตัวอักษร (สูงสุด ${MAX_FONT_PX}px)`}
              aria-label="เพิ่มขนาดตัวหนังสือในตาราง T+"
              className="px-2.5 py-1.5 text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-blue-50 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed border-l border-blue-100 dark:border-slate-700 cursor-pointer"
            >
              T+
            </button>
            <button
              type="button"
              onClick={fitTableToScreen}
              title="ปรับความกว้างคอลัมน์ทั้งหมดให้พอดีกับหน้าจอ (Resize Table Screen)"
              aria-label="ปรับขนาดตารางให้เหมาะกับหน้าจอ"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-blue-800 dark:text-sky-200 bg-blue-50/90 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/70 border-l border-blue-100 dark:border-slate-700 cursor-pointer"
            >
              <Monitor className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">ปรับขนาดพอดีจอ</span>
            </button>
          </div>

          {/* Admin Default Pinning & Width Controls */}
          {isAdmin ? (
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleSaveAdminTableDefaults}
                title="บันทึกการตรึงคอลัมน์และความกว้างคอลัมน์ปัจจุบันเป็นค่าเริ่มต้นสำหรับผู้ใช้ทุกคน"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer whitespace-nowrap transition-colors ${
                  hasCustomPinnedFromSaved || hasCustomWidths
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700 shadow-xs'
                    : 'bg-emerald-50/95 dark:bg-emerald-950/70 hover:bg-emerald-100 dark:hover:bg-emerald-900/80 text-emerald-800 dark:text-emerald-200 border-emerald-300 dark:border-emerald-800'
                }`}
              >
                <BookmarkCheck className="w-3.5 h-3.5 shrink-0" />
                <span>บันทึกค่าเริ่มต้นตาราง</span>
              </button>
              {hasSavedAdminDefault && (
                <button
                  type="button"
                  onClick={() => resetTableDefaults(tableKey, title)}
                  title="รีเซ็ตค่าเริ่มต้นแอดมินกลับเป็นค่ามาตรฐานของระบบ"
                  className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-600 bg-white/80 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3 h-3 shrink-0" />
                  <span className="hidden md:inline">คืนค่ามาตรฐาน</span>
                </button>
              )}
            </div>
          ) : (
            <span
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-lg bg-slate-100/85 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 text-slate-700 dark:text-slate-300 whitespace-nowrap"
              title="การตรึงคอลัมน์ถูกกำหนดโดยแอดมิน แต่คุณสามารถลากขอบคอลัมน์เพื่อปรับความกว้างได้ตามต้องการ"
            >
              <Lock className="w-3 h-3 text-blue-600 dark:text-sky-400 shrink-0" />
              <span>ตรึงตามแอดมิน</span>
            </span>
          )}

          {/* Reset locally resized column widths / row heights */}
          {(hasCustomWidths || hasCustomRowHeights) && (
            <button
              type="button"
              onClick={() => {
                setColWidths(effectiveDefaultWidths);
                setRowHeights({});
              }}
              title="คืนค่าความกว้างคอลัมน์และความสูงแถวกลับเป็นค่าเริ่มต้น"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-blue-800 dark:text-sky-200 bg-blue-50/90 dark:bg-blue-950/70 border border-blue-200 dark:border-blue-800 rounded-lg cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3 h-3 shrink-0" />
              <span>คืนค่าขนาดเริ่มต้น</span>
            </button>
          )}

          {/* Action Buttons right next to font/screen controls */}
          {actions.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pl-1 border-l border-blue-200/70 dark:border-slate-700">
              {actions.map((action) => renderActionButton(action))}
            </div>
          )}

          {hasFilterOrSortTweaks && (
            <button
              type="button"
              onClick={() => {
                setColumnFilters({});
                setSortState(null);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-amber-900 dark:text-amber-200 bg-amber-50/90 dark:bg-amber-950/70 border border-amber-300 dark:border-amber-800 rounded-lg cursor-pointer whitespace-nowrap"
            >
              <FilterX className="w-3.5 h-3.5" />
              <span>ล้างตัวกรอง/เรียง</span>
            </button>
          )}
        </div>

        <div className="text-xs text-slate-700 dark:text-slate-200 font-mono-tabular whitespace-nowrap">
          {selectedIds.length > 0
            ? `เลือกแล้ว ${selectedIds.length} / แสดง ${displayedRows.length} จาก ${rows.length} รายการ`
            : activeFilterColCount > 0
              ? `กรองแสดง ${displayedRows.length} / ${rows.length} รายการ`
              : `ทั้งหมด ${rows.length} รายการ`}
        </div>
      </div>

      {/* 4-SIDED SCROLL SYSTEM */}
      {/* 1. TOP Scrollbar & Up Scroll Button */}
      <div className="flex items-center gap-1 px-2 py-1 bg-blue-50/50 dark:bg-slate-900/50 border-b border-blue-100/70 dark:border-slate-700/60">
        <button
          type="button"
          onClick={() => scrollByOffset(-240, 0)}
          disabled={!canScrollLeft}
          aria-label="เลื่อนตารางไปทางซ้าย (ด้านบน)"
          className="p-1 rounded hover:bg-white/80 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 disabled:opacity-30 cursor-pointer shrink-0"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>

        <div
          ref={topScrollRef}
          onScroll={handleTopBarScroll}
          className="flex-1 overflow-x-auto overflow-y-hidden h-3.5"
          aria-label="แถบเลื่อนตารางด้านบน"
        >
          <div style={{ width: tableScrollWidth, height: 1 }} />
        </div>

        <button
          type="button"
          onClick={() => scrollByOffset(240, 0)}
          disabled={!canScrollRight}
          aria-label="เลื่อนตารางไปทางขวา (ด้านบน)"
          className="p-1 rounded hover:bg-white/80 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 disabled:opacity-30 cursor-pointer shrink-0"
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={() => scrollByOffset(0, -220)}
          disabled={!canScrollUp}
          title="เลื่อนขึ้นด้านบน"
          aria-label="เลื่อนตารางขึ้นด้านบน"
          className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[11px] font-medium rounded bg-white/80 dark:bg-slate-800 border border-blue-200/70 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-white disabled:opacity-35 cursor-pointer shrink-0"
        >
          <ChevronUp className="w-3 h-3" />
          <span className="hidden sm:inline">ขึ้น</span>
        </button>
      </div>

      {/* Middle Row: 2. LEFT Scroll Button + Scrollable Table Viewport + 3. RIGHT Scroll Button */}
      <div className="relative flex items-stretch">
        <button
          type="button"
          onClick={() => scrollByOffset(-240, 0)}
          disabled={!canScrollLeft}
          title="เลื่อนตารางไปทางซ้าย"
          aria-label="เลื่อนตารางทางซ้าย"
          className="w-6 shrink-0 flex items-center justify-center bg-white/40 dark:bg-slate-900/40 hover:bg-blue-50/70 dark:hover:bg-slate-800 border-r border-blue-100/70 dark:border-slate-700/60 text-slate-700 dark:text-slate-200 disabled:opacity-30 disabled:cursor-default cursor-pointer transition-colors"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <div
          ref={containerRef}
          onScroll={handleMainScroll}
          className={`flex-1 min-w-0 overflow-auto ${maxBodyHeightClass}`}
        >
          <table
            ref={tableRef}
            style={{
              fontSize: `${fontSize}px`,
              lineHeight: 1.08,
              tableLayout: 'fixed',
              width: `${totalTableWidth}px`,
            }}
            className="rk-compact-table text-left border-collapse"
          >
            <colgroup>
              <col style={{ width: `${checkboxColWidth}px` }} />
              {columns.map((col) => (
                <col
                  key={col.key}
                  style={{
                    width: `${
                      colWidths[col.key] ??
                      effectiveDefaultWidths[col.key] ??
                      DEFAULT_COL_WIDTH
                    }px`,
                  }}
                />
              ))}
            </colgroup>

            <thead className="sticky top-0 z-20">
              <tr className="bg-blue-50/95 dark:bg-slate-800/95 backdrop-blur-md border-b border-blue-200/70 dark:border-slate-700 font-semibold text-slate-800 dark:text-slate-100">
                {/* Pinned Left Checkbox Header */}
                <th
                  ref={checkboxThRef}
                  style={{ ...compactCellStyle, left: 0 }}
                  className="sticky left-0 z-30 text-center border-r border-blue-200/70 dark:border-slate-700 bg-blue-50/95 dark:bg-slate-800/95 whitespace-nowrap"
                >
                  <input
                    type="checkbox"
                    aria-label="เลือกทั้งหมด"
                    checked={allChecked}
                    ref={(input) => {
                      if (input) input.indeterminate = someChecked;
                    }}
                    onChange={handleToggleAll}
                    className="accent-blue-600 cursor-pointer align-middle"
                    style={{
                      width: `${checkboxSizePx}px`,
                      height: `${checkboxSizePx}px`,
                    }}
                  />
                </th>

                {columns.map((col) => {
                  const isPinned = pinnedSet.has(col.key);
                  const isRightmostPinned = col.key === lastPinnedColKey;
                  const leftOffset = isPinned ? stickyOffsetsMap[col.key] ?? 0 : undefined;
                  const isFiltered = Boolean(columnFilters[col.key]);
                  const colSort =
                    sortState?.colKey === col.key ? sortState.direction : null;
                  const isMenuOpen = openColMenu?.colKey === col.key;
                  const isResizingThis = resizingColKey === col.key;

                  return (
                    <th
                      key={col.key}
                      ref={(el) => {
                        columnThRefs.current[col.key] = el;
                      }}
                      onClick={(e) => handleOpenColumnMenu(e, col)}
                      title={`${col.headerTitle ?? col.label} · คลิกเพื่อเรียง/กรอง${isAdmin ? '/ตรึง' : ''} · ลากขอบขวาเพื่อปรับความกว้างคอลัมน์`}
                      style={{
                        ...compactCellStyle,
                        position: 'sticky',
                        top: 0,
                        ...(isPinned ? { left: `${leftOffset}px` } : {}),
                      }}
                      className={`whitespace-nowrap border-r border-blue-200/70 dark:border-slate-700/80 last:border-r-0 select-none cursor-pointer transition-colors ${
                        isMenuOpen
                          ? 'bg-blue-100 dark:bg-blue-950 text-blue-950 dark:text-white'
                          : isFiltered || colSort
                            ? 'bg-sky-100/95 dark:bg-slate-700/95 text-blue-950 dark:text-sky-200'
                            : 'bg-blue-50/95 dark:bg-slate-800/95 hover:bg-blue-100/85 dark:hover:bg-slate-700/85'
                      } ${isPinned ? 'z-30' : 'z-20'} ${
                        isRightmostPinned
                          ? 'shadow-[4px_0_10px_-4px_rgba(30,58,138,0.22)] border-r-blue-300 dark:border-r-blue-700'
                          : ''
                      } ${
                        col.align === 'right'
                          ? 'text-right'
                          : col.align === 'center'
                            ? 'text-center'
                            : 'text-left'
                      }`}
                    >
                      <div className="flex items-center gap-0.5 min-w-0 pr-1.5 overflow-hidden whitespace-nowrap">
                        {isPinned && (
                          <Pin className="w-[0.95em] h-[0.95em] text-blue-700 dark:text-sky-400 shrink-0" />
                        )}
                        <span className="truncate min-w-0 flex-1">{col.label}</span>
                        {colSort === 'asc' && (
                          <ArrowUpAZ className="w-[0.95em] h-[0.95em] text-blue-700 dark:text-sky-300 shrink-0" />
                        )}
                        {colSort === 'desc' && (
                          <ArrowDownZA className="w-[0.95em] h-[0.95em] text-blue-700 dark:text-sky-300 shrink-0" />
                        )}
                        {isFiltered && (
                          <Filter className="w-[0.9em] h-[0.9em] text-amber-600 dark:text-amber-400 shrink-0" />
                        )}
                        <ChevronDown className="w-[0.85em] h-[0.85em] opacity-55 shrink-0" />
                      </div>

                      {/* Column Width Drag Resize Handle */}
                      <span
                        data-resize-handle="true"
                        onMouseDown={(e) => handleStartColResize(e, col.key)}
                        onClick={(e) => e.stopPropagation()}
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          setColWidths((prev) => ({
                            ...prev,
                            [col.key]: effectiveDefaultWidths[col.key] ?? DEFAULT_COL_WIDTH,
                          }));
                        }}
                        title="ลากเพื่อปรับความกว้างคอลัมน์ (ดับเบิ้ลคลิกเพื่อคืนค่าเริ่มต้น)"
                        className={`absolute right-0 top-0 bottom-0 w-2 cursor-col-resize z-40 transition-colors ${
                          isResizingThis
                            ? 'bg-blue-600/80 dark:bg-sky-400/80'
                            : 'hover:bg-blue-500/45 dark:hover:bg-sky-400/45'
                        }`}
                      />
                    </th>
                  );
                })}
              </tr>
            </thead>

            <tbody className="divide-y divide-blue-100/60 dark:divide-slate-800 text-slate-900 dark:text-slate-100">
              {displayedRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={columns.length + 1}
                    className="py-12 px-4 text-center text-sm text-slate-600 dark:text-slate-300"
                  >
                    {activeFilterColCount > 0 ? (
                      <div className="space-y-2">
                        <p className="font-semibold">
                          ไม่พบข้อมูลที่ตรงกับตัวกรองหัวคอลัมน์ที่เลือก
                        </p>
                        <button
                          type="button"
                          onClick={() => setColumnFilters({})}
                          className="px-3 py-1.5 text-xs font-semibold text-white bg-gradient-to-r from-blue-700 to-sky-500 rounded-lg cursor-pointer"
                        >
                          ล้างตัวกรองทุกคอลัมน์
                        </button>
                      </div>
                    ) : (
                      emptyState ?? 'ไม่พบข้อมูลรายการ'
                    )}
                  </td>
                </tr>
              ) : (
                displayedRows.map((row) => {
                  const id = getRowId(row);
                  const checked = selectedSet.has(id);
                  const highlighted = isRowHighlighted?.(row) ?? false;
                  const muted = isRowMuted?.(row) ?? false;
                  const customRowH = rowHeights[id];
                  const isResizingThisRow = resizingRowId === id;
                  const rowTextMap = cellTextMap.get(id);

                  const stickyBgClass = checked
                    ? 'bg-blue-50/95 dark:bg-blue-950/95'
                    : highlighted
                      ? 'bg-sky-50/95 dark:bg-sky-950/95'
                      : muted
                        ? 'bg-slate-100/95 dark:bg-slate-800/95'
                        : 'bg-white/95 dark:bg-slate-900/95 group-hover:bg-blue-50/95 dark:group-hover:bg-slate-800/95';

                  return (
                    <tr
                      key={id}
                      ref={(el) => {
                        rowTrRefs.current[id] = el;
                      }}
                      style={customRowH ? { height: `${customRowH}px` } : undefined}
                      onClick={onRowClick ? () => onRowClick(row) : undefined}
                      onDoubleClick={(e) => handleRowDoubleClickInternal(e, row)}
                      title={
                        onRowDoubleClick
                          ? 'ดับเบิ้ลคลิกเพื่อดูรายละเอียด · ลากขอบล่างของแถวเพื่อปรับความสูง'
                          : 'ลากขอบล่างของแถวเพื่อปรับความสูง'
                      }
                      className={`group transition-colors ${
                        onRowClick || onRowDoubleClick ? 'cursor-pointer' : ''
                      } ${
                        checked
                          ? 'bg-blue-50/80 dark:bg-blue-950/55'
                          : highlighted
                            ? 'bg-sky-50/75 dark:bg-sky-950/45'
                            : muted
                              ? 'bg-slate-100/60 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400'
                              : 'hover:bg-blue-50/60 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      {/* Pinned Left Checkbox Cell + Row Resize Strip */}
                      <td
                        style={{
                          ...compactCellStyle,
                          left: 0,
                          ...(customRowH ? { height: `${customRowH}px` } : {}),
                        }}
                        onClick={(e) => e.stopPropagation()}
                        className={`sticky left-0 z-20 text-center border-r border-blue-100/80 dark:border-slate-700/80 whitespace-nowrap align-middle ${stickyBgClass}`}
                      >
                        <input
                          type="checkbox"
                          aria-label={`เลือกรายการ ${id}`}
                          checked={checked}
                          onChange={() => handleToggleRow(id)}
                          className="accent-blue-600 cursor-pointer align-middle block mx-auto"
                          style={{
                            width: `${checkboxSizePx}px`,
                            height: `${checkboxSizePx}px`,
                          }}
                        />
                        <span
                          data-resize-handle="true"
                          onMouseDown={(e) => handleStartRowResize(e, id)}
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            setRowHeights((prev) => {
                              const next = { ...prev };
                              delete next[id];
                              return next;
                            });
                          }}
                          title="ลากขอบล่างเพื่อปรับความสูงแถว (ดับเบิ้ลคลิกเพื่อคืนค่าชิดสุด)"
                          className={`absolute left-0 right-0 bottom-0 h-[4px] cursor-row-resize z-30 transition-colors ${
                            isResizingThisRow
                              ? 'bg-blue-600/85 dark:bg-sky-400/85'
                              : 'opacity-0 group-hover:opacity-100 hover:bg-blue-500/55 dark:hover:bg-sky-400/55'
                          }`}
                        />
                      </td>

                      {columns.map((col) => {
                        const isPinned = pinnedSet.has(col.key);
                        const isRightmostPinned = col.key === lastPinnedColKey;
                        const leftOffset = isPinned ? stickyOffsetsMap[col.key] ?? 0 : undefined;
                        const rawVal = rowTextMap?.[col.key];
                        const cellTooltip =
                          rawVal && rawVal !== BLANK_KEY ? rawVal : undefined;

                        return (
                          <td
                            key={col.key}
                            title={cellTooltip}
                            style={{
                              ...compactCellStyle,
                              ...(customRowH ? { height: `${customRowH}px` } : {}),
                              ...(isPinned
                                ? { position: 'sticky', left: `${leftOffset}px` }
                                : { position: 'relative' }),
                            }}
                            className={`whitespace-nowrap overflow-hidden align-middle border-r border-blue-100/60 dark:border-slate-800/80 last:border-r-0 ${
                              isPinned ? `z-20 ${stickyBgClass}` : ''
                            } ${
                              isRightmostPinned
                                ? 'shadow-[4px_0_10px_-4px_rgba(30,58,138,0.22)] border-r-blue-200 dark:border-r-blue-800'
                                : ''
                            } ${
                              col.align === 'right'
                                ? 'text-right'
                                : col.align === 'center'
                                  ? 'text-center'
                                  : 'text-left'
                            }`}
                          >
                            <div className="rk-cell-clip w-full overflow-hidden text-ellipsis whitespace-nowrap">
                              {col.render(row)}
                            </div>
                            {/* Row Height Resize Strip along bottom edge of every cell */}
                            <span
                              data-resize-handle="true"
                              onMouseDown={(e) => handleStartRowResize(e, id)}
                              onClick={(e) => e.stopPropagation()}
                              onDoubleClick={(e) => {
                                e.stopPropagation();
                                setRowHeights((prev) => {
                                  const next = { ...prev };
                                  delete next[id];
                                  return next;
                                });
                              }}
                              aria-hidden="true"
                              className={`absolute left-0 right-0 bottom-0 h-[4px] cursor-row-resize z-30 transition-colors ${
                                isResizingThisRow
                                  ? 'bg-blue-600/85 dark:bg-sky-400/85'
                                  : 'opacity-0 group-hover:opacity-100 hover:bg-blue-500/45 dark:hover:bg-sky-400/45'
                              }`}
                            />
                          </td>
                        );
                      })}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <button
          type="button"
          onClick={() => scrollByOffset(240, 0)}
          disabled={!canScrollRight}
          title="เลื่อนตารางไปทางขวา"
          aria-label="เลื่อนตารางทางขวา"
          className="w-6 shrink-0 flex items-center justify-center bg-white/40 dark:bg-slate-900/40 hover:bg-blue-50/70 dark:hover:bg-slate-800 border-l border-blue-100/70 dark:border-slate-700/60 text-slate-700 dark:text-slate-200 disabled:opacity-30 disabled:cursor-default cursor-pointer transition-colors"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* 4. BOTTOM Scroll Control Strip */}
      <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-blue-50/50 dark:bg-slate-900/50 border-t border-blue-100/70 dark:border-slate-700/60 text-[11px] text-slate-700 dark:text-slate-200">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => scrollByOffset(-240, 0)}
            disabled={!canScrollLeft}
            className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded bg-white/80 dark:bg-slate-800 border border-blue-200/70 dark:border-slate-700 hover:bg-white disabled:opacity-35 cursor-pointer"
          >
            <ChevronLeft className="w-3 h-3" />
            <span>ซ้าย</span>
          </button>
          <button
            type="button"
            onClick={() => scrollByOffset(240, 0)}
            disabled={!canScrollRight}
            className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded bg-white/80 dark:bg-slate-800 border border-blue-200/70 dark:border-slate-700 hover:bg-white disabled:opacity-35 cursor-pointer"
          >
            <span>ขวา</span>
            <ChevronRight className="w-3 h-3" />
          </button>
        </div>

        <span className="hidden sm:inline text-slate-600 dark:text-slate-300">
          ลากขอบขวาหัวคอลัมน์เพื่อขยายความกว้าง · ลากขอบล่างแถวเพื่อขยายความสูง
        </span>

        <button
          type="button"
          onClick={() => scrollByOffset(0, 220)}
          disabled={!canScrollDown}
          title="เลื่อนลงด้านล่าง"
          aria-label="เลื่อนตารางลงด้านล่าง"
          className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded bg-white/80 dark:bg-slate-800 border border-blue-200/70 dark:border-slate-700 hover:bg-white disabled:opacity-35 cursor-pointer"
        >
          <span>ลงล่าง</span>
          <ChevronDown className="w-3 h-3" />
        </button>
      </div>

      {/* COLUMN HEADER ACTION & FILTER PORTAL POPUP */}
      {openColMenu &&
        createPortal(
          <div
            ref={colMenuRef}
            style={{
              position: 'fixed',
              top: `${openColMenu.top}px`,
              left: `${openColMenu.left}px`,
            }}
            className="z-[70] w-72 max-w-[92vw] glass-modal rounded-2xl overflow-hidden text-slate-900 dark:text-slate-100 border border-blue-200/80 dark:border-slate-700"
            role="dialog"
            aria-label={`ตัวเลือกคอลัมน์ ${openColMenu.label}`}
          >
            {/* Header */}
            <div className="px-3.5 py-2.5 border-b border-blue-100/70 dark:border-slate-700/60 flex items-center justify-between bg-blue-50/60 dark:bg-slate-800/70">
              <span className="text-xs font-bold truncate pr-2">
                คอลัมน์: {openColMenu.label}
              </span>
              <button
                type="button"
                onClick={() => setOpenColMenu(null)}
                aria-label="ปิดเมนูคอลัมน์"
                className="p-1 rounded-lg text-slate-500 hover:bg-white/70 dark:hover:bg-slate-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Pin (Admin only) & Sort Controls */}
            <div className="p-2.5 space-y-1.5 border-b border-blue-100/70 dark:border-slate-700/60 text-xs">
              {isAdmin ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setAdminPinnedDraft([openColMenu.colKey]);
                      setOpenColMenu(null);
                    }}
                    className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left font-medium cursor-pointer transition-colors ${
                      pinnedColKeys.length === 1 && pinnedColKeys[0] === openColMenu.colKey
                        ? 'bg-gradient-to-r from-blue-700 to-sky-500 text-white'
                        : 'hover:bg-blue-50/80 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Pin className="w-3.5 h-3.5 shrink-0" />
                    <span>ตรึงเฉพาะคอลัมน์นี้</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setAdminPinnedDraft((prev) =>
                        prev.includes(openColMenu.colKey)
                          ? prev.filter((k) => k !== openColMenu.colKey)
                          : [...prev, openColMenu.colKey]
                      );
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left font-medium hover:bg-blue-50/80 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    {pinnedSet.has(openColMenu.colKey) ? (
                      <>
                        <PinOff className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                        <span>ยกเลิกตรึงคอลัมน์นี้</span>
                      </>
                    ) : (
                      <>
                        <Pin className="w-3.5 h-3.5 text-blue-700 dark:text-sky-400 shrink-0" />
                        <span>ปักหมุดคอลัมน์นี้เพิ่ม</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      handleSaveAdminTableDefaults();
                      setOpenColMenu(null);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left font-semibold bg-emerald-50/90 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/80 border border-emerald-200 dark:border-emerald-800 cursor-pointer"
                  >
                    <BookmarkCheck className="w-3.5 h-3.5 shrink-0" />
                    <span>บันทึกเป็นค่าเริ่มต้นสำหรับทุกคน</span>
                  </button>
                </>
              ) : (
                <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-slate-100/90 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                  <Lock className="w-3.5 h-3.5 text-blue-600 dark:text-sky-400 shrink-0" />
                  <span className="text-[11px]">
                    {pinnedSet.has(openColMenu.colKey)
                      ? 'คอลัมน์นี้ถูกตรึงไว้ตามค่าเริ่มต้นของแอดมิน'
                      : 'การตรึงคอลัมน์ถูกจำกัดตามค่าที่แอดมินกำหนด'}
                  </span>
                </div>
              )}

              {/* Current column width quick control */}
              <div className="flex items-center justify-between gap-2 px-2.5 py-1 rounded-lg bg-blue-50/50 dark:bg-slate-800/50 text-[11px]">
                <span className="text-slate-600 dark:text-slate-300">
                  ความกว้าง:{' '}
                  <strong className="font-mono-tabular text-slate-900 dark:text-white">
                    {colWidths[openColMenu.colKey] ??
                      effectiveDefaultWidths[openColMenu.colKey] ??
                      DEFAULT_COL_WIDTH}
                    px
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setColWidths((prev) => ({
                      ...prev,
                      [openColMenu.colKey]:
                        effectiveDefaultWidths[openColMenu.colKey] ?? DEFAULT_COL_WIDTH,
                    }))
                  }
                  className="font-semibold text-blue-700 dark:text-sky-300 hover:underline cursor-pointer"
                >
                  คืนค่าเริ่มต้น
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                <button
                  type="button"
                  onClick={() =>
                    setSortState((prev) =>
                      prev?.colKey === openColMenu.colKey && prev.direction === 'asc'
                        ? null
                        : { colKey: openColMenu.colKey, direction: 'asc' }
                    )
                  }
                  className={`flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg font-semibold border cursor-pointer ${
                    sortState?.colKey === openColMenu.colKey && sortState.direction === 'asc'
                      ? 'bg-gradient-to-r from-blue-700 to-sky-500 text-white border-transparent'
                      : 'glass-subtle hover:bg-white/75 dark:hover:bg-slate-800'
                  }`}
                >
                  <ArrowUpAZ className="w-3.5 h-3.5 shrink-0" />
                  <span>น้อย→มาก (A-Z)</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setSortState((prev) =>
                      prev?.colKey === openColMenu.colKey && prev.direction === 'desc'
                        ? null
                        : { colKey: openColMenu.colKey, direction: 'desc' }
                    )
                  }
                  className={`flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg font-semibold border cursor-pointer ${
                    sortState?.colKey === openColMenu.colKey && sortState.direction === 'desc'
                      ? 'bg-gradient-to-r from-blue-700 to-sky-500 text-white border-transparent'
                      : 'glass-subtle hover:bg-white/75 dark:hover:bg-slate-800'
                  }`}
                >
                  <ArrowDownZA className="w-3.5 h-3.5 shrink-0" />
                  <span>มาก→น้อย (Z-A)</span>
                </button>
              </div>
            </div>

            {/* Unique Value Filter List */}
            <div className="p-2.5 space-y-2 text-xs">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={colMenuSearch}
                  onChange={(e) => setColMenuSearch(e.target.value)}
                  placeholder="ค้นหารายการในคอลัมน์..."
                  className="w-full pl-8 pr-2.5 py-1.5 text-xs border border-blue-200/80 dark:border-slate-700 rounded-lg bg-white/85 dark:bg-slate-900/80 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
                />
              </div>

              <div className="flex items-center justify-between gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={() => handleSelectAllColumnValues(openColMenu.colKey)}
                  className="font-semibold text-blue-700 dark:text-sky-300 hover:underline cursor-pointer"
                >
                  เลือกทั้งหมด
                </button>
                <button
                  type="button"
                  onClick={() => handleClearAllColumnValues(openColMenu.colKey)}
                  className="font-semibold text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
                >
                  ล้างติ๊กทั้งหมด
                </button>
              </div>

              <div className="max-h-48 overflow-y-auto space-y-0.5 pr-1">
                {openColUniqueValues.length === 0 ? (
                  <div className="py-4 text-center text-slate-500 dark:text-slate-400">
                    ไม่พบค่าที่ค้นหา
                  </div>
                ) : (
                  openColUniqueValues.map(([valKey, count]) => {
                    const activeSet = columnFilters[openColMenu.colKey];
                    const isChecked = !activeSet || activeSet.has(valKey);
                    const display = formatFilterLabel(valKey);
                    return (
                      <div
                        key={valKey}
                        className="group/item flex items-center justify-between gap-1.5 px-2 py-1 rounded-lg hover:bg-blue-50/70 dark:hover:bg-slate-800/80"
                      >
                        <label className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() =>
                              handleToggleColumnValueCheckbox(openColMenu.colKey, valKey)
                            }
                            className="accent-blue-600 w-3.5 h-3.5 shrink-0 cursor-pointer"
                          />
                          <span
                            className={`truncate ${
                              valKey === BLANK_KEY
                                ? 'italic text-amber-700 dark:text-amber-300 font-semibold'
                                : 'text-slate-800 dark:text-slate-100'
                            }`}
                            title={display}
                          >
                            {display}
                          </span>
                          <span className="text-[10px] font-mono-tabular text-slate-500 dark:text-slate-400 shrink-0">
                            ({count})
                          </span>
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            handleSelectOnlyColumnValue(openColMenu.colKey, valKey)
                          }
                          className="opacity-0 group-hover/item:opacity-100 focus:opacity-100 text-[10px] font-semibold text-blue-700 dark:text-sky-300 px-1.5 py-0.5 rounded bg-blue-100/70 dark:bg-blue-950/80 cursor-pointer shrink-0 transition-opacity"
                        >
                          เฉพาะนี้
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* FLOATING BOTTOM-RIGHT LIQUID GLASS ACTION POPUP WHEN CHECKBOXES ARE SELECTED */}
      {selectedIds.length > 0 && actions.length > 0 && (
        <div
          role="region"
          aria-label="การดำเนินการสำหรับรายการที่เลือก"
          onMouseDown={() => setIsPopupPressed(true)}
          onMouseUp={() => setIsPopupPressed(false)}
          onMouseLeave={() => setIsPopupPressed(false)}
          onTouchStart={() => setIsPopupPressed(true)}
          onTouchEnd={() => setIsPopupPressed(false)}
          className={`fixed bottom-5 right-5 z-40 max-w-[92vw] glass-action-popup text-slate-900 dark:text-white rounded-2xl px-4 py-3 flex flex-wrap items-center gap-2.5 ${
            isPopupPressed ? 'is-pressed' : ''
          }`}
        >
          <div className="flex items-center gap-2 pr-2 border-r border-blue-200/80 dark:border-slate-700">
            <span className="text-xs font-bold font-mono-tabular text-blue-800 dark:text-sky-300 whitespace-nowrap">
              เลือกแล้ว {selectedIds.length} รายการ
            </span>
            <button
              type="button"
              onClick={() => onSelectionChange([])}
              aria-label="ล้างรายการที่เลือก"
              title="ล้างรายการที่เลือกทั้งหมด"
              className="p-1 rounded-lg hover:bg-blue-100/70 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {actions.map((action) => renderActionButton(action, true))}
          </div>
        </div>
      )}
    </div>
  );
}
