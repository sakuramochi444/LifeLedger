"use client";

import { FormEvent, useMemo, useState } from "react";

type Transaction = {
  id: number;
  title: string;
  note: string;
  category: string;
  date: string;
  amount: number;
  kind: "income" | "expense";
  color: string;
  mark: string;
};

const initialTransactions: Transaction[] = [
  { id: 1, title: "給与", note: "8月分", category: "収入", date: "8月25日", amount: 385000, kind: "income", color: "#dcefe8", mark: "給" },
  { id: 2, title: "無印良品", note: "収納用品", category: "暮らし", date: "8月24日", amount: 5680, kind: "expense", color: "#f2e5d8", mark: "暮" },
  { id: 3, title: "成城石井", note: "週末の買い物", category: "食費", date: "8月23日", amount: 4280, kind: "expense", color: "#f6e6a8", mark: "食" },
  { id: 4, title: "JR東日本", note: "交通系ICチャージ", category: "交通", date: "8月22日", amount: 5000, kind: "expense", color: "#dfe8f3", mark: "交" },
  { id: 5, title: "ドトールコーヒー", note: "打ち合わせ", category: "交際費", date: "8月21日", amount: 780, kind: "expense", color: "#eadfed", mark: "交" },
];

const categories = [
  { name: "住まい", value: 92000, percent: 42, color: "#ef684f" },
  { name: "食費", value: 42800, percent: 20, color: "#f1ad4b" },
  { name: "暮らし", value: 31600, percent: 14, color: "#1b4b44" },
  { name: "交通", value: 22400, percent: 10, color: "#6f91ae" },
  { name: "その他", value: 30200, percent: 14, color: "#d5cec1" },
];

const months = ["6月", "7月", "8月", "9月", "10月", "11月"];
const income = [328, 352, 338, 366, 349, 385];
const expense = [245, 272, 228, 296, 264, 219];

const yen = new Intl.NumberFormat("ja-JP", { style: "currency", currency: "JPY", maximumFractionDigits: 0 });

