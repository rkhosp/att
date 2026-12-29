import { useEffect, useRef, useState } from 'react';
import {
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  Image as ImageIcon,
  Square,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { A4ReportSpec, RenderedA4Page, renderA4ReportPages } from '../utils/a4ExportEngine';
import { downloadBlobFile } from '../utils/formatters';

interface A4ImagePreviewModalProps {
  open: boolean;
  format: 'png' | 'jpeg';
  spec: A4ReportSpec;
  filenamePrefix: string;
  onClose: () => void;
  onDownloaded: (count: number, formatLabel: string) => void;
}

export function A4ImagePreviewModal({
  open,
  format,
  spec,
  filenamePrefix,
  onClose,
  onDownloaded,
}: A4ImagePreviewModalProps) {
  const [pages, setPages] = useState<RenderedA4Page[]>([]);
  const [selectedPages, setSelectedPages] = useState<number[]>([]);
  const [loading, setLoading] = useState(false);
  const [zoomPercent, setZoomPercent] = useState(100);

  const viewportRef = useRef<HTMLDivElement>(null);
  const topScrollRef = useRef<HTMLDivElement>(null);
  const syncingRef = useRef(false);
  const [scrollWidth, setScrollWidth] = useState(900);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [canScrollUp, setCanScrollUp] = useState(false);
  const [canScrollDown, setCanScrollDown] = useState(false);

  const updateScrollIndicators = () => {
    const el = viewportRef.current;
    if (!el) return;
    setScrollWidth(el.scrollWidth);
    setCanScrollLeft(el.scrollLeft > 2);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
    setCanScrollUp(el.scrollTop > 2);
    setCanScrollDown(el.scrollTop + el.clientHeight < el.scrollHeight - 2);
  };

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    setZoomPercent(100);
    renderA4ReportPages(spec, format).then((rendered) => {
      if (!active) return;
      setPages(rendered);
      setSelectedPages(rendered.map((p) => p.pageNumber));
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [open, format, spec]);

  useEffect(() => {
    if (!open) return;
    const t = window.requestAnimationFrame(updateScrollIndicators);
    return () => window.cancelAnimationFrame(t);
  }, [open, loading, zoomPercent, pages]);

  if (!open) return null;

  const formatUpper = format === 'png' ? 'PNG' : 'JPG';
  const ext = format === 'png' ? 'png' : 'jpg';
  const allSelected = pages.length > 0 && selectedPages.length === pages.length;

  const togglePage = (pageNum: number) => {
    setSelectedPages((prev) =>
      prev.includes(pageNum)
        ? prev.filter((p) => p !== pageNum)
        : [...prev, pageNum].sort((a, b) => a - b)
    );
  };

  const handleToggleAll = () => {
    if (allSelected) {
      setSelectedPages([]);
    } else {
      setSelectedPages(pages.map((p) => p.pageNumber));
    }
  };

  const handleDownloadSelected = async () => {
    const targets = pages.filter((p) => selectedPages.includes(p.pageNumber));
    for (const p of targets) {
      const res = await fetch(p.dataUrl);
      const blob = await res.blob();
      const suffix = pages.length > 1 ? `_page_${p.pageNumber}` : '';
      downloadBlobFile(blob, `${filenamePrefix}${suffix}.${ext}`);
    }
    onDownloaded(targets.length, formatUpper);
    onClose();
  };

  const scrollByOffset = (dx: number, dy: number) => {
    viewportRef.current?.scrollBy({ left: dx, top: dy, behavior: 'smooth' });
  };

  const handleMainScroll = () => {
    const el = viewportRef.current;
    const topEl = topScrollRef.current;
    if (!el) return;
    if (!syncingRef.current && topEl) {
      syncingRef.current = true;
      topEl.scrollLeft = el.scrollLeft;
      window.requestAnimationFrame(() => {
        syncingRef.current = false;
      });
    }
    updateScrollIndicators();
  };

  const handleTopScroll = () => {
    const el = viewportRef.current;
    const topEl = topScrollRef.current;
    if (!el || !topEl) return;
    if (!syncingRef.current) {
      syncingRef.current = true;
      el.scrollLeft = topEl.scrollLeft;
      window.requestAnimationFrame(() => {
        syncingRef.current = false;
      });
    }
    updateScrollIndicators();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="a4-image-modal-title"
    >
      <div className="glass-modal rounded-2xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden text-slate-900 dark:text-slate-100">
        {/* Header with Zoom & Actions */}
        <div className="px-5 py-3.5 border-b border-blue-100/70 dark:border-slate-700/60 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-sky-500 text-white flex items-center justify-center shrink-0 shadow-sm">
              <ImageIcon className="w-5 h-5" />
            </div>
            <div>
              <h3 id="a4-image-modal-title" className="text-base font-bold text-slate-900 dark:text-white">
                ตัวอย่างหน้ากระดาษ A4 และเลือกหน้าส่งออก ({formatUpper})
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 tabular-nums">
                ขนาด A4 ({spec.orientation === 'landscape' ? 'แนวนอน' : 'แนวตั้ง'}) · ทั้งหมด{' '}
                {pages.length} หน้า · เลือกแล้ว {selectedPages.length} หน้า
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Zoom Controls */}
            <div
              className="inline-flex items-center glass-subtle rounded-xl overflow-hidden"
              role="group"
              aria-label="ซูมตัวอย่างเอกสาร"
            >
              <button
                type="button"
                onClick={() => setZoomPercent((z) => Math.max(50, z - 25))}
                disabled={zoomPercent <= 50}
                title="ซูมออก"
                aria-label="ซูมออก"
                className="px-2.5 py-1.5 text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-white/75 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setZoomPercent(100)}
                title="รีเซ็ตซูมเป็น 100%"
                className="px-2.5 py-1.5 text-xs font-mono-tabular font-semibold border-x border-blue-200/70 dark:border-slate-700 cursor-pointer"
              >
                {zoomPercent}%
              </button>
              <button
                type="button"
                onClick={() => setZoomPercent((z) => Math.min(250, z + 25))}
                disabled={zoomPercent >= 250}
                title="ซูมเข้า"
                aria-label="ซูมเข้า"
                className="px-2.5 py-1.5 text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-white/75 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={handleToggleAll}
              disabled={loading || pages.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 glass-subtle hover:bg-white/80 dark:hover:bg-slate-800 rounded-xl cursor-pointer"
            >
              {allSelected ? (
                <CheckSquare className="w-3.5 h-3.5 text-blue-700 dark:text-sky-400" />
              ) : (
                <Square className="w-3.5 h-3.5 text-slate-500" />
              )}
              <span>{allSelected ? 'ยกเลิกเลือกทุกหน้า' : `เลือกทุกหน้า (${pages.length})`}</span>
            </button>

            <button
              type="button"
              disabled={loading || selectedPages.length === 0}
              onClick={handleDownloadSelected}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-blue-700 to-sky-500 hover:from-blue-800 hover:to-sky-600 disabled:opacity-45 rounded-xl shadow-sm cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>
                ดาวน์โหลด {formatUpper} ({selectedPages.length} หน้า)
              </span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="ปิดหน้าต่าง"
              className="p-1.5 rounded-lg text-slate-500 hover:bg-white/70 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* 1. Top Horizontal Scrollbar + Scroll Up */}
        <div className="flex items-center gap-1 px-2 py-1 bg-blue-50/60 dark:bg-slate-900/60 border-b border-blue-100/70 dark:border-slate-700/60">
          <button
            type="button"
            onClick={() => scrollByOffset(-240, 0)}
            disabled={!canScrollLeft}
            aria-label="เลื่อนซ้าย"
            className="p-1 rounded hover:bg-white/80 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <div
            ref={topScrollRef}
            onScroll={handleTopScroll}
            className="flex-1 overflow-x-auto overflow-y-hidden h-3.5"
          >
            <div style={{ width: scrollWidth, height: 1 }} />
          </div>
          <button
            type="button"
            onClick={() => scrollByOffset(240, 0)}
            disabled={!canScrollRight}
            aria-label="เลื่อนขวา"
            className="p-1 rounded hover:bg-white/80 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => scrollByOffset(0, -240)}
            disabled={!canScrollUp}
            aria-label="เลื่อนขึ้น"
            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[11px] rounded bg-white/80 dark:bg-slate-800 border border-blue-200/70 dark:border-slate-700 disabled:opacity-35 cursor-pointer"
          >
            <ChevronUp className="w-3 h-3" />
            <span>ขึ้น</span>
          </button>
        </div>

        {/* 2 & 3. Left/Right Scroll Arrows + 4-way Scrollable Viewport */}
        <div className="relative flex-1 min-h-0 flex items-stretch">
          <button
            type="button"
            onClick={() => scrollByOffset(-240, 0)}
            disabled={!canScrollLeft}
            aria-label="เลื่อนซ้าย"
            className="w-6 shrink-0 flex items-center justify-center bg-white/40 dark:bg-slate-900/40 hover:bg-blue-50 dark:hover:bg-slate-800 border-r border-blue-100/70 dark:border-slate-700/60 disabled:opacity-30 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <div
            ref={viewportRef}
            onScroll={handleMainScroll}
            className="p-5 overflow-auto flex-1 bg-blue-50/40 dark:bg-slate-950/45"
          >
            {loading ? (
              <div className="py-16 text-center text-sm text-slate-600 dark:text-slate-300">
                กำลังจัดหน้ากระดาษ A4 และเรนเดอร์รูปภาพตัวอย่าง...
              </div>
            ) : pages.length === 0 ? (
              <div className="py-16 text-center text-sm text-slate-500 dark:text-slate-400">
                ไม่มีข้อมูลสำหรับสร้างหน้าตัวอย่าง
              </div>
            ) : (
              <div
                style={{ width: `${zoomPercent}%`, minWidth: '100%' }}
                className={`grid gap-5 origin-top-left ${
                  zoomPercent > 125
                    ? 'grid-cols-1 md:grid-cols-2'
                    : spec.orientation === 'landscape'
                      ? 'grid-cols-1 md:grid-cols-2'
                      : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
                }`}
              >
                {pages.map((p) => {
                  const isChecked = selectedPages.includes(p.pageNumber);
                  return (
                    <div
                      key={p.pageNumber}
                      onClick={() => togglePage(p.pageNumber)}
                      className={`rounded-2xl border-2 bg-white/90 dark:bg-slate-900/90 overflow-hidden cursor-pointer transition-all ${
                        isChecked
                          ? 'border-blue-600 ring-2 ring-blue-600/20 shadow-md'
                          : 'border-slate-200 dark:border-slate-700 hover:border-blue-300 opacity-85'
                      }`}
                    >
                      <div className="px-3.5 py-2.5 bg-blue-50/80 dark:bg-slate-800/80 border-b border-blue-100 dark:border-slate-700 flex items-center justify-between">
                        <label
                          className="inline-flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white cursor-pointer"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => togglePage(p.pageNumber)}
                            className="accent-blue-600 w-4 h-4"
                          />
                          <span>
                            หน้า {p.pageNumber} / {pages.length}
                          </span>
                        </label>
                        <span className="text-[11px] font-mono-tabular text-slate-600 dark:text-slate-300">
                          A4 แนวตั้ง · {formatUpper}
                        </span>
                      </div>
                      <div className="p-3 bg-slate-200/60 dark:bg-slate-950/60 flex items-center justify-center">
                        <img
                          src={p.dataUrl}
                          alt={`ตัวอย่างหน้า A4 ที่ ${p.pageNumber}`}
                          className="w-full h-auto border border-slate-300 bg-white shadow-xs"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => scrollByOffset(240, 0)}
            disabled={!canScrollRight}
            aria-label="เลื่อนขวา"
            className="w-6 shrink-0 flex items-center justify-center bg-white/40 dark:bg-slate-900/40 hover:bg-blue-50 dark:hover:bg-slate-800 border-l border-blue-100/70 dark:border-slate-700/60 disabled:opacity-30 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* 4. Bottom Scroll Control Strip */}
        <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-blue-50/60 dark:bg-slate-900/60 border-t border-blue-100/70 dark:border-slate-700/60 text-[11px]">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => scrollByOffset(-240, 0)}
              disabled={!canScrollLeft}
              className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded bg-white/80 dark:bg-slate-800 border border-blue-200/70 dark:border-slate-700 disabled:opacity-35 cursor-pointer"
            >
              <ChevronLeft className="w-3 h-3" />
              <span>ซ้าย</span>
            </button>
            <button
              type="button"
              onClick={() => scrollByOffset(240, 0)}
              disabled={!canScrollRight}
              className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded bg-white/80 dark:bg-slate-800 border border-blue-200/70 dark:border-slate-700 disabled:opacity-35 cursor-pointer"
            >
              <span>ขวา</span>
              <ChevronRight className="w-3 h-3" />
            </button>
          </div>
          <span className="hidden sm:inline text-slate-600 dark:text-slate-300">
            ซูม {zoomPercent}% · เลื่อนดูตัวอย่างได้ทั้ง 4 ด้าน
          </span>
          <button
            type="button"
            onClick={() => scrollByOffset(0, 240)}
            disabled={!canScrollDown}
            className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded bg-white/80 dark:bg-slate-800 border border-blue-200/70 dark:border-slate-700 disabled:opacity-35 cursor-pointer"
          >
            <span>ลงล่าง</span>
            <ChevronDown className="w-3 h-3" />
          </button>
        </div>
      </div>
    </div>
  );
}
