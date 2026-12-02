export interface StockPerformanceData {
  total_return_1y?: number;
  cumulative_returns?: Record<string, number>;
}

export interface MacdInfoData {
  macd_line?: number;
  signal_line?: number;
  histogram?: number;
  is_bullish?: boolean;
}

export interface TrendIndicatorsData {
  sma_20?: number;
  sma_50?: number;
  rsi_14?: number;
  rsi_status?: string;
  macd?: MacdInfoData;
}

export interface RiskMetricsData {
  annual_volatility?: number;
  max_drawdown?: number;
  sharpe_ratio?: number;
  beta?: number;
}

export interface StockMetricsData {
  performance?: StockPerformanceData;
  trend_indicators?: TrendIndicatorsData;
  risk_metrics?: RiskMetricsData;
}

export interface AnalyticsSummaryResponse {
  status: string;
  benchmark_used: string;
  analyzed_stocks_count: number;
  data: Record<string, StockMetricsData>;
}

export const DEFAULT_ANALYTICS_SYMBOLS = [
  "AAPL",
  "MSFT",
  "NVDA",
  "GOOGL",
  "AMZN",
  "TSLA",
  "JPM",
  "V",
  "JNJ",
  "UNH",
  "XOM",
  "CVX",
];

export const SYMBOL_SECTOR_MAP: Record<string, string> = {
  AAPL: "Technology",
  MSFT: "Technology",
  NVDA: "Technology",
  GOOGL: "Technology",
  META: "Technology",
  AMD: "Technology",
  AMZN: "Consumer",
  TSLA: "Consumer",
  WMT: "Consumer",
  JPM: "Finance",
  V: "Finance",
  BAC: "Finance",
  JNJ: "Healthcare",
  UNH: "Healthcare",
  PFE: "Healthcare",
  XOM: "Energy",
  CVX: "Energy",
};

export function resolveStockSector(
  symbol: string,
  industryBySymbol?: Record<string, string>,
): string | undefined {
  const normalized = symbol.trim().toUpperCase();
  const apiIndustry = industryBySymbol?.[normalized]?.trim();
  if (apiIndustry) return apiIndustry;
  return SYMBOL_SECTOR_MAP[normalized];
}

interface DemoSeedProfile {
  annualReturn: number;
  volatility: number;
  beta: number;
  sharpe: number;
  rsi: number;
  bullish: boolean;
  basePrice: number;
}

export const DEMO_STOCK_PROFILES: Record<string, DemoSeedProfile> = {
  AAPL: {
    annualReturn: 0.242,
    volatility: 0.218,
    beta: 1.0,
    sharpe: 1.06,
    rsi: 58.4,
    bullish: true,
    basePrice: 228.5,
  },
  MSFT: {
    annualReturn: 0.278,
    volatility: 0.204,
    beta: 0.94,
    sharpe: 1.24,
    rsi: 61.2,
    bullish: true,
    basePrice: 424.2,
  },
  NVDA: {
    annualReturn: 0.684,
    volatility: 0.436,
    beta: 1.68,
    sharpe: 1.49,
    rsi: 66.8,
    bullish: true,
    basePrice: 138.4,
  },
  GOOGL: {
    annualReturn: 0.312,
    volatility: 0.258,
    beta: 1.12,
    sharpe: 1.13,
    rsi: 55.9,
    bullish: true,
    basePrice: 176.8,
  },
  AMZN: {
    annualReturn: 0.348,
    volatility: 0.289,
    beta: 1.21,
    sharpe: 1.15,
    rsi: 59.1,
    bullish: true,
    basePrice: 207.6,
  },
  TSLA: {
    annualReturn: 0.415,
    volatility: 0.512,
    beta: 1.84,
    sharpe: 0.81,
    rsi: 63.4,
    bullish: true,
    basePrice: 342.1,
  },
  JPM: {
    annualReturn: 0.224,
    volatility: 0.186,
    beta: 0.88,
    sharpe: 1.09,
    rsi: 54.3,
    bullish: true,
    basePrice: 239.4,
  },
  V: {
    annualReturn: 0.176,
    volatility: 0.162,
    beta: 0.81,
    sharpe: 0.96,
    rsi: 51.7,
    bullish: true,
    basePrice: 311.8,
  },
  JNJ: {
    annualReturn: 0.068,
    volatility: 0.134,
    beta: 0.54,
    sharpe: 0.42,
    rsi: 44.6,
    bullish: false,
    basePrice: 156.2,
  },
  UNH: {
    annualReturn: 0.148,
    volatility: 0.194,
    beta: 0.69,
    sharpe: 0.71,
    rsi: 49.2,
    bullish: false,
    basePrice: 582.5,
  },
  XOM: {
    annualReturn: 0.132,
    volatility: 0.226,
    beta: 0.78,
    sharpe: 0.56,
    rsi: 47.8,
    bullish: false,
    basePrice: 118.9,
  },
  CVX: {
    annualReturn: 0.094,
    volatility: 0.211,
    beta: 0.74,
    sharpe: 0.44,
    rsi: 43.1,
    bullish: false,
    basePrice: 158.4,
  },
};

