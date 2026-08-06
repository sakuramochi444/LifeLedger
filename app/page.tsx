"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";

type Transaction = {
  id: string;
  title: string;
  note: string;
  category: string;
  occurredOn: string;
  amountMinor: number;
  kind: "income" | "expense";
  createdAt: string;
};

const categoryColors: Record<string, string> = {
  住まい: "#ef684f", 食費: "#f1ad4b", 暮らし: "#1b4b44", 交通: "#6f91ae",
  交際費: "#9a75a3", 医療: "#6aa18d", 収入: "#62a488", その他: "#d5cec1",
};
const yen = new Intl.NumberFormat("ja-JP", { style: "currency", currency: "JPY", maximumFractionDigits: 0 });
const shortYen = new Intl.NumberFormat("ja-JP", { notation: "compact", maximumFractionDigits: 1 });

function formatDate(value: string) {
  const date = new Date(`${value}T00:00:00`);
  return `${date.getMonth() + 1}月${date.getDate()}日`;
}

async function fetchTransactions() {
  const response = await fetch("/api/transactions", { cache: "no-store" });
  const body = await response.json() as {
    transactions?: Transaction[];
    error?: string;
  };
  if (!response.ok) {
    throw new Error(body.error || "取引を読み込めませんでした。");
  }
  return body.transactions ?? [];
}

