"use client";

import { useEffect, useState, useRef, useCallback, useMemo } from "react";
import { apiClient } from "@/lib/api";
import {
  RefreshCw,
  Play,
  Pause,
  ArrowUpDown,
  Search,
  Layers,
  TrendingUp,
  TrendingDown,
  Plus,
  Check,
  X,
  Sparkles,
  Info,
  Bot,
} from "lucide-react";
import StockAIExplanationPanel from "./StockAIExplanationPanel";

interface PriceRow {
  date: string;
  [symbol: string]: number | string | undefined;
}

export interface StockQuote {
  id: number;
  symbol: string;
  company_name: string;
  market?: string;
  industry?: string;
  current_price: number;
  change_amount: number;
  change_percent: number;
}

export default function PriceMatrixPreview() {
  const [rawData, setRawData] = useState<PriceRow[]>([]);
  const [symbols, setSymbols] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState<string>("");

  // Danh sách toàn bộ mã cổ phiếu trong hệ thống (100 mã từ GET /stocks)
  const [allStocks, setAllStocks] = useState<StockQuote[]>([]);
  const [selectedQuote, setSelectedQuote] = useState<StockQuote | null>(null);
  const [showSearchDropdown, setShowSearchDropdown] = useState(false);
  const [showAIExplain, setShowAIExplain] = useState(false);
  const searchContainerRef = useRef<HTMLDivElement>(null);

  // Danh sách mã đang được chọn đưa vào bảng ma trận
  const [activeSymbols, setActiveSymbols] = useState<string[]>([
    "AAPL",
    "MSFT",
    "NVDA",
    "AMZN",
    "GOOGL",
  ]);

  // Cấu hình Polling / Real-time
  const [autoRefresh, setAutoRefresh] = useState<boolean>(true);
  const [intervalSec, setIntervalSec] = useState<number>(5);

  // Bộ lọc & Hiển thị
  const [sortOrder, setSortOrder] = useState<"desc" | "asc">("desc");
  const [rowLimit, setRowLimit] = useState<number>(15);
  const [symbolSearch, setSymbolSearch] = useState<string>("");

  // Lưu biến động giá trong State để hiển thị màu và tránh đọc/ghi ref khi render (sửa BUG2-46)
  const [priceChanges, setPriceChanges] = useState<Record<string, "up" | "down">>({});
  const prevDataRef = useRef<Map<string, number>>(new Map());

  // 1. Tải danh sách toàn bộ 100 mã cổ phiếu từ backend (GET /api/v1/stocks)
  useEffect(() => {
    let isMounted = true;
    const fetchStocks = async () => {
      try {
        const response = await apiClient.get("stocks");
        if (isMounted && Array.isArray(response.data)) {
          setAllStocks(response.data);
        }
      } catch (err) {
        console.warn("Chưa thể tải danh sách tổng 100 cổ phiếu:", err);
      }
    };
    fetchStocks();
    return () => {
      isMounted = false;
    };
  }, []);

  // Đóng dropdown tìm kiếm khi click ra ngoài
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(e.target as Node)
      ) {
        setShowSearchDropdown(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  // 2. Hàm gọi API lấy dữ liệu Price Matrix
  const loadData = useCallback(
    async (isSilent = false, overrideSymbols?: string[]) => {
      if (!isSilent) {
        setRefreshing(true);
      }
      setError("");

      const targetList = overrideSymbols || activeSymbols;

      try {
        // Xây dựng query string chuẩn cho FastAPI: ?symbols=AAPL&symbols=MSFT...
        const queryString = targetList
          .map((s) => `symbols=${encodeURIComponent(s)}`)
          .join("&");
        const url = `data-pipeline/cleaned-price-matrix?${queryString}`;

        const response = await apiClient.get(url);
        const result = response.data;

        let rows: PriceRow[] = [];
        let extractedSymbols: string[] = [];

        // Trích xuất danh sách dòng dữ liệu (data rows)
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

        // Trích xuất động tất cả mã cổ phiếu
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

        // So sánh biến động giá ngoài quá trình render (fix BUG2-46: dùng khóa date-sym đồng nhất)
        const newChanges: Record<string, "up" | "down"> = {};
        const prevMap = prevDataRef.current;

        rows.forEach((row) => {
          extractedSymbols.forEach((sym) => {
            const rawVal = row[sym];
            if (rawVal !== undefined && rawVal !== null) {
              const val = Number(rawVal);
              if (!isNaN(val)) {
                const key = `${row.date}-${sym}`;
                const prevVal = prevMap.get(key);
                if (prevVal !== undefined && prevVal !== val) {
                  newChanges[key] = val > prevVal ? "up" : "down";
                }
                prevMap.set(key, val);
              }
            }
          });
        });

        if (Object.keys(newChanges).length > 0) {
          setPriceChanges(newChanges);
        }

        setRawData(rows);
        setSymbols(extractedSymbols);
        if (overrideSymbols) {
          setActiveSymbols(overrideSymbols);
        }
        setLastUpdated(new Date().toLocaleTimeString("vi-VN"));
      } catch (err) {
        console.error("Lỗi API Price Matrix:", err);
        setError("Không thể tải dữ liệu price matrix. Vui lòng kiểm tra lại dịch vụ Backend.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [activeSymbols]
  );

  // Tải dữ liệu ban đầu an toàn
  useEffect(() => {
    let isMounted = true;
    const initData = async () => {
      try {
        const queryParam = ["AAPL", "MSFT", "NVDA", "AMZN", "GOOGL"]
          .map((s) => `symbols=${encodeURIComponent(s)}`)
          .join("&");
        const response = await apiClient.get(`data-pipeline/cleaned-price-matrix?${queryParam}`);
        if (!isMounted) return;
        const result = response.data;

        let rows: PriceRow[] = [];
        let extractedSymbols: string[] = [];

        if (Array.isArray(result)) {
          rows = result;
        } else if (Array.isArray(result?.data)) {
          rows = result.data;
        } else if (Array.isArray(result?.rows)) {
          rows = result.rows;
        }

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

        const prevMap = prevDataRef.current;
        rows.forEach((row) => {
          extractedSymbols.forEach((sym) => {
            const rawVal = row[sym];
            if (rawVal !== undefined && rawVal !== null) {
              const val = Number(rawVal);
              if (!isNaN(val)) {
                prevMap.set(`${row.date}-${sym}`, val);
              }
            }
          });
        });

        setRawData(rows);
        setSymbols(extractedSymbols);
        setLastUpdated(new Date().toLocaleTimeString("vi-VN"));
      } catch (err) {
        if (!isMounted) return;
        console.error("Lỗi tải Price Matrix ban đầu:", err);
        setError("Không thể tải dữ liệu price matrix.");
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    initData();

    return () => {
      isMounted = false;
    };
  }, []);

  // Cơ chế Polling thời gian thực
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

  // Lọc danh sách cột mã cổ phiếu theo từ khóa tìm kiếm
  const filteredSymbols = useMemo(() => {
    if (!symbolSearch.trim()) return symbols;
    const term = symbolSearch.trim().toUpperCase();
    return symbols.filter((s) => s.toUpperCase().includes(term));
  }, [symbols, symbolSearch]);

  // Danh sách các mã gợi ý từ kho 100 mã khi người dùng gõ tìm kiếm
  const matchedStockQuotes = useMemo(() => {
    if (!symbolSearch.trim()) return [];
    const term = symbolSearch.trim().toUpperCase();
    return allStocks
      .filter(
        (s) =>
          s.symbol.toUpperCase().includes(term) ||
          s.company_name?.toUpperCase().includes(term)
      )
      .slice(0, 6);
  }, [allStocks, symbolSearch]);

  // Thêm một mã vào bảng ma trận giá
  const handleAddSymbolToMatrix = useCallback(
    (newSymbol: string) => {
      if (symbols.includes(newSymbol)) return;
      const updated = [...symbols, newSymbol];
      setActiveSymbols(updated);
      loadData(false, updated);
      // Giữ lại thẻ thông tin để người dùng thấy rõ
      const found = allStocks.find((s) => s.symbol === newSymbol);
      if (found) {
        setSelectedQuote(found);
      }
    },
    [symbols, allStocks, loadData]
  );

  // Chọn bộ danh mục có sẵn (Preset)
  const handleSelectPreset = useCallback(
    (presetSymbols: string[]) => {
      setActiveSymbols(presetSymbols);
      loadData(false, presetSymbols);
      setSymbolSearch("");
      setSelectedQuote(null);
    },
    [loadData]
  );

  // Tải toàn bộ mã có lịch sử trong hệ thống (khoảng 56 mã)
  const handleLoadAllAvailable = useCallback(() => {
    if (allStocks.length === 0) return;
    const allSymbols = allStocks.map((s) => s.symbol);
    handleSelectPreset(allSymbols);
  }, [allStocks, handleSelectPreset]);

  // Render ô giá trị (sử dụng khóa date-symbol đồng nhất)
  const renderPriceCell = (symbol: string, row: PriceRow) => {
    const rawVal = row[symbol];
    if (rawVal === undefined || rawVal === null || isNaN(Number(rawVal))) {
      return <span className="text-gray-400">-</span>;
    }

    const val = Number(rawVal);
    const key = `${row.date}-${symbol}`;
    const trend = priceChanges[key];

    let colorClass = "text-foreground";
    if (trend === "up") {
      colorClass = "text-emerald-600 font-semibold bg-emerald-50 dark:bg-emerald-950/40 rounded px-1";
    } else if (trend === "down") {
      colorClass = "text-rose-600 font-semibold bg-rose-50 dark:bg-rose-950/40 rounded px-1";
    }

    return (
      <span className={`transition-colors duration-500 ${colorClass}`}>
        ${val.toFixed(2)}
      </span>
    );
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center rounded-lg border bg-card p-6 shadow-sm">
        <div className="flex flex-col items-center gap-3">
          <RefreshCw className="h-7 w-7 animate-spin text-primary" />
          <p className="text-sm font-medium text-muted-foreground">
            Đang tải dữ liệu ma trận giá cổ phiếu...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 rounded-lg border bg-card p-5 shadow-sm">
      {/* Header Điều khiển */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b pb-4">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-lg font-bold text-foreground">
              Price Matrix Preview
            </h3>
            <span
              className={`flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                autoRefresh
                  ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300 animate-pulse"
                  : "bg-muted text-muted-foreground"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  autoRefresh ? "bg-emerald-500" : "bg-muted-foreground"
                }`}
              />
              {autoRefresh ? `LIVE (${intervalSec}s)` : "PAUSED"}
            </span>

            <span className="flex items-center gap-1 rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-medium text-blue-700 dark:bg-blue-900/40 dark:text-blue-300">
              <Layers className="h-3 w-3" />
              {symbols.length} mã trên ma trận
            </span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {lastUpdated ? `Cập nhật lần cuối: ${lastUpdated}` : "Đang chờ cập nhật..."}{" "}
            • Hiển thị:{" "}
            <span className="font-medium text-foreground">
              {sortOrder === "desc" ? "Ngày mới nhất lên đầu" : "Ngày cũ nhất lên đầu"}
            </span>
          </p>
        </div>

        {/* Thanh công cụ hành động */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Nút đảo chiều sắp xếp Ngày */}
          <button
            type="button"
            onClick={() => setSortOrder(sortOrder === "desc" ? "asc" : "desc")}
            className="flex items-center gap-1.5 rounded-md border bg-background px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted transition-colors"
            title="Đảo chiều sắp xếp ngày"
          >
            <ArrowUpDown className="h-3.5 w-3.5 text-muted-foreground" />
            <span>{sortOrder === "desc" ? "Mới nhất trước" : "Cũ nhất trước"}</span>
          </button>

          {/* Chọn số dòng hiển thị */}
          <select
            id="row-limit-select"
            name="rowLimit"
            value={rowLimit}
            onChange={(e) => setRowLimit(Number(e.target.value))}
            className="rounded-md border bg-background px-2.5 py-1.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            title="Số dòng hiển thị"
          >
            <option value={15}>15 dòng</option>
            <option value={30}>30 dòng</option>
            <option value={50}>50 dòng</option>
            <option value={252}>Tất cả (252 dòng)</option>
          </select>

          {/* Nút tạm dừng / Tiếp tục Live */}
          <button
            type="button"
            onClick={() => setAutoRefresh(!autoRefresh)}
            className={`flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
              autoRefresh
                ? "bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100 dark:bg-amber-950/40 dark:border-amber-900/60 dark:text-amber-300"
                : "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:border-emerald-900/60 dark:text-emerald-300"
            }`}
            title={autoRefresh ? "Tạm dừng cập nhật tự động" : "Bật cập nhật tự động"}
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
            id="interval-select"
            name="intervalSec"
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

      {/* Dải nút chọn nhanh Preset */}
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <span className="text-muted-foreground mr-1 flex items-center gap-1">
          <Sparkles className="h-3 w-3 text-amber-500" /> Nhóm mã nhanh:
        </span>
        <button
          type="button"
          onClick={() => handleSelectPreset(["AAPL", "MSFT", "NVDA", "AMZN", "GOOGL"])}
          className="rounded-md border bg-background px-2.5 py-1 text-xs hover:bg-muted transition-colors"
        >
          Big Tech (5 mã)
        </button>
        <button
          type="button"
          onClick={() => handleSelectPreset(["TSLA", "META", "AMD", "NVDA", "AMZN"])}
          className="rounded-md border bg-background px-2.5 py-1 text-xs hover:bg-muted transition-colors"
        >
          Tăng trưởng cao
        </button>
        <button
          type="button"
          onClick={() => handleSelectPreset(["JNJ", "KO", "PEP", "COST", "WMT"])}
          className="rounded-md border bg-background px-2.5 py-1 text-xs hover:bg-muted transition-colors"
        >
          An toàn & Cổ tức
        </button>
        <button
          type="button"
          onClick={handleLoadAllAvailable}
          className="rounded-md border border-primary/30 bg-primary/5 px-2.5 py-1 text-xs font-medium text-primary hover:bg-primary/10 transition-colors"
        >
          Tải toàn bộ mã khả dụng ({allStocks.length || 56} mã)
        </button>
      </div>

      {/* Thanh tìm kiếm mã cổ phiếu & gợi ý dropdown */}
      <div className="relative" ref={searchContainerRef}>
        <div className="flex flex-wrap items-center justify-between gap-3 bg-muted/30 p-2.5 rounded-lg border">
          <div className="relative flex-1 min-w-[280px] max-w-md">
            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
            <input
              id="symbol-search"
              name="symbolSearch"
              type="text"
              placeholder="Tìm kiếm bất kỳ mã nào trong 100 mã (ví dụ: DIS, JPM, TSLA, AAPL)..."
              value={symbolSearch}
              onChange={(e) => {
                setSymbolSearch(e.target.value);
                setShowSearchDropdown(true);
              }}
              onFocus={() => {
                if (symbolSearch.trim()) setShowSearchDropdown(true);
              }}
              className="w-full rounded-md border bg-background pl-8 pr-8 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            />
            {symbolSearch && (
              <button
                type="button"
                onClick={() => {
                  setSymbolSearch("");
                  setShowSearchDropdown(false);
                }}
                className="absolute right-2.5 top-2.5 text-muted-foreground hover:text-foreground text-xs"
              >
                ✕
              </button>
            )}
          </div>
          <div className="text-xs text-muted-foreground">
            Đang hiển thị trên ma trận:{" "}
            <span className="font-semibold text-foreground">{filteredSymbols.length}</span> /{" "}
            {symbols.length} mã
            {allStocks.length > 0 && (
              <span className="ml-1 text-[11px] text-muted-foreground/80">
                (Kho hệ thống: {allStocks.length} mã)
              </span>
            )}
          </div>
        </div>

        {/* Dropdown gợi ý kết quả khi gõ tìm kiếm */}
        {showSearchDropdown && matchedStockQuotes.length > 0 && (
          <div className="absolute left-0 right-0 top-full z-40 mt-1 max-w-lg rounded-lg border bg-popover p-1 shadow-lg animate-in fade-in slide-in-from-top-1">
            <div className="px-2.5 py-1 text-[11px] font-medium text-muted-foreground border-b mb-1">
              Tìm thấy trong 100 mã hệ thống (Click để xem Thẻ thông tin giá):
            </div>
            {matchedStockQuotes.map((stock) => {
              const isAlreadyInMatrix = symbols.includes(stock.symbol);
              return (
                <div
                  key={stock.symbol}
                  onClick={() => {
                    setSelectedQuote(stock);
                    setShowSearchDropdown(false);
                  }}
                  className="flex items-center justify-between rounded-md px-2.5 py-1.5 text-xs hover:bg-muted cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-primary bg-primary/10 px-1.5 py-0.5 rounded text-[11px]">
                      {stock.symbol}
                    </span>
                    <span className="font-medium text-foreground truncate max-w-[200px]">
                      {stock.company_name}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold text-foreground">
                      ${Number(stock.current_price).toFixed(2)}
                    </span>
                    <span
                      className={`font-mono text-[11px] font-medium ${
                        stock.change_percent >= 0 ? "text-emerald-600" : "text-rose-600"
                      }`}
                    >
                      {stock.change_percent >= 0 ? "+" : ""}
                      {Number(stock.change_percent).toFixed(2)}%
                    </span>
                    {isAlreadyInMatrix ? (
                      <span className="rounded bg-emerald-100 text-emerald-700 px-1.5 py-0.5 text-[10px] font-semibold dark:bg-emerald-950/60 dark:text-emerald-300">
                        Đang mở
                      </span>
                    ) : (
                      <span className="rounded bg-muted text-muted-foreground px-1.5 py-0.5 text-[10px]">
                        Xem giá
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* THẺ THÔNG TIN TÓM TẮT NHANH (Cách 2 - Quick Quote Card) */}
      {selectedQuote && (
        <div className="rounded-lg border border-primary/20 bg-gradient-to-r from-blue-50/50 via-background to-muted/20 p-3.5 shadow-sm transition-all animate-in fade-in slide-in-from-top-1">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-2.5">
            <div className="flex items-center gap-2.5">
              <span className="rounded-md bg-primary text-primary-foreground px-2.5 py-1 font-mono text-sm font-bold shadow-sm">
                {selectedQuote.symbol}
              </span>
              <div>
                <h4 className="text-sm font-bold text-foreground leading-tight">
                  {selectedQuote.company_name}
                </h4>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Sàn: {selectedQuote.market || "NYSE/NASDAQ"} • Ngành: {selectedQuote.industry || "Chứng khoán"}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setSelectedQuote(null)}
              className="text-xs text-muted-foreground hover:text-foreground rounded p-1 hover:bg-muted"
              title="Đóng thẻ thông tin"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3">
            {/* Giá hiện tại và Biến động thị trường */}
            <div className="flex items-baseline gap-2.5">
              <span className="text-2xl font-extrabold font-mono text-foreground">
                ${Number(selectedQuote.current_price).toFixed(2)}
              </span>
              <span
                className={`flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded-full ${
                  selectedQuote.change_percent >= 0
                    ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300"
                    : "bg-rose-100 text-rose-700 dark:bg-rose-950/80 dark:text-rose-300"
                }`}
              >
                {selectedQuote.change_percent >= 0 ? (
                  <TrendingUp className="h-3 w-3" />
                ) : (
                  <TrendingDown className="h-3 w-3" />
                )}
                {selectedQuote.change_percent >= 0 ? "+" : ""}
                {Number(selectedQuote.change_amount).toFixed(2)} ({selectedQuote.change_percent >= 0 ? "+" : ""}
                {Number(selectedQuote.change_percent).toFixed(2)}%)
              </span>
              <span className="text-[11px] text-muted-foreground">
                (Giá thị trường phiên hiện hành)
              </span>
            </div>

            {/* Trạng thái dữ liệu ma trận & Nút hành động */}
            <div className="flex flex-wrap items-center gap-2">
              {/* Nút Xem AI Phân tích chuyên sâu (Kết nối API Mạnh) */}
              <button
                type="button"
                onClick={() => setShowAIExplain(!showAIExplain)}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold border transition-all shadow-sm ${
                  showAIExplain
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-background text-foreground border-border hover:bg-muted"
                }`}
              >
                <Bot className="h-3.5 w-3.5" />
                {showAIExplain ? "Thu gọn AI Giải thích" : "🤖 Xem AI Giải thích"}
              </button>

              {symbols.includes(selectedQuote.symbol) ? (
                <span className="flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-300">
                  <Check className="h-3.5 w-3.5" /> Đang hiển thị trên ma trận
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => handleAddSymbolToMatrix(selectedQuote.symbol)}
                  className="flex items-center gap-1.5 rounded-md bg-secondary text-secondary-foreground hover:bg-secondary/80 px-3 py-1.5 text-xs font-semibold transition-colors shadow-sm"
                >
                  <Plus className="h-3.5 w-3.5" /> Thêm cột vào ma trận giá
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* PANEL AI GIẢI THÍCH CHI TIẾT CỦA MẠNH (Khi bấm xem) */}
      {selectedQuote && showAIExplain && (
        <div className="animate-in fade-in slide-in-from-top-2 duration-300">
          <StockAIExplanationPanel
            symbol={selectedQuote.symbol}
            companyName={selectedQuote.company_name}
            onClose={() => setShowAIExplain(false)}
          />
        </div>
      )}

      {/* Thông báo lỗi nếu có */}
      {error && (
        <div className="rounded-md bg-destructive/10 p-3 text-xs text-destructive flex items-center justify-between">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => loadData(false)}
            className="underline font-semibold ml-2 hover:opacity-80"
          >
            Thử kết nối lại
          </button>
        </div>
      )}

      {/* Bảng dữ liệu tự động thích ứng */}
      <div className="overflow-x-auto rounded-lg border max-h-[600px]">
        <table className="w-full border-collapse text-sm">
          <thead className="sticky top-0 bg-muted/90 backdrop-blur z-20">
            <tr className="border-b font-medium">
              <th className="sticky left-0 bg-muted/95 z-30 px-4 py-3 text-left min-w-[130px] border-r shadow-[1px_0_3px_rgba(0,0,0,0.05)]">
                Date
              </th>
              {filteredSymbols.map((sym) => (
                <th key={sym} className="px-4 py-3 text-right min-w-[100px] whitespace-nowrap">
                  <div className="flex items-center justify-end gap-1.5">
                    <span>{sym}</span>
                    {allStocks.find((s) => s.symbol === sym) && (
                      <button
                        type="button"
                        onClick={() => {
                          const s = allStocks.find((item) => item.symbol === sym);
                          if (s) {
                            setSelectedQuote(s);
                            setShowAIExplain(true);
                          }
                        }}
                        className="text-muted-foreground hover:text-primary"
                        title="Xem thẻ thông tin giá & AI Giải thích"
                      >
                        <Info className="h-3 w-3" />
                      </button>
                    )}
                  </div>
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
                      {renderPriceCell(sym, row)}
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