function getRsiStatus(rsi: number): string {
  if (rsi >= 70) return "Overbought";
  if (rsi <= 30) return "Oversold";
  return "Neutral";
}

export function createDemoAnalyticsResponse(
  symbols: string[],
  benchmark: string,
  days: number,
): AnalyticsSummaryResponse {
  const periodFactor = days / 252;
  const pointCount = Math.min(Math.max(Math.round(days / 6), 10), 42);
  const referenceDate = new Date("2026-12-01T00:00:00Z");

  const dates: string[] = [];
  for (let i = pointCount - 1; i >= 0; i--) {
    const d = new Date(referenceDate);
    d.setUTCDate(referenceDate.getUTCDate() - Math.round((i * days) / pointCount));
    dates.push(d.toISOString().slice(0, 10));
  }

  const data: Record<string, StockMetricsData> = {};

  symbols.forEach((symbol, index) => {
    const profile = DEMO_STOCK_PROFILES[symbol] ?? {
      annualReturn: 0.16,
      volatility: 0.24,
      beta: 1.0,
      sharpe: 0.75,
      rsi: 50,
      bullish: true,
      basePrice: 120,
    };

    const scaledReturn = Number((profile.annualReturn * periodFactor).toFixed(4));
    const adjustedVol = Number(
      (profile.volatility * (days === 30 ? 0.94 : days === 90 ? 0.98 : 1)).toFixed(4),
    );
    const cumulative_returns: Record<string, number> = {};

    dates.forEach((date, stepIdx) => {
      const progress = stepIdx / Math.max(dates.length - 1, 1);
      const wave =
        Math.sin((stepIdx + 1) * 0.65 + index * 0.9) *
        adjustedVol *
        0.09 *
        Math.sin(progress * Math.PI);
      const value = progress === 0 ? 0 : scaledReturn * progress + wave;
      cumulative_returns[date] = Number(value.toFixed(4));
    });

    const rsiAdjusted = Number(
      Math.min(78, Math.max(24, profile.rsi + (days === 30 ? 2.1 : days === 90 ? 0.8 : 0))).toFixed(2),
    );

    data[symbol] = {
      performance: {
        total_return_1y: scaledReturn,
        cumulative_returns,
      },
      risk_metrics: {
        annual_volatility: adjustedVol,
        sharpe_ratio: Number(
          (profile.sharpe * (days === 30 ? 0.92 : 1)).toFixed(2),
        ),
        beta: profile.beta,
        max_drawdown: Number((-adjustedVol * 0.45).toFixed(4)),
      },
      trend_indicators: {
        rsi_14: rsiAdjusted,
        rsi_status: getRsiStatus(rsiAdjusted),
        macd: {
          is_bullish: profile.bullish,
        },
      },
    };
  });

  return {
    status: "demo",
    benchmark_used: benchmark,
    analyzed_stocks_count: Object.keys(data).length,
    data,
  };
}