export default function Home() {
  const [active, setActive] = useState("overview");
  const [monthIndex, setMonthIndex] = useState(7);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [type, setType] = useState<"expense" | "income">("expense");
  const [toast, setToast] = useState("");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const showToast = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 2600);
  };

  const loadTransactions = async () => {
    setLoading(true);
    setError("");
    try {
      setTransactions(await fetchTransactions());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "取引を読み込めませんでした。");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    void fetchTransactions()
      .then((rows) => {
        if (!cancelled) setTransactions(rows);
      })
      .catch((cause) => {
        if (!cancelled) {
          setError(
            cause instanceof Error
              ? cause.message
              : "取引を読み込めませんでした。",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const selectedMonth = `${monthIndex + 1}`.padStart(2, "0");
  const monthTransactions = useMemo(() => transactions.filter((item) => item.occurredOn.startsWith(`2026-${selectedMonth}`)), [transactions, selectedMonth]);
  const totals = useMemo(() => ({
    income: monthTransactions.filter((item) => item.kind === "income").reduce((sum, item) => sum + item.amountMinor, 0),
    expense: monthTransactions.filter((item) => item.kind === "expense").reduce((sum, item) => sum + item.amountMinor, 0),
  }), [monthTransactions]);
  const filteredTransactions = useMemo(() => monthTransactions.filter((item) => `${item.title} ${item.note} ${item.category}`.toLowerCase().includes(query.toLowerCase())), [monthTransactions, query]);
  const categories = useMemo(() => {
    const expenses = monthTransactions.filter((item) => item.kind === "expense");
    const amounts = new Map<string, number>();
    expenses.forEach((item) => amounts.set(item.category, (amounts.get(item.category) ?? 0) + item.amountMinor));
    return [...amounts.entries()].map(([name, value]) => ({ name, value, percent: totals.expense ? Math.round(value / totals.expense * 100) : 0, color: categoryColors[name] ?? categoryColors.その他 })).sort((a, b) => b.value - a.value);
  }, [monthTransactions, totals.expense]);
  const donutBackground = categories.length ? `conic-gradient(${categories.reduce<string[]>((parts, item, index) => { const start = categories.slice(0, index).reduce((sum, entry) => sum + entry.percent, 0); parts.push(`${item.color} ${start}% ${Math.min(100, start + item.percent)}%`); return parts; }, []).join(",")})` : "#e8e3da";
  const sixMonths = useMemo(() => Array.from({ length: 6 }, (_, index) => {
    const month = monthIndex - 5 + index;
    const key = `2026-${`${month + 1}`.padStart(2, "0")}`;
    const rows = transactions.filter((item) => item.occurredOn.startsWith(key));
    return { label: `${month + 1}月`, income: rows.filter((item) => item.kind === "income").reduce((sum, item) => sum + item.amountMinor, 0), expense: rows.filter((item) => item.kind === "expense").reduce((sum, item) => sum + item.amountMinor, 0) };
  }), [transactions, monthIndex]);
  const chartMax = Math.max(1, ...sixMonths.flatMap((item) => [item.income, item.expense]));

  const goTo = (id: string) => { setActive(id); document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" }); };

  const addTransaction = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const payload = { title: String(data.get("title") || "").trim(), note: String(data.get("note") || "").trim(), category: String(data.get("category") || "その他"), occurredOn: String(data.get("occurredOn") || ""), amountMinor: Number(data.get("amount")), kind: type };
    setSaving(true); setError("");
    try {
      const response = await fetch("/api/transactions", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
      const body = await response.json() as { transaction?: Transaction; error?: string };
      if (!response.ok || !body.transaction) throw new Error(body.error || "保存できませんでした。");
      setTransactions((current) => [body.transaction!, ...current]);
      setMonthIndex(Number(payload.occurredOn.slice(5, 7)) - 1);
      form.reset(); setModalOpen(false); showToast(`${payload.title}を記録しました`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "保存できませんでした。"); }
    finally { setSaving(false); }
  };

  const deleteTransaction = async (item: Transaction) => {
    if (!window.confirm(`「${item.title}」を削除しますか？`)) return;
    const response = await fetch(`/api/transactions?id=${encodeURIComponent(item.id)}`, { method: "DELETE" });
    if (response.ok) { setTransactions((current) => current.filter((row) => row.id !== item.id)); showToast("取引を削除しました"); }
    else showToast("削除できませんでした");
  };

  return (
    <main className="app-shell">
      <aside className="sidebar" aria-label="メインナビゲーション">
        <a className="brand" href="#overview" onClick={() => setActive("overview")}><span className="brand-symbol" aria-hidden="true"><i></i><i></i><i></i></span><span>LifeLedger</span></a>
        <nav className="side-nav"><p className="nav-label">メニュー</p>
          <button className={active === "overview" ? "active" : ""} onClick={() => goTo("overview")}><span>⌂</span>ホーム</button>
          <button className={active === "transactions" ? "active" : ""} onClick={() => goTo("transactions")}><span>↕</span>取引</button>
          <button className={active === "subscriptions" ? "active" : ""} onClick={() => goTo("subscriptions")}><span>↻</span>サブスク</button>
          <button className={active === "budget" ? "active" : ""} onClick={() => goTo("budget")}><span>◎</span>予算・レポート</button>
        </nav>
        <div className="sidebar-card"><span className="card-doodle">✦</span><p>今月の記録</p><strong>{monthTransactions.length}件</strong><small>こまめな記録が、<br />未来の余白をつくります。</small></div>
        <div className="profile"><span className="avatar">L</span><span><strong>LifeLedger</strong><small>あなたの家計</small></span></div>
      </aside>

      <section className="workspace">
        <header className="topbar"><div className="mobile-brand"><span className="brand-symbol"><i></i><i></i><i></i></span>LifeLedger</div>
          <label className="search"><span>⌕</span><input value={query} onChange={(event) => setQuery(event.target.value)} aria-label="取引を検索" placeholder="取引を検索..." /></label>
          <div className="top-actions"><button className="add-button" onClick={() => { setError(""); setModalOpen(true); }}><span>＋</span>取引を追加</button></div>
        </header>

        <div className="content">
          <section id="overview" className="intro section-anchor"><div><p className="eyebrow">MONTHLY OVERVIEW</p><h1>暮らしのお金を、ひと目で。</h1><p className="intro-copy">入力した取引から、今月の収支を自動で集計します。</p></div>
            <div className="month-switcher"><button aria-label="前の月" onClick={() => setMonthIndex((i) => Math.max(5, i - 1))}>‹</button><strong>2026年 {monthIndex + 1}月</strong><button aria-label="次の月" onClick={() => setMonthIndex((i) => Math.min(11, i + 1))}>›</button></div>
          </section>
          {error && !modalOpen && <div className="data-error" role="alert">{error}<button onClick={() => void loadTransactions()}>再読み込み</button></div>}

          <section className="kpi-grid" aria-label="今月の概要">
            <article className="kpi-card balance-card"><div className="card-heading"><span>今月の収支</span><b className="trend positive">{monthTransactions.length}件</b></div><strong className="kpi-value">{yen.format(totals.income - totals.expense)}</strong><p>入力データからリアルタイム集計</p><span className="balance-orbit"></span></article>
            <article className="kpi-card"><div className="card-heading"><span>収入</span><i className="metric-icon income-icon">↙</i></div><strong className="kpi-value">{yen.format(totals.income)}</strong><p><b className="green">{monthTransactions.filter((item) => item.kind === "income").length}件</b> の収入</p></article>
            <article className="kpi-card"><div className="card-heading"><span>支出</span><i className="metric-icon expense-icon">↗</i></div><strong className="kpi-value">{yen.format(totals.expense)}</strong><p><b className="coral">{monthTransactions.filter((item) => item.kind === "expense").length}件</b> の支出</p></article>
            <article className="kpi-card"><div className="card-heading"><span>平均支出</span><i className="metric-icon budget-icon">◔</i></div><strong className="kpi-value">{yen.format(monthTransactions.filter((item) => item.kind === "expense").length ? Math.round(totals.expense / monthTransactions.filter((item) => item.kind === "expense").length) : 0)}</strong><p>支出1件あたり</p></article>
          </section>

          <section className="dashboard-grid">
            <article className="panel spending-panel"><div className="panel-header"><div><p className="eyebrow">SPENDING BREAKDOWN</p><h2>カテゴリ別の支出</h2></div></div>
              {categories.length ? <div className="spending-body"><div className="donut" style={{ background: donutBackground }} role="img" aria-label={`支出合計${yen.format(totals.expense)}`}><div><small>支出合計</small><strong>{yen.format(totals.expense)}</strong><span>今月</span></div></div><div className="category-list">{categories.map((item) => <button key={item.name} onClick={() => { setQuery(item.name); goTo("transactions"); }}><i style={{ background: item.color }}></i><span><b>{item.name}</b><small>{item.percent}%</small></span><strong>{yen.format(item.value)}</strong></button>)}</div></div> : <EmptyState text="支出を登録すると、カテゴリ別の内訳が表示されます。" action={() => setModalOpen(true)} />}
            </article>
            <article className="panel cashflow-panel"><div className="panel-header"><div><p className="eyebrow">6 MONTHS</p><h2>収支の推移</h2></div><div className="legend"><span><i className="income-dot"></i>収入</span><span><i className="expense-dot"></i>支出</span></div></div>
              <div className="chart"><div className="grid-line g1"><span>{shortYen.format(chartMax)}</span></div><div className="grid-line g2"></div><div className="grid-line g3"></div><div className="grid-line g4"><span>0</span></div><div className="bars">{sixMonths.map((month) => <div className="bar-group" key={month.label}><div className="bar-pair"><i className="income-bar" style={{ height: `${month.income / chartMax * 100}%` }}></i><i className="expense-bar" style={{ height: `${month.expense / chartMax * 100}%` }}></i></div><span>{month.label}</span></div>)}</div></div><p className="chart-summary">{monthIndex + 1}月は収入{yen.format(totals.income)}、支出{yen.format(totals.expense)}です。</p>
            </article>
          </section>

          <section className="lower-grid"><article id="transactions" className="panel transactions-panel section-anchor"><div className="panel-header"><div><p className="eyebrow">RECENT ACTIVITY</p><h2>{monthIndex + 1}月の取引</h2></div><button className="filter-button" onClick={() => setModalOpen(true)}>＋ 追加</button></div>
            {loading ? <div className="loading-state">取引を読み込んでいます…</div> : filteredTransactions.length ? <div className="transaction-list">{filteredTransactions.map((item) => <div className="transaction" key={item.id}><span className="transaction-mark" style={{ background: `${categoryColors[item.category] ?? categoryColors.その他}2e` }}>{item.category.slice(0, 1)}</span><span className="transaction-info"><strong>{item.title}</strong><small>{item.note || item.category} · {formatDate(item.occurredOn)}</small></span><span className="transaction-category">{item.category}</span><strong className={item.kind}>{item.kind === "income" ? "+" : "−"}{yen.format(item.amountMinor).replace("￥", "¥")}</strong><button className="delete-transaction" aria-label={`${item.title}を削除`} onClick={() => void deleteTransaction(item)}>×</button></div>)}</div> : <EmptyState text={query ? "検索条件に一致する取引がありません。" : "まだ取引がありません。最初の収入や支出を記録しましょう。"} action={() => setModalOpen(true)} />}
          </article>
            <aside className="side-stack"><article id="subscriptions" className="panel subscription-panel section-anchor"><div className="panel-header compact"><div><p className="eyebrow">SUBSCRIPTIONS</p><h2>次回の請求</h2></div></div><EmptyState text="サブスクリプションの登録機能は次のアップデートで追加します。" /></article><article id="budget" className="panel budget-panel section-anchor"><div className="panel-header compact"><div><p className="eyebrow">BUDGET WATCH</p><h2>予算アラート</h2></div></div><EmptyState text="予算を設定すると、使いすぎをここでお知らせします。" /></article></aside>
          </section>
        </div>
      </section>

      <nav className="mobile-nav"><button className={active === "overview" ? "active" : ""} onClick={() => goTo("overview")}><span>⌂</span>ホーム</button><button className={active === "transactions" ? "active" : ""} onClick={() => goTo("transactions")}><span>↕</span>取引</button><button className="mobile-add" onClick={() => setModalOpen(true)}>＋</button><button onClick={() => goTo("subscriptions")}><span>↻</span>サブスク</button><button onClick={() => goTo("budget")}><span>◎</span>予算</button></nav>

      {modalOpen && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setModalOpen(false); }}><section className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><button className="modal-close" aria-label="閉じる" onClick={() => setModalOpen(false)}>×</button><p className="eyebrow">QUICK ENTRY</p><h2 id="modal-title">新しい取引を記録</h2><p>入力した内容は保存され、すべての集計へ反映されます。</p>
        <div className="type-switch"><button className={type === "expense" ? "active" : ""} onClick={() => setType("expense")}>支出</button><button className={type === "income" ? "active" : ""} onClick={() => setType("income")}>収入</button></div>
        <form onSubmit={addTransaction}><label>内容<input name="title" autoFocus required maxLength={80} placeholder="例：スーパーで買い物" /></label><label>金額<div className="amount-input"><span>¥</span><input name="amount" required type="number" min="1" max="999999999" placeholder="0" /></div></label><div className="form-grid"><label>日付<input name="occurredOn" required type="date" defaultValue="2026-08-06" /></label><label>カテゴリ<select name="category" defaultValue={type === "income" ? "収入" : "食費"}>{type === "income" && <option>収入</option>}<option>食費</option><option>住まい</option><option>暮らし</option><option>交通</option><option>交際費</option><option>医療</option><option>その他</option></select></label></div><label>メモ（任意）<input name="note" maxLength={160} placeholder="補足を入力" /></label>{error && <div className="form-error" role="alert">{error}</div>}<div className="form-actions"><button type="button" onClick={() => setModalOpen(false)}>キャンセル</button><button className="save-button" disabled={saving} type="submit">{saving ? "保存中…" : "記録する →"}</button></div></form>
      </section></div>}
      {toast && <div className="toast" role="status"><span>✓</span>{toast}</div>}
    </main>
  );
}

function EmptyState({ text, action }: { text: string; action?: () => void }) {
  return <div className="empty-state"><span>＋</span><p>{text}</p>{action && <button onClick={action}>取引を追加</button>}</div>;
}
