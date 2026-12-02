"use client";

import { useEffect, useState, useCallback } from "react";
import { apiClient } from "@/lib/api";
import {
  Sparkles,
  Bot,
  ShieldAlert,
  TrendingUp,
  TrendingDown,
  MinusCircle,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Info,
  ChevronDown,
  ChevronUp,
} from "lucide-react";

export interface FactorItem {
  name: string;
  value: number | string | null;
  impact: "positive" | "negative" | "neutral" | string;
  explanation: string;
}

export interface StockExplainResponse {
  symbol: string;
  stock_score: number | null;
  summary: string;
  factors: FactorItem[];
  risk_note: string;
  disclaimer?: string;
  ai_metadata?: {
    is_ai_generated: boolean;
    guardrail_passed: boolean;
    validation_errors?: string[];
  };
  data?: {
    symbol: string;
    stock_score: number | null;
    performance?: { total_return_1y_pct?: number };
    trend?: {
      rsi_14?: number;
      rsi_status?: string;
      macd_bullish?: boolean;
      sma_20?: number;
      sma_50?: number;
    };
    risk?: {
      sharpe_ratio?: number;
      annual_volatility_pct?: number;
      max_drawdown_pct?: number;
      beta?: number;
    };
  };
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

interface StockAIExplanationPanelProps {
  symbol: string;
  companyName?: string;
  isKnownStock?: boolean | null;
  onClose?: () => void;
}

function getExplainErrorMessage(err: unknown): string {
  if (
    (err as { code?: string })?.code === "ECONNABORTED" ||
    (err as { message?: string })?.message?.includes("timeout")
  ) {
    return "Hệ thống AI phản hồi quá 65 giây (mô hình Gemini đang quá tải hoặc mất kết nối). Vui lòng bấm Thử lại hoặc chuyển sang mã khác.";
  }

  return (
    (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
    "Không thể tải lời giải thích AI. Vui lòng thử lại sau."
  );
}

type ExplainFetchOutcome =
  | { kind: "ok"; data: StockExplainResponse }
  | { kind: "not_found"; resolvedKnown?: boolean | "unknown" };

async function requestStockExplain(
  symbol: string,
  shouldCheckStocks: boolean
): Promise<ExplainFetchOutcome> {
  // Backend đặt LLM_BUDGET_SECONDS = 50s (sau khi sửa BUG2-58), nên Frontend chờ tối đa 65s để nhận kết quả AI hoặc bản dự phòng
  const response = await apiClient.get(`stocks/${encodeURIComponent(symbol)}/explain`, {
    timeout: 65000,
    validateStatus: (status) => (status >= 200 && status < 300) || status === 404,
  });

  if (response.status !== 404) {
    return { kind: "ok", data: response.data };
  }

  if (!shouldCheckStocks) {
    return { kind: "not_found" };
  }

  try {
    const stocksRes = await apiClient.get<StockQuote[]>("stocks");
    if (Array.isArray(stocksRes.data)) {
      const exists = stocksRes.data.some(
        (s) => s.symbol.toUpperCase() === symbol.toUpperCase()
      );
      return { kind: "not_found", resolvedKnown: exists };
    }
  } catch {
    // Bỏ qua lỗi phụ nếu không kiểm tra được /stocks
  }

  return { kind: "not_found", resolvedKnown: "unknown" };
}

export default function StockAIExplanationPanel({
  symbol,
  companyName,
  isKnownStock,
  onClose,
}: StockAIExplanationPanelProps) {
  const [data, setData] = useState<StockExplainResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [isNotFound404, setIsNotFound404] = useState(false);
  const [fallbackKnown, setFallbackKnown] = useState<boolean | "unknown" | null>(null);
  const [activeTab, setActiveTab] = useState<"all" | "positive" | "negative" | "neutral">("all");
  const [expanded, setExpanded] = useState(true);

  const applyOutcome = useCallback((outcome: ExplainFetchOutcome) => {
    if (outcome.kind === "ok") {
      setData(outcome.data);
      setIsNotFound404(false);
      setFallbackKnown(null);
      setError("");
      return;
    }

    setData(null);
    setError("");
    setIsNotFound404(true);
    if (outcome.resolvedKnown !== undefined) {
      setFallbackKnown(outcome.resolvedKnown);
    }
  }, []);

  const fetchExplanation = useCallback(async () => {
    if (!symbol) return;
    setLoading(true);
    setError("");
    setIsNotFound404(false);
    setFallbackKnown(null);

    try {
      const outcome = await requestStockExplain(symbol, isKnownStock === undefined);
      applyOutcome(outcome);
    } catch (err: unknown) {
      setError(getExplainErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [symbol, isKnownStock, applyOutcome]);

  useEffect(() => {
    let isMounted = true;
    if (!symbol) return;

    const loadInitialData = async () => {
      try {
        const outcome = await requestStockExplain(symbol, isKnownStock === undefined);
        if (!isMounted) return;
        applyOutcome(outcome);
      } catch (err: unknown) {
        if (!isMounted) return;
        setError(getExplainErrorMessage(err));
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    loadInitialData();

    return () => {
      isMounted = false;
    };
  }, [symbol, isKnownStock, applyOutcome]);

  const effectiveKnownStock = isKnownStock !== undefined ? isKnownStock : fallbackKnown;
  const waitingForStockLookup = !loading && !error && isNotFound404 && effectiveKnownStock === null;

  // Lọc các yếu tố theo tab tác động (impact)
  const filteredFactors = data?.factors.filter((f) => {
    if (activeTab === "all") return true;
    return f.impact.toLowerCase() === activeTab;
  }) || [];

  const positiveCount = data?.factors.filter((f) => f.impact.toLowerCase() === "positive").length || 0;
  const negativeCount = data?.factors.filter((f) => f.impact.toLowerCase() === "negative").length || 0;
  const neutralCount = data?.factors.filter((f) => f.impact.toLowerCase() === "neutral").length || 0;

  return (
    <div className="rounded-xl border border-primary/25 bg-card/95 backdrop-blur-sm p-4 sm:p-5 shadow-md transition-all">
      {/* 1. Header & Điều khiển */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Bot className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-bold text-foreground">
                AI Giải thích Cổ phiếu: <span className="font-mono text-primary">{symbol}</span>
              </h3>
              {data?.stock_score !== undefined && data?.stock_score !== null && (
                <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs font-bold text-blue-800 dark:bg-blue-900/50 dark:text-blue-300">
                  Score: {data.stock_score}/100
                </span>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              {companyName ? `${companyName} • ` : ""}Dữ liệu phân tích định lượng & AI Guardrails
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Trạng thái AI Engine */}
          {data && (
            <span
              className={`flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold border ${
                data.ai_metadata?.is_ai_generated
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-300"
                  : "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:border-amber-800 dark:text-amber-300"
              }`}
            >
              <Sparkles className="h-3 w-3" />
              {data.ai_metadata?.is_ai_generated
                ? "Gemini AI"
                : "Bản phân tích thuật toán thực tế"}
            </span>
          )}

          <button
            type="button"
            onClick={fetchExplanation}
            disabled={loading}
            className="flex h-7 w-7 items-center justify-center rounded-md border text-muted-foreground hover:bg-muted hover:text-foreground transition-colors disabled:opacity-50"
            title="Tải lại phân tích"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin text-primary" : ""}`} />
          </button>

          <button
            type="button"
            onClick={() => setExpanded(!expanded)}
            className="flex h-7 w-7 items-center justify-center rounded-md border text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            title={expanded ? "Thu gọn panel" : "Mở rộng panel"}
          >
            {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="text-xs text-muted-foreground hover:text-foreground rounded p-1 hover:bg-muted"
              title="Đóng panel"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* Loading Skeleton */}
      {(loading || waitingForStockLookup) && (
        <div className="my-6 flex flex-col items-center justify-center gap-2.5 text-muted-foreground">
          <RefreshCw className="h-6 w-6 animate-spin text-primary" />
          <p className="text-xs font-medium text-center">
            Đang gọi AI phân tích điểm số và chỉ báo mã {symbol} (có thể mất 15–50 giây ở lần tải đầu)...
          </p>
        </div>
      )}

      {/* Phân biệt mã không tồn tại vs mã có trong /stocks nhưng thiếu lịch sử 252 ngày (BUG2-61) */}
      {!loading && !waitingForStockLookup && !error && isNotFound404 && (
        effectiveKnownStock === true ? (
          <div className="my-4 rounded-lg border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-900 dark:border-amber-900/40 dark:bg-amber-950/20 dark:text-amber-200 flex items-center gap-2.5">
            <Info className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>
              Mã {symbol} hiện mới có giá thị trường phiên gần nhất, chưa có đủ dữ liệu lịch sử 252 ngày để AI phân tích chỉ báo kỹ thuật.
            </span>
          </div>
        ) : (
          <div className="my-4 rounded-lg border border-destructive/20 bg-destructive/10 p-3.5 text-xs text-destructive flex items-center gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>
              {effectiveKnownStock === false
                ? `Không tìm thấy mã ${symbol} trong hệ thống.`
                : `Không tìm thấy dữ liệu giá cho mã ${symbol}.`}
            </span>
          </div>
        )
      )}

      {/* Thông báo lỗi */}
      {error && !loading && (
        <div className="my-4 rounded-lg bg-destructive/10 p-3.5 text-xs text-destructive flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={fetchExplanation}
            className="font-semibold underline ml-2 hover:opacity-80"
          >
            Thử lại
          </button>
        </div>
      )}

      {/* Nội dung chi tiết (khi đã tải xong và đang mở rộng) */}
      {!loading && !error && data && expanded && (
        <div className="mt-4 space-y-4 animate-in fade-in duration-300">
          {/* 2. Lời giải thích tổng quan (Summary) */}
          <div className="rounded-lg border bg-gradient-to-r from-blue-50/70 via-background to-muted/20 p-3.5 dark:from-blue-950/20">
            <div className="flex items-start gap-2.5">
              <span className="mt-0.5 rounded-full bg-primary/10 p-1 text-primary">
                <Info className="h-4 w-4" />
              </span>
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Lời giải thích tổng quan
                </h4>
                <p className="mt-1 text-sm font-medium leading-relaxed text-foreground">
                  {data.summary}
                </p>
              </div>
            </div>
          </div>

          {/* 3. Các yếu tố ảnh hưởng (Positive / Negative / Neutral) */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                Các yếu tố phân tích ({data.factors.length} chỉ báo)
              </h4>

              {/* Bộ lọc Tab Tác động */}
              <div className="flex items-center gap-1 rounded-lg border bg-muted/30 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setActiveTab("all")}
                  className={`rounded-md px-2 py-0.5 font-medium transition-colors ${
                    activeTab === "all"
                      ? "bg-background text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Tất cả ({data.factors.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("positive")}
                  className={`flex items-center gap-1 rounded-md px-2 py-0.5 font-medium transition-colors ${
                    activeTab === "positive"
                      ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300 shadow-sm"
                      : "text-muted-foreground hover:text-emerald-600"
                  }`}
                >
                  <TrendingUp className="h-3 w-3" /> Tích cực ({positiveCount})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("neutral")}
                  className={`flex items-center gap-1 rounded-md px-2 py-0.5 font-medium transition-colors ${
                    activeTab === "neutral"
                      ? "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300 shadow-sm"
                      : "text-muted-foreground hover:text-amber-600"
                  }`}
                >
                  <MinusCircle className="h-3 w-3" /> Trung tính ({neutralCount})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("negative")}
                  className={`flex items-center gap-1 rounded-md px-2 py-0.5 font-medium transition-colors ${
                    activeTab === "negative"
                      ? "bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300 shadow-sm"
                      : "text-muted-foreground hover:text-rose-600"
                  }`}
                >
                  <TrendingDown className="h-3 w-3" /> Tiêu cực ({negativeCount})
                </button>
              </div>
            </div>

            {/* Danh sách lưới các Factor Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {filteredFactors.map((factor, idx) => {
                const impact = factor.impact.toLowerCase();
                let badgeClass = "bg-muted text-muted-foreground";
                let borderClass = "border-border";
                let Icon = MinusCircle;

                if (impact === "positive") {
                  badgeClass = "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300";
                  borderClass = "border-emerald-200/80 dark:border-emerald-900/40 bg-emerald-50/20";
                  Icon = CheckCircle2;
                } else if (impact === "negative") {
                  badgeClass = "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300";
                  borderClass = "border-rose-200/80 dark:border-rose-900/40 bg-rose-50/20";
                  Icon = AlertCircle;
                } else {
                  badgeClass = "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300";
                  borderClass = "border-amber-200/80 dark:border-amber-900/40 bg-amber-50/20";
                  Icon = MinusCircle;
                }

                return (
                  <div
                    key={`${factor.name}-${idx}`}
                    className={`rounded-lg border ${borderClass} p-3 flex flex-col justify-between transition-all hover:shadow-sm`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1.5 mb-1.5">
                        <span className="font-semibold text-xs text-foreground truncate">
                          {factor.name}
                        </span>
                        <span
                          className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${badgeClass}`}
                        >
                          <Icon className="h-2.5 w-2.5" />
                          {impact === "positive"
                            ? "Tích cực"
                            : impact === "negative"
                            ? "Tiêu cực"
                            : "Trung tính"}
                        </span>
                      </div>

                      {factor.value !== undefined && factor.value !== null && (
                        <div className="font-mono text-sm font-bold text-foreground mb-1">
                          {typeof factor.value === "number"
                            ? factor.value.toLocaleString("en-US", { maximumFractionDigits: 2 })
                            : String(factor.value)}
                        </div>
                      )}

                      <p className="text-[11px] leading-relaxed text-muted-foreground line-clamp-2 hover:line-clamp-none">
                        {factor.explanation}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 4. Chỉ số rủi ro đi kèm (Risk Note) */}
          {data.risk_note && (
            <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-3.5 dark:border-amber-900/40 dark:bg-amber-950/20">
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 text-amber-600 dark:text-amber-400">
                  <ShieldAlert className="h-4 w-4" />
                </span>
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                    Chỉ số rủi ro đi kèm
                  </h4>
                  <p className="mt-0.5 text-xs leading-relaxed text-amber-900 dark:text-amber-200 font-medium">
                    {data.risk_note}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* 5. Khuyến cáo miễn trừ trách nhiệm (Disclaimer) */}
          {data.disclaimer && (
            <p className="text-[10px] text-muted-foreground/80 italic text-center border-t pt-2">
              {data.disclaimer}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