export default function Home() {
  const [active, setActive] = useState("overview");
  const [monthIndex, setMonthIndex] = useState(7);
  const [transactions, setTransactions] = useState(initialTransactions);
  const [modalOpen, setModalOpen] = useState(false);
  const [type, setType] = useState<"expense" | "income">("expense");
  const [toast, setToast] = useState("");

  const monthLabel = `${monthIndex + 1}月`;
  const totals = useMemo(() => {
    const addedIncome = transactions.slice(initialTransactions.length).filter((t) => t.kind === "income").reduce((sum, t) => sum + t.amount, 0);
    const addedExpense = transactions.slice(initialTransactions.length).filter((t) => t.kind === "expense").reduce((sum, t) => sum + t.amount, 0);
    return { income: 385000 + addedIncome, expense: 219000 + addedExpense };
  }, [transactions]);

  const goTo = (id: string) => {
    setActive(id);
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const addTransaction = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const title = String(data.get("title") || "").trim();
    const amount = Number(data.get("amount"));
    const category = String(data.get("category") || "その他");
    if (!title || !amount) return;
    setTransactions((current) => [
      { id: Date.now(), title, note: "たった今追加", category, date: "8月26日", amount, kind: type, color: type === "income" ? "#dcefe8" : "#f2e5d8", mark: category.slice(0, 1) },
      ...current,
    ]);
    setModalOpen(false);
    setToast(`${title}を記録しました`);
    window.setTimeout(() => setToast(""), 2600);
  };

  return (
    <main className="app-shell">
      <aside className="sidebar" aria-label="メインナビゲーション">
        <a className="brand" href="#overview" onClick={() => setActive("overview")}>
          <span className="brand-symbol" aria-hidden="true"><i></i><i></i><i></i></span>
          <span>LifeLedger</span>
        </a>
        <nav className="side-nav">
          <p className="nav-label">メニュー</p>
          <button className={active === "overview" ? "active" : ""} onClick={() => goTo("overview")}><span>⌂</span>ホーム</button>
          <button className={active === "transactions" ? "active" : ""} onClick={() => goTo("transactions")}><span>↕</span>取引</button>
          <button className={active === "subscriptions" ? "active" : ""} onClick={() => goTo("subscriptions")}><span>↻</span>サブスク</button>
          <button className={active === "budget" ? "active" : ""} onClick={() => goTo("budget")}><span>◎</span>予算・レポート</button>
          <p className="nav-label secondary">管理</p>
          <button onClick={() => setToast("設定画面は次のアップデートで追加予定です")}><span>⚙</span>設定</button>
        </nav>
        <div className="sidebar-card">
          <span className="card-doodle" aria-hidden="true">✦</span>
          <p>今月の記録</p>
          <strong>あと5日</strong>
          <small>こまめな記録が、<br />未来の余白をつくります。</small>
        </div>
        <div className="profile">
          <span className="avatar">田</span>
          <span><strong>田中 ゆい</strong><small>個人の家計</small></span>
          <button aria-label="アカウントメニュー">•••</button>
        </div>
      </aside>

      <section className="workspace">
        <header className="topbar">
          <div className="mobile-brand"><span className="brand-symbol"><i></i><i></i><i></i></span>LifeLedger</div>
          <label className="search"><span>⌕</span><input aria-label="取引を検索" placeholder="取引を検索..." /></label>
          <div className="top-actions">
            <button className="icon-button" aria-label="通知"><span>♢</span><i></i></button>
            <button className="add-button" onClick={() => setModalOpen(true)}><span>＋</span>取引を追加</button>
          </div>
        </header>

        <div className="content">
          <section id="overview" className="intro section-anchor">
            <div>
              <p className="eyebrow">MONTHLY OVERVIEW</p>
              <h1>おかえりなさい、ゆいさん。</h1>
              <p className="intro-copy">今月も、ちょうどいい暮らしを整えていきましょう。</p>
            </div>
            <div className="month-switcher" aria-label="対象月">
              <button aria-label="前の月" onClick={() => setMonthIndex((i) => Math.max(0, i - 1))}>‹</button>
              <strong>2026年 {monthLabel}</strong>
              <button aria-label="次の月" onClick={() => setMonthIndex((i) => Math.min(11, i + 1))}>›</button>
            </div>
          </section>

          <section className="kpi-grid" aria-label="今月の概要">
            <article className="kpi-card balance-card">
              <div className="card-heading"><span>今月の収支</span><b className="trend positive">↗ 12.4%</b></div>
              <strong className="kpi-value">{yen.format(totals.income - totals.expense)}</strong>
              <p>先月より <b>+18,420円</b></p>
              <span className="balance-orbit" aria-hidden="true"></span>
            </article>
            <article className="kpi-card">
              <div className="card-heading"><span>収入</span><i className="metric-icon income-icon">↙</i></div>
              <strong className="kpi-value">{yen.format(totals.income)}</strong>
              <p><b className="green">＋36,000円</b> 前月比</p>
            </article>
            <article className="kpi-card">
              <div className="card-heading"><span>支出</span><i className="metric-icon expense-icon">↗</i></div>
              <strong className="kpi-value">{yen.format(totals.expense)}</strong>
              <p><b className="coral">−17,580円</b> 前月比</p>
            </article>
            <article className="kpi-card">
              <div className="card-heading"><span>予算残</span><i className="metric-icon budget-icon">◔</i></div>
              <strong className="kpi-value">{yen.format(41000)}</strong>
              <div className="mini-progress"><span style={{ width: "84%" }}></span></div>
              <p>予算の <b>84%</b> を使用</p>
            </article>
          </section>

          <section className="dashboard-grid">
            <article className="panel spending-panel">
              <div className="panel-header">
                <div><p className="eyebrow">SPENDING BREAKDOWN</p><h2>カテゴリ別の支出</h2></div>
                <button className="text-button" onClick={() => goTo("transactions")}>すべて見る <span>→</span></button>
              </div>
              <div className="spending-body">
                <div className="donut" role="img" aria-label="支出合計21万9千円。住まい42%、食費20%、暮らし14%、交通10%、その他14%">
                  <div><small>支出合計</small><strong>¥219,000</strong><span>今月</span></div>
                </div>
                <div className="category-list">
                  {categories.map((item) => (
                    <button key={item.name} onClick={() => { setToast(`${item.name}の明細を表示します`); goTo("transactions"); }}>
                      <i style={{ background: item.color }}></i><span><b>{item.name}</b><small>{item.percent}%</small></span><strong>{yen.format(item.value)}</strong>
                    </button>
                  ))}
                </div>
              </div>
            </article>

            <article className="panel cashflow-panel">
              <div className="panel-header">
                <div><p className="eyebrow">6 MONTHS</p><h2>収支の推移</h2></div>
                <div className="legend"><span><i className="income-dot"></i>収入</span><span><i className="expense-dot"></i>支出</span></div>
              </div>
              <div className="chart" aria-label="過去6か月の収支推移">
                <div className="grid-line g1"><span>40万</span></div><div className="grid-line g2"><span>30万</span></div><div className="grid-line g3"><span>20万</span></div><div className="grid-line g4"><span>10万</span></div>
                <div className="bars">
                  {months.map((month, index) => (
                    <div className="bar-group" key={month}><div className="bar-pair"><i className="income-bar" style={{ height: `${income[index] / 4}%` }}></i><i className="expense-bar" style={{ height: `${expense[index] / 4}%` }}></i></div><span>{month}</span></div>
                  ))}
                </div>
              </div>
              <p className="chart-summary">8月は収入385,000円、支出219,000円。前月より収支が18,420円改善しています。</p>
            </article>
          </section>

          <section className="lower-grid">
            <article id="transactions" className="panel transactions-panel section-anchor">
              <div className="panel-header">
                <div><p className="eyebrow">RECENT ACTIVITY</p><h2>最近の取引</h2></div>
                <button className="filter-button" onClick={() => setToast("新しい順で表示しています")}>新しい順⌄</button>
              </div>
              <div className="transaction-list">
                {transactions.slice(0, 5).map((transaction) => (
                  <button className="transaction" key={transaction.id} onClick={() => setToast(`${transaction.title}の詳細を表示します`)}>
                    <span className="transaction-mark" style={{ background: transaction.color }}>{transaction.mark}</span>
                    <span className="transaction-info"><strong>{transaction.title}</strong><small>{transaction.note} · {transaction.date}</small></span>
                    <span className="transaction-category">{transaction.category}</span>
                    <strong className={transaction.kind}>{transaction.kind === "income" ? "+" : "−"}{yen.format(transaction.amount).replace("￥", "¥")}</strong>
                  </button>
                ))}
              </div>
              <button className="full-link" onClick={() => setToast("すべての取引を表示します")}>すべての取引を見る <span>→</span></button>
            </article>

            <aside className="side-stack">
              <article id="subscriptions" className="panel subscription-panel section-anchor">
                <div className="panel-header compact"><div><p className="eyebrow">UPCOMING</p><h2>次回の請求</h2></div><button aria-label="サブスクリプションをすべて表示">→</button></div>
                <div className="subscription-item"><span className="service-mark netflix">N</span><span><strong>Netflix</strong><small>8月28日 · あと2日</small></span><b>¥1,490</b></div>
                <div className="subscription-item"><span className="service-mark notion">N</span><span><strong>Notion Plus</strong><small>9月1日 · あと6日</small></span><b>¥1,650</b></div>
                <div className="subscription-total"><span>月額固定費</span><strong>¥12,840<small>/ 月</small></strong></div>
              </article>

              <article id="budget" className="panel budget-panel section-anchor">
                <div className="panel-header compact"><div><p className="eyebrow">BUDGET WATCH</p><h2>予算アラート</h2></div><span className="alert-count">2</span></div>
                <div className="budget-row"><div><span>食費</span><b>86%</b></div><div className="budget-track"><i style={{ width: "86%" }}></i></div><small>¥42,800 / ¥50,000</small></div>
                <div className="budget-row danger"><div><span>交際費</span><b>104%</b></div><div className="budget-track"><i style={{ width: "100%" }}></i></div><small>¥20,800 / ¥20,000</small></div>
              </article>
            </aside>
          </section>
        </div>
      </section>

      <nav className="mobile-nav" aria-label="モバイルナビゲーション">
        <button className={active === "overview" ? "active" : ""} onClick={() => goTo("overview")}><span>⌂</span>ホーム</button>
        <button className={active === "transactions" ? "active" : ""} onClick={() => goTo("transactions")}><span>↕</span>取引</button>
        <button className="mobile-add" onClick={() => setModalOpen(true)} aria-label="取引を追加">＋</button>
        <button className={active === "subscriptions" ? "active" : ""} onClick={() => goTo("subscriptions")}><span>↻</span>サブスク</button>
        <button className={active === "budget" ? "active" : ""} onClick={() => goTo("budget")}><span>◎</span>予算</button>
      </nav>

      {modalOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setModalOpen(false); }}>
          <section className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
            <button className="modal-close" aria-label="閉じる" onClick={() => setModalOpen(false)}>×</button>
            <p className="eyebrow">QUICK ENTRY</p><h2 id="modal-title">新しい取引を記録</h2><p>3つの項目だけで、すぐに家計へ反映できます。</p>
            <div className="type-switch"><button className={type === "expense" ? "active" : ""} onClick={() => setType("expense")}>支出</button><button className={type === "income" ? "active" : ""} onClick={() => setType("income")}>収入</button></div>
            <form onSubmit={addTransaction}>
              <label>内容<input name="title" autoFocus required placeholder="例：スーパーで買い物" /></label>
              <label>金額<div className="amount-input"><span>¥</span><input name="amount" required type="number" min="1" placeholder="0" /></div></label>
              <label>カテゴリ<select name="category" defaultValue="食費"><option>食費</option><option>暮らし</option><option>交通</option><option>交際費</option><option>収入</option><option>その他</option></select></label>
              <div className="form-actions"><button type="button" onClick={() => setModalOpen(false)}>キャンセル</button><button className="save-button" type="submit">記録する →</button></div>
            </form>
          </section>
        </div>
      )}
      {toast && <div className="toast" role="status"><span>✓</span>{toast}</div>}
    </main>
  );
}
