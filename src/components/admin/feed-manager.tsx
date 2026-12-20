"use client";

import { useEffect, useState, useCallback } from "react";
import {
  Radio,
  Send,
  Loader2,
  Mail,
  RefreshCw,
} from "lucide-react";
import { adminApi } from "@/lib/api-client";
import type { NewsFeedItem } from "@/lib/types";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "baru saja";
  if (mins < 60) return `${mins}m lalu`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}j lalu`;
  return `${Math.floor(hrs / 24)}h lalu`;
}

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

const CURRENCY_OPTIONS = ["USDT", "IDR", "BTC", "ETH", "HT"];

export function FeedManager() {
  const [feeds, setFeeds] = useState<NewsFeedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Form state
  const [username, setUsername] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("USDT");
  const [message, setMessage] = useState("");
  const [injecting, setInjecting] = useState(false);

  const fetchFeeds = useCallback(async () => {
    setError("");
    try {
      const data = await adminApi.getFeed();
      setFeeds(Array.isArray(data) ? data : []);
    } catch (cause) {
      setFeeds([]);
      setError(cause instanceof Error ? cause.message : "Gagal memuat feed.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchFeeds();
    const interval = setInterval(fetchFeeds, 15000);
    return () => clearInterval(interval);
  }, [fetchFeeds]);

  const handleInject = async () => {
    if (!username.trim() || !amount || !message.trim()) {
      toast.error("Semua field wajib diisi");
      return;
    }
    const numAmount = parseFloat(amount);
    if (isNaN(numAmount) || numAmount <= 0) {
      toast.error("Amount harus angka positif");
      return;
    }

    setInjecting(true);
    try {
      await adminApi.injectFeed({
        username: username.trim(),
        amount: numAmount,
        currency,
        message: message.trim(),
      });
      toast.success("Feed berhasil di-inject");
      setUsername("");
      setAmount("");
      setMessage("");
      fetchFeeds();
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Gagal inject feed");
    } finally {
      setInjecting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Inject Form */}
      <div className="rounded-xl border border-border bg-card p-4">
        <div className="flex items-center gap-2 mb-4">
          <Radio className="h-4 w-4 text-emerald-400" />
          <h3 className="text-sm font-semibold text-foreground">Inject Feed Baru</h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-[11px] text-muted-foreground mb-1 block">Username</label>
            <Input
              placeholder="081234567890"
              className="h-9 text-sm"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          </div>
          <div className="flex gap-2">
            <div className="flex-1">
              <label className="text-[11px] text-muted-foreground mb-1 block">Amount</label>
              <Input
                type="number"
                step="0.01"
                placeholder="100"
                className="h-9 text-sm"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>
            <div className="w-28">
              <label className="text-[11px] text-muted-foreground mb-1 block">Currency</label>
              <div className="relative">
                <select
                  className="h-9 w-full rounded-md border border-border bg-background px-2 text-sm text-foreground appearance-none cursor-pointer"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                >
                  {CURRENCY_OPTIONS.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>
          <div className="sm:col-span-2">
            <label className="text-[11px] text-muted-foreground mb-1 block">Message</label>
            <Input
              placeholder="Berhasil profit trading 🎉"
              className="h-9 text-sm"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleInject()}
            />
          </div>
        </div>

        <Button
          className="mt-3 bg-emerald-600 hover:bg-emerald-700 text-white"
          onClick={handleInject}
          disabled={injecting}
        >
          {injecting ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Send className="h-4 w-4" />
          )}
          Inject Feed
        </Button>
      </div>

      {/* Feed List */}
      <div>
        <div className="flex items-center gap-2 mb-3">
          <Mail className="h-4 w-4 text-muted-foreground" />
          <h3 className="text-sm font-semibold text-foreground">Feed Terbaru</h3>
          <span className="text-[10px] text-muted-foreground">({feeds.length})</span>
        </div>

        {loading ? (
          <div className="space-y-2">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-16 rounded-xl" />
            ))}
          </div>
        ) : error ? (
          <div role="alert" className="flex flex-col items-center justify-center gap-3 rounded-xl border border-red-500/20 bg-red-500/5 px-4 py-10 text-center">
            <p className="text-sm font-semibold text-red-300">Feed gagal dimuat</p>
            <p className="max-w-md text-xs text-muted-foreground">{error}</p>
            <button type="button" onClick={() => void fetchFeeds()} className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs font-semibold hover:bg-accent">
              <RefreshCw className="h-3.5 w-3.5" />
              Coba lagi
            </button>
          </div>
        ) : feeds.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <Mail className="h-10 w-10 text-muted-foreground/30 mb-3" />
            <p className="text-sm text-muted-foreground">Belum ada feed</p>
          </div>
        ) : (
          <div className="max-h-96 overflow-y-auto space-y-2 scroll-thin">
            {feeds.map((feed) => (
              <div
                key={feed.id}
                className="rounded-xl border border-border bg-card p-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 mb-0.5">
                      <span className="text-sm font-semibold text-foreground">{feed.username}</span>
                      <span className="text-xs font-bold text-emerald-400 tabular-nums">
                        +{feed.amount.toLocaleString("id-ID")} {feed.currency}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground truncate">{feed.message}</p>
                  </div>
                  <span className="text-[10px] text-muted-foreground shrink-0">{timeAgo(feed.createdAt)}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}