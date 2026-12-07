"use client";

import { Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";

interface StockListSearchProps {
  value: string;
  onChange: (value: string) => void;
  resultsCount: number;
}

export function StockListSearch({
  value,
  onChange,
  resultsCount,
}: StockListSearchProps) {
  const hasQuery = value.trim().length > 0;

  return (
    <div className="w-full sm:w-64">
      <div className="relative">
        <Search
          aria-hidden="true"
          className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          type="search"
          aria-label="Tìm cổ phiếu theo mã hoặc tên công ty"
          autoComplete="off"
          placeholder="Tìm mã hoặc tên công ty..."
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="h-9 appearance-none pl-8 pr-9 text-sm"
        />
        {value && (
          <button
            type="button"
            aria-label="Xóa nội dung tìm kiếm"
            onClick={() => onChange("")}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-sm p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X aria-hidden="true" className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
      {hasQuery && (
        <p aria-live="polite" className="mt-1 text-xs text-muted-foreground">
          {resultsCount} kết quả
        </p>
      )}
    </div>
  );
}
