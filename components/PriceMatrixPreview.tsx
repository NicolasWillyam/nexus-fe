"use client";

import { useEffect, useState, useRef, useCallback, useMemo } from "react";
import { apiClient } from "@/lib/api";
import { RefreshCw, Play, Pause, ArrowUpDown, Search, Layers } from "lucide-react";

interface PriceRow {
  date: string;
  [symbol: string]: any;
}

export default function PriceMatrixPreview() {
  const [rawData, setRawData] = useState<PriceRow[]>([]);
  const [symbols, setSymbols] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState<string>("");

  // Cấu hình Polling / Real-time
  const [autoRefresh, setAutoRefresh] = useState<boolean>(true);
  const [intervalSec, setIntervalSec] = useState<number>(5);

  // Bộ lọc & Hiển thị
  const [sortOrder, setSortOrder] = useState<"desc" | "asc">("desc"); // Mặc định 'desc' để ngày MỚI NHẤT lên đầu
  const [rowLimit, setRowLimit] = useState<number>(15);
  const [symbolSearch, setSymbolSearch] = useState<string>("");

  // Lưu giá trị trước đó để nhận diện biến động giá (Visual Highlight)
  const prevDataRef = useRef<Map<string, number>>(new Map());

  // Hàm gọi API lấy dữ liệu Price Matrix
  const loadData = useCallback(async (isSilent = false) => {
    if (!isSilent) {
      setRefreshing(true);
    }
    setError("");

    try {
      const response = await apiClient.get("data-pipeline/cleaned-price-matrix");
      const result = response.data;

      let rows: PriceRow[] = [];
      let extractedSymbols: string[] = [];

      // 1. Trích xuất danh sách dòng dữ liệu (data rows)
      if (Array.isArray(result)) {
        rows = result;
      } else if (Array.isArray(result?.data)) {
        rows = result.data;
      } else if (Array.isArray(result?.rows)) {
        rows = result.rows;
      } else {
        setError("Dữ liệu API không đúng định dạng.");
        return;
      }

      // 2. Trích xuất động tất cả mã cổ phiếu (hỗ trợ kể cả khi thêm 100+ mã mới)
      if (Array.isArray(result?.symbols) && result.symbols.length > 0) {
        extractedSymbols = result.symbols;
      } else if (rows.length > 0) {
        const symbolSet = new Set<string>();
        rows.forEach((r) => {
          Object.keys(r).forEach((k) => {
            if (k !== "date" && k !== "id" && k !== "_id") {
              symbolSet.add(k);
            }
          });
        });
        extractedSymbols = Array.from(symbolSet);
      }

      setRawData(rows);
      setSymbols(extractedSymbols);
      setLastUpdated(new Date().toLocaleTimeString("vi-VN"));
    } catch (err) {
      console.error("Lỗi API Price Matrix:", err);
      setError("Không thể tải dữ liệu price matrix.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // 1. Tải dữ liệu ban đầu
  useEffect(() => {
    loadData();
  }, [loadData]);

  // 2. Cơ chế Polling thời gian thực
  useEffect(() => {
    if (!autoRefresh || intervalSec <= 0) return;

    const timer = setInterval(() => {
      loadData(true);
    }, intervalSec * 1000);

    return () => clearInterval(timer);
  }, [autoRefresh, intervalSec, loadData]);

  // Xử lý dữ liệu hiển thị: Sắp xếp theo ngày MỚI NHẤT và giới hạn dòng
  const displayData = useMemo(() => {
    if (!rawData.length) return [];

    const sorted = [...rawData].sort((a, b) => {
      const dateA = new Date(a.date).getTime();
      const dateB = new Date(b.date).getTime();
      return sortOrder === "desc" ? dateB - dateA : dateA - dateB;
    });

    return sorted.slice(0, rowLimit);
  }, [rawData, sortOrder, rowLimit]);

  // Lọc danh sách cột mã cổ phiếu theo từ khóa tìm kiếm (hữu ích khi có 100+ mã)
  const filteredSymbols = useMemo(() => {
    if (!symbolSearch.trim()) return symbols;
    const term = symbolSearch.trim().toUpperCase();
    return symbols.filter((s) => s.toUpperCase().includes(term));
  }, [symbols, symbolSearch]);

  // Render ô giá trị kèm hiệu ứng so sánh biến động
  const renderPriceCell = (symbol: string, row: PriceRow, rowIndex: number) => {
    const rawVal = row[symbol];
    if (rawVal === undefined || rawVal === null || isNaN(Number(rawVal))) {
      return <span className="text-gray-400">-</span>;
    }

    const val = Number(rawVal);
    const key = `${row.date}-${symbol}-${rowIndex}`;
    const prevVal = prevDataRef.current.get(key);

    let changeClass = "text-gray-900 dark:text-gray-100";
    if (prevVal !== undefined && prevVal !== val) {
      changeClass =
        val > prevVal
          ? "text-emerald-600 font-bold transition-colors duration-500"
          : "text-rose-600 font-bold transition-colors duration-500";
    }

    prevDataRef.current.set(key, val);

    return <span className={changeClass}>{val.toFixed(2)}</span>;
  };

  if (loading) {
    return (
      <div className="rounded-xl border bg-card p-6 shadow-sm">
        <h2 className="text-xl font-semibold">Price Matrix Preview</h2>
        <div className="mt-6 flex items-center gap-3 text-muted-foreground">
          <RefreshCw className="h-5 w-5 animate-spin" />
          <span>Đang tải dữ liệu ban đầu từ API...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 rounded-xl border bg-card p-6 shadow-sm">
      {/* Header & Thanh điều khiển Real-time */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b pb-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-semibold">Price Matrix Preview</h2>
            {autoRefresh ? (
              <span className="flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-400">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500"></span>
                </span>
                LIVE ({intervalSec}s)
              </span>
            ) : (
              <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-600 dark:bg-gray-800 dark:text-gray-400">
                PAUSED
              </span>
            )}

            <span className="flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
              <Layers className="h-3 w-3" />
              {symbols.length} mã cổ phiếu
            </span>
          </div>

          <p className="mt-1 text-xs text-muted-foreground">
            {lastUpdated ? `Cập nhật lần cuối: ${lastUpdated}` : "Chưa cập nhật"} • Hiển thị:{" "}
            <span className="font-semibold text-foreground">
              {sortOrder === "desc" ? "Ngày mới nhất lên đầu" : "Ngày cũ nhất lên đầu"}
            </span>
          </p>
        </div>

        {/* Thanh công cụ tương tác */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Nút đảo chiều sắp xếp ngày */}
          <button
            type="button"
            onClick={() => setSortOrder(sortOrder === "desc" ? "asc" : "desc")}
            className="flex items-center gap-1.5 rounded-md border bg-background px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted transition-colors"
            title="Đổi thứ tự ngày tháng"
          >
            <ArrowUpDown className="h-3.5 w-3.5 text-blue-600" />
            <span>{sortOrder === "desc" ? "Mới nhất trước" : "Cũ nhất trước"}</span>
          </button>

          {/* Chọn số lượng dòng hiển thị */}
          <select
            value={rowLimit}
            onChange={(e) => setRowLimit(Number(e.target.value))}
            className="rounded-md border bg-background px-2.5 py-1.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            title="Số dòng preview"
          >
            <option value={15}>15 dòng</option>
            <option value={30}>30 dòng</option>
            <option value={50}>50 dòng</option>
            <option value={100}>100 dòng</option>
          </select>

          {/* Nút bật/tắt Auto-refresh */}
          <button
            type="button"
            onClick={() => setAutoRefresh(!autoRefresh)}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium border transition-colors ${
              autoRefresh
                ? "bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900"
                : "bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900"
            }`}
          >
            {autoRefresh ? (
              <>
                <Pause className="h-3.5 w-3.5" /> Tạm dừng
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" /> Bật Real-time
              </>
            )}
          </button>

          {/* Chọn chu kỳ làm mới */}
          <select
            value={intervalSec}
            onChange={(e) => setIntervalSec(Number(e.target.value))}
            className="rounded-md border bg-background px-2.5 py-1.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            disabled={!autoRefresh}
            title="Chu kỳ làm mới"
          >
            <option value={3}>3 giây</option>
            <option value={5}>5 giây</option>
            <option value={10}>10 giây</option>
            <option value={30}>30 giây</option>
          </select>

          {/* Nút làm mới thủ công */}
          <button
            type="button"
            onClick={() => loadData(false)}
            disabled={refreshing}
            className="flex items-center gap-1.5 rounded-md border bg-background px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted transition-colors disabled:opacity-50"
            title="Lấy dữ liệu mới ngay"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshing ? "animate-spin text-primary" : ""}`}
            />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      {/* Thanh tìm kiếm mã cổ phiếu khi có nhiều mã (100+ mã) */}
      <div className="flex items-center justify-between gap-3 bg-muted/30 p-2.5 rounded-lg border">
        <div className="relative flex-1 max-w-xs">
          <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
          <input
            type="text"
            placeholder="Tìm mã cổ phiếu (ví dụ: NVDA, AAPL)..."
            value={symbolSearch}
            onChange={(e) => setSymbolSearch(e.target.value)}
            className="w-full rounded-md border bg-background pl-8 pr-3 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>
        <div className="text-xs text-muted-foreground">
          Đang hiển thị: <span className="font-semibold text-foreground">{filteredSymbols.length}</span> / {symbols.length} mã
        </div>
      </div>

      {/* Thông báo lỗi nếu có */}
      {error && (
        <div className="rounded-md bg-destructive/10 p-3 text-xs text-destructive">
          {error}
        </div>
      )}

      {/* Bảng dữ liệu tự động thích ứng với bất kỳ số lượng mã cổ phiếu nào */}
      <div className="overflow-x-auto rounded-lg border max-h-[600px]">
        <table className="w-full border-collapse text-sm">
          <thead className="sticky top-0 bg-muted/90 backdrop-blur z-20">
            <tr className="border-b font-medium">
              {/* Cột Date được cố định (sticky) khi cuộn ngang qua nhiều mã cổ phiếu */}
              <th className="sticky left-0 bg-muted/95 z-30 px-4 py-3 text-left min-w-[130px] border-r shadow-[1px_0_3px_rgba(0,0,0,0.05)]">
                Date
              </th>
              {filteredSymbols.map((sym) => (
                <th key={sym} className="px-4 py-3 text-right min-w-[100px] whitespace-nowrap">
                  {sym}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {displayData.map((row, index) => {
              const isFirstRow = index === 0;
              return (
                <tr
                  key={`${row.date}-${index}`}
                  className={`border-b transition-colors hover:bg-muted/40 ${
                    isFirstRow && sortOrder === "desc"
                      ? "bg-blue-50/50 dark:bg-blue-950/20"
                      : ""
                  }`}
                >
                  <td className="sticky left-0 bg-background z-10 px-4 py-2.5 font-mono text-xs border-r flex items-center gap-1.5 shadow-[1px_0_3px_rgba(0,0,0,0.05)]">
                    <span>{row.date}</span>
                    {isFirstRow && sortOrder === "desc" && (
                      <span className="rounded bg-blue-100 px-1 py-0.2 text-[10px] font-semibold text-blue-700 dark:bg-blue-900/60 dark:text-blue-300">
                        Mới nhất
                      </span>
                    )}
                  </td>
                  {filteredSymbols.map((sym) => (
                    <td key={sym} className="px-4 py-2.5 text-right font-mono text-xs whitespace-nowrap">
                      {renderPriceCell(sym, row, index)}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {displayData.length === 0 && !error && (
        <p className="mt-4 text-center text-sm text-muted-foreground">
          Không có dữ liệu hiển thị.
        </p>
      )}
    </div>
  );
}
