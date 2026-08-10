"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import PushNotificationControl from "./push-notification-control";

type Tab = "overview" | "transactions" | "subscriptions" | "budget" | "reports";
type ModalKind = "transaction" | "subscription" | "budget" | "account" | "recurring" | null;
type Transaction = { id: string; title: string; note: string; category: string; occurredOn: string; amountMinor: number; kind: "income" | "expense"; accountId: string | null; recurringId: string | null; createdAt: string };
type Subscription = { id: string; name: string; amountMinor: number; billingDay: number; category: string; isActive: boolean; createdAt: string };
type Budget = { id: string; category: string; limitMinor: number; createdAt: string; updatedAt: string };
type Account = { id: string; name: string; type: "cash" | "bank" | "credit_card" | "e_money"; openingBalanceMinor: number; closingDay: number | null; billingDay: number | null; paymentAccountId: string | null; isActive: boolean; createdAt: string };
type RecurringTransaction = { id: string; title: string; note: string; category: string; amountMinor: number; kind: "income" | "expense"; accountId: string | null; frequency: "weekly" | "monthly"; dayOfMonth: number | null; weekday: number | null; nextRunOn: string; isActive: boolean; createdAt: string };
type CustomCategory = { id: string; name: string; kind: "income" | "expense"; color: string; createdAt: string };
type HiddenCategory = { id: string; name: string; kind: "income" | "expense"; createdAt: string };
type EditTarget =
  | { kind: "transaction"; item: Transaction }
  | { kind: "subscription"; item: Subscription }
  | { kind: "budget"; item: Budget }
  | { kind: "account"; item: Account }
  | { kind: "recurring"; item: RecurringTransaction };
type Settings = {
  displayName: string;
  lifeStage: "general" | "student" | "working" | "family";
  theme: "system" | "light" | "dark";
  accent: "forest" | "coral" | "amber" | "blue";
  compactMode: boolean;
  hideAmounts: boolean;
  monthStartDay: number;
  defaultKind: "expense" | "income";
  defaultTab: Tab;
  budgetAlerts: boolean;
  budgetAlertPercent: number;
  billReminders: boolean;
  weeklySummary: boolean;
};

const defaultSettings: Settings = {
  displayName: "", lifeStage: "general", theme: "system", accent: "forest", compactMode: false, hideAmounts: false,
  monthStartDay: 1, defaultKind: "expense", defaultTab: "overview", budgetAlerts: true,
  budgetAlertPercent: 80, billReminders: true, weeklySummary: false,
};
const expenseCategories = ["食費", "住まい", "暮らし", "交通", "交際費", "医療", "学費", "教材・研究", "サークル", "その他"];
const incomeCategories = ["給与", "アルバイト", "仕送り", "奨学金", "その他収入"];
const categoryColors: Record<string, string> = {
  住まい: "#ef684f", 食費: "#f1ad4b", 暮らし: "#1b4b44", 交通: "#6f91ae",
  交際費: "#9a75a3", 医療: "#6aa18d", 学費: "#c98652", "教材・研究": "#538a82",
  サークル: "#9673a5", 給与: "#62a488", アルバイト: "#3d9279", 仕送り: "#5a88aa",
  奨学金: "#7a7fb2", その他収入: "#79a184", 収入: "#62a488", その他: "#d5cec1",
};
const accountTypeLabels: Record<Account["type"], string> = {
  cash: "現金", bank: "銀行口座", credit_card: "クレジットカード", e_money: "電子マネー",
};
const navItems: { id: Tab; icon: string; label: string }[] = [
  { id: "overview", icon: "⌂", label: "ホーム" },
  { id: "transactions", icon: "⇄", label: "取引" },
  { id: "subscriptions", icon: "↻", label: "定期購入" },
  { id: "budget", icon: "◎", label: "予算" },
  { id: "reports", icon: "▤", label: "年間" },
];
const yen = new Intl.NumberFormat("ja-JP", { style: "currency", currency: "JPY", maximumFractionDigits: 0 });
const shortYen = new Intl.NumberFormat("ja-JP", { notation: "compact", maximumFractionDigits: 1 });

function formatDate(value: string) {
  const date = new Date(`${value}T00:00:00`);
  return `${date.getMonth() + 1}月${date.getDate()}日`;
}

async function readJson<T>(response: Response): Promise<T> {
  const body = await response.json() as T & { error?: string };
  if (!response.ok) throw new Error(body.error || "データを処理できませんでした。");
  return body;
}

export default function Home() {
  const now = useMemo(() => new Date(), []);
  const [active, setActive] = useState<Tab>("overview");
  const [year] = useState(now.getFullYear());
  const [monthIndex, setMonthIndex] = useState(now.getMonth());
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [recurringTransactions, setRecurringTransactions] = useState<RecurringTransaction[]>([]);
  const [customCategories, setCustomCategories] = useState<CustomCategory[]>([]);
  const [hiddenCategories, setHiddenCategories] = useState<HiddenCategory[]>([]);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [newCategoryKind, setNewCategoryKind] = useState<"expense" | "income">("expense");
  const [settings, setSettings] = useState<Settings>(defaultSettings);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [modal, setModal] = useState<ModalKind>(null);
  const [editing, setEditing] = useState<EditTarget | null>(null);
  const [type, setType] = useState<"expense" | "income">("expense");
  const [toast, setToast] = useState("");
  const [query, setQuery] = useState("");
  const [accountFilter, setAccountFilter] = useState("all");
  const [reportYear, setReportYear] = useState(now.getFullYear());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const tabTouched = useRef(false);

  const showToast = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 2600);
  };

  const selectTab = (tab: Tab) => {
    tabTouched.current = true;
    setActive(tab);
    setError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const loadData = async () => {
    setLoading(true);
    setError("");
    try {
      const [transactionData, appData] = await Promise.all([
        fetch("/api/transactions", { cache: "no-store", credentials: "same-origin" }).then((response) => readJson<{ transactions: Transaction[] }>(response)),
        fetch("/api/app-data", { cache: "no-store", credentials: "same-origin" }).then((response) => readJson<{ subscriptions: Subscription[]; budgets: Budget[]; accounts: Account[]; recurringTransactions: RecurringTransaction[]; categories: CustomCategory[]; hiddenCategories: HiddenCategory[]; settings: Settings }>(response)),
      ]);
      setTransactions(transactionData.transactions ?? []);
      setSubscriptions(appData.subscriptions ?? []);
      setBudgets(appData.budgets ?? []);
      setAccounts(appData.accounts ?? []);
      setRecurringTransactions(appData.recurringTransactions ?? []);
      setCustomCategories(appData.categories ?? []);
      setHiddenCategories(appData.hiddenCategories ?? []);
      setSettings(appData.settings ?? defaultSettings);
      setType((appData.settings ?? defaultSettings).defaultKind);
      if (!tabTouched.current) {
        const requestedTab = new URLSearchParams(window.location.search).get("tab") as Tab | null;
        setActive(requestedTab && navItems.some((item) => item.id === requestedTab) ? requestedTab : (appData.settings ?? defaultSettings).defaultTab);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "データを読み込めませんでした。");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const loadTimer = window.setTimeout(() => void loadData(), 0);
    return () => window.clearTimeout(loadTimer);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = settings.theme;
    root.dataset.accent = settings.accent;
    root.dataset.compact = String(settings.compactMode);
    root.dataset.hideAmounts = String(settings.hideAmounts);
  }, [settings]);

  const selectedMonth = `${monthIndex + 1}`.padStart(2, "0");
  const expenseCategoryOptions = useMemo(() => [...expenseCategories.filter((name) => !hiddenCategories.some((item) => item.kind === "expense" && item.name === name)), ...customCategories.filter((item) => item.kind === "expense").map((item) => item.name)], [customCategories, hiddenCategories]);
  const incomeCategoryOptions = useMemo(() => [...incomeCategories.filter((name) => !hiddenCategories.some((item) => item.kind === "income" && item.name === name)), ...customCategories.filter((item) => item.kind === "income").map((item) => item.name)], [customCategories, hiddenCategories]);
  const categoryColorMap = useMemo(() => ({ ...categoryColors, ...Object.fromEntries(customCategories.map((item) => [item.name, item.color])) }), [customCategories]);
  const monthTransactions = useMemo(() => transactions.filter((item) => item.occurredOn.startsWith(`${year}-${selectedMonth}`)), [transactions, selectedMonth, year]);
  const totals = useMemo(() => ({
    income: monthTransactions.filter((item) => item.kind === "income").reduce((sum, item) => sum + item.amountMinor, 0),
    expense: monthTransactions.filter((item) => item.kind === "expense").reduce((sum, item) => sum + item.amountMinor, 0),
  }), [monthTransactions]);
  const filteredTransactions = useMemo(() => monthTransactions.filter((item) => {
    const matchesText = `${item.title} ${item.note} ${item.category}`.toLowerCase().includes(query.toLowerCase());
    return matchesText && (accountFilter === "all" || item.accountId === accountFilter);
  }), [monthTransactions, query, accountFilter]);
  const accountNames = useMemo(() => new Map(accounts.map((account) => [account.id, account.name])), [accounts]);
  const categoryTotals = useMemo(() => {
    const amounts = new Map<string, number>();
    monthTransactions.filter((item) => item.kind === "expense").forEach((item) => amounts.set(item.category, (amounts.get(item.category) ?? 0) + item.amountMinor));
    return [...amounts.entries()].map(([name, value]) => ({ name, value, percent: totals.expense ? Math.round(value / totals.expense * 100) : 0, color: categoryColorMap[name] ?? categoryColors.その他 })).sort((a, b) => b.value - a.value);
  }, [monthTransactions, totals.expense, categoryColorMap]);
  const donutBackground = categoryTotals.length ? `conic-gradient(${categoryTotals.reduce<string[]>((parts, item, index) => { const start = categoryTotals.slice(0, index).reduce((sum, entry) => sum + entry.percent, 0); parts.push(`${item.color} ${start}% ${Math.min(100, start + item.percent)}%`); return parts; }, []).join(",")})` : "#e8e3da";
  const sixMonths = useMemo(() => Array.from({ length: 6 }, (_, index) => {
    const date = new Date(year, monthIndex - 5 + index, 1);
    const key = `${date.getFullYear()}-${`${date.getMonth() + 1}`.padStart(2, "0")}`;
    const rows = transactions.filter((item) => item.occurredOn.startsWith(key));
    return { label: `${date.getMonth() + 1}月`, income: rows.filter((item) => item.kind === "income").reduce((sum, item) => sum + item.amountMinor, 0), expense: rows.filter((item) => item.kind === "expense").reduce((sum, item) => sum + item.amountMinor, 0) };
  }), [transactions, monthIndex, year]);
  const chartMax = Math.max(1, ...sixMonths.flatMap((item) => [item.income, item.expense]));
  const subscriptionTotal = subscriptions.filter((item) => item.isActive).reduce((sum, item) => sum + item.amountMinor, 0);
  const recurringExpenseCount = recurringTransactions.filter((item) => item.isActive && item.kind === "expense").length;
  const recurringExpenseMonthlyTotal = recurringTransactions
    .filter((item) => item.isActive && item.kind === "expense")
    .reduce((sum, item) => sum + (item.frequency === "weekly" ? Math.round(item.amountMinor * 52 / 12) : item.amountMinor), 0);
  const fixedCostTotal = subscriptionTotal + recurringExpenseMonthlyTotal;
  const reportTransactions = useMemo(() => transactions.filter((item) => item.occurredOn.startsWith(`${reportYear}-`)), [transactions, reportYear]);
  const annualTotals = useMemo(() => ({
    income: reportTransactions.filter((item) => item.kind === "income").reduce((sum, item) => sum + item.amountMinor, 0),
    expense: reportTransactions.filter((item) => item.kind === "expense").reduce((sum, item) => sum + item.amountMinor, 0),
  }), [reportTransactions]);
  const annualMonths = useMemo(() => Array.from({ length: 12 }, (_, index) => {
    const key = `${reportYear}-${`${index + 1}`.padStart(2, "0")}`;
    const rows = reportTransactions.filter((item) => item.occurredOn.startsWith(key));
    return { label: `${index + 1}月`, income: rows.filter((item) => item.kind === "income").reduce((sum, item) => sum + item.amountMinor, 0), expense: rows.filter((item) => item.kind === "expense").reduce((sum, item) => sum + item.amountMinor, 0) };
  }), [reportTransactions, reportYear]);
  const annualMax = Math.max(1, ...annualMonths.flatMap((item) => [item.income, item.expense]));
  const annualCategories = useMemo(() => {
    const values = new Map<string, number>();
    reportTransactions.filter((item) => item.kind === "expense").forEach((item) => values.set(item.category, (values.get(item.category) ?? 0) + item.amountMinor));
    return [...values.entries()].map(([name, value]) => ({ name, value, percent: annualTotals.expense ? Math.round(value / annualTotals.expense * 100) : 0 })).sort((a, b) => b.value - a.value);
  }, [reportTransactions, annualTotals.expense]);
  const accountBalances = useMemo(() => accounts.map((account) => {
    const rows = transactions.filter((item) => item.accountId === account.id);
    const movement = rows.reduce((sum, item) => sum + (account.type === "credit_card"
      ? (item.kind === "expense" ? item.amountMinor : -item.amountMinor)
      : (item.kind === "income" ? item.amountMinor : -item.amountMinor)), 0);
    return { ...account, balance: account.openingBalanceMinor + movement };
  }), [accounts, transactions]);
  const totalAssets = useMemo(() => accountBalances
    .filter((account) => account.isActive && account.type !== "credit_card")
    .reduce((sum, account) => sum + account.balance, 0), [accountBalances]);
  const assetAccountCount = accountBalances.filter((account) => account.isActive && account.type !== "credit_card").length;
  const amount = (value: number) => settings.hideAmounts ? "••••" : yen.format(value);

  const openAdd = (kind?: Exclude<ModalKind, null>) => {
    const next = kind ?? (active === "subscriptions" ? "subscription" : active === "budget" ? "budget" : active === "reports" ? "recurring" : "transaction");
    if (next === "transaction") setType(settings.defaultKind);
    setEditing(null);
    setError("");
    setModal(next);
  };

  const openEdit = (target: EditTarget) => {
    setEditing(target);
    if (target.kind === "transaction" || target.kind === "recurring") setType(target.item.kind);
    setError("");
    setModal(target.kind);
  };

  const closeModal = () => {
    setModal(null);
    setEditing(null);
    setError("");
  };

  const addTransaction = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const payload = { title: String(data.get("title") || "").trim(), note: String(data.get("note") || "").trim(), category: String(data.get("category") || "その他"), occurredOn: String(data.get("occurredOn") || ""), amountMinor: Number(data.get("amount")), kind: type, accountId: String(data.get("accountId") || "") || null };
    const edit = editing?.kind === "transaction" ? editing.item : null;
    setSaving(true); setError("");
    try {
      const body = await fetch("/api/transactions", { method: edit ? "PATCH" : "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...payload, id: edit?.id }) }).then((response) => readJson<{ transaction: Transaction }>(response));
      setTransactions((current) => edit ? current.map((item) => item.id === edit.id ? body.transaction : item) : [body.transaction, ...current]);
      setMonthIndex(Number(payload.occurredOn.slice(5, 7)) - 1);
      form.reset(); closeModal(); showToast(edit ? `${payload.title}を更新しました` : `${payload.title}を記録しました`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "保存できませんでした。"); }
    finally { setSaving(false); }
  };

  const addSubscription = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const edit = editing?.kind === "subscription" ? editing.item : null;
    setSaving(true); setError("");
    try {
      const body = await fetch("/api/app-data", { method: edit ? "PATCH" : "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ resource: "subscription", id: edit?.id, name: data.get("name"), amountMinor: Number(data.get("amount")), billingDay: Number(data.get("billingDay")), category: data.get("category") }) }).then((response) => readJson<{ subscription: Subscription }>(response));
      setSubscriptions((current) => (edit ? current.map((item) => item.id === edit.id ? body.subscription : item) : [...current, body.subscription]).sort((a, b) => a.billingDay - b.billingDay));
      form.reset(); closeModal(); showToast(edit ? "定期購入を更新しました" : "定期購入を追加しました");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "保存できませんでした。"); }
    finally { setSaving(false); }
  };

  const addBudget = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const edit = editing?.kind === "budget" ? editing.item : null;
    setSaving(true); setError("");
    try {
      const body = await fetch("/api/app-data", { method: edit ? "PATCH" : "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ resource: "budget", id: edit?.id, category: data.get("category"), limitMinor: Number(data.get("limit")) }) }).then((response) => readJson<{ budget: Budget }>(response));
      setBudgets((current) => (edit ? current.map((item) => item.id === edit.id ? body.budget : item) : [...current.filter((item) => item.category !== body.budget.category), body.budget]).sort((a, b) => a.category.localeCompare(b.category, "ja")));
      form.reset(); closeModal(); showToast(edit ? "予算を更新しました" : "予算を保存しました");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "保存できませんでした。"); }
    finally { setSaving(false); }
  };

  const addAccount = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const accountType = String(data.get("type"));
    const edit = editing?.kind === "account" ? editing.item : null;
    setSaving(true); setError("");
    try {
      const body = await fetch("/api/app-data", { method: edit ? "PATCH" : "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ resource: "account", id: edit?.id, name: data.get("name"), type: accountType, openingBalanceMinor: Number(data.get("openingBalance")), closingDay: accountType === "credit_card" ? Number(data.get("closingDay")) : null, billingDay: accountType === "credit_card" ? Number(data.get("billingDay")) : null, paymentAccountId: accountType === "credit_card" ? data.get("paymentAccountId") : null }) }).then((response) => readJson<{ account: Account }>(response));
      setAccounts((current) => edit ? current.map((item) => item.id === edit.id ? body.account : item) : [...current, body.account]);
      form.reset(); closeModal(); showToast(edit ? "口座・カードを更新しました" : "口座・カードを追加しました");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "保存できませんでした。"); }
    finally { setSaving(false); }
  };

  const addRecurring = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const edit = editing?.kind === "recurring" ? editing.item : null;
    setSaving(true); setError("");
    try {
      const body = await fetch("/api/app-data", { method: edit ? "PATCH" : "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ resource: "recurring", id: edit?.id, title: data.get("title"), note: data.get("note"), category: data.get("category"), amountMinor: Number(data.get("amount")), kind: type, accountId: data.get("accountId"), frequency: data.get("frequency"), nextRunOn: data.get("nextRunOn"), dayOfMonth: Number(String(data.get("nextRunOn")).slice(8, 10)) }) }).then((response) => readJson<{ recurringTransaction: RecurringTransaction }>(response));
      setRecurringTransactions((current) => (edit ? current.map((item) => item.id === edit.id ? body.recurringTransaction : item) : [...current, body.recurringTransaction]).sort((a, b) => a.nextRunOn.localeCompare(b.nextRunOn)));
      form.reset(); closeModal(); showToast(edit ? "定期取引を更新しました" : "定期取引を追加しました");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "保存できませんでした。"); }
    finally { setSaving(false); }
  };

  const importCsv = async (file: File) => {
    if (!file.name.toLowerCase().endsWith(".csv")) return showToast("CSVファイルを選択してください");
    setSaving(true); setError("");
    try {
      const csv = await file.text();
      const body = await fetch("/api/transactions/import", { method: "POST", credentials: "same-origin", headers: { "content-type": "text/csv; charset=utf-8" }, body: csv }).then((response) => readJson<{ imported: number }>(response));
      await loadData();
      showToast(`${body.imported}件を取り込みました`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "CSVを取り込めませんでした。"); }
    finally { setSaving(false); }
  };

  const exportCsv = () => {
    window.location.assign("/api/transactions/export");
  };

  const saveSettings = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true); setError("");
    try {
      const body = await fetch("/api/app-data", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ resource: "settings", ...settings }) }).then((response) => readJson<{ settings: Settings }>(response));
      setSettings(body.settings); setSettingsOpen(false); showToast("個人設定を保存しました");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "設定を保存できませんでした。"); }
    finally { setSaving(false); }
  };

  const addCategory = async () => {
    const name = newCategoryName.trim();
    if (!name) return setError("カテゴリ名を入力してください。");
    const standard = newCategoryKind === "expense" ? expenseCategories : incomeCategories;
    if (standard.includes(name)) return setError("標準カテゴリと同じ名前は追加できません。");
    setSaving(true); setError("");
    try {
      const colorPalette = ["#6f91ae", "#9a75a3", "#6aa18d", "#c98652", "#538a82", "#9673a5"];
      const body = await fetch("/api/app-data", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ resource: "category", name, kind: newCategoryKind, color: colorPalette[customCategories.length % colorPalette.length] }) }).then((response) => readJson<{ category: CustomCategory }>(response));
      setCustomCategories((current) => [...current, body.category]);
      setNewCategoryName("");
      showToast(`${name}を追加しました`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "カテゴリを追加できませんでした。"); }
    finally { setSaving(false); }
  };

  const removeCategory = async (item: CustomCategory) => {
    if (!window.confirm(`カテゴリ「${item.name}」を削除しますか？\n過去の取引に付いているカテゴリ名は残ります。`)) return;
    const response = await fetch(`/api/app-data?resource=category&id=${encodeURIComponent(item.id)}`, { method: "DELETE", credentials: "same-origin" });
    if (!response.ok) return showToast("カテゴリを削除できませんでした");
    setCustomCategories((current) => current.filter((category) => category.id !== item.id));
    showToast(`${item.name}を削除しました`);
  };

  const hideStandardCategory = async (name: string, kind: "expense" | "income") => {
    if (!window.confirm(`標準カテゴリ「${name}」を削除しますか？\n過去の取引に付いているカテゴリ名は残ります。`)) return;
    setSaving(true); setError("");
    try {
      const body = await fetch("/api/app-data", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ resource: "hidden-category", name, kind }) }).then((response) => readJson<{ hiddenCategory: HiddenCategory }>(response));
      setHiddenCategories((current) => current.some((item) => item.id === body.hiddenCategory.id) ? current : [...current, body.hiddenCategory]);
      showToast(`${name}を削除しました`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "カテゴリを削除できませんでした。"); }
    finally { setSaving(false); }
  };

  const restoreStandardCategory = async (item: HiddenCategory) => {
    const response = await fetch(`/api/app-data?resource=hidden-category&id=${encodeURIComponent(item.id)}`, { method: "DELETE", credentials: "same-origin" });
    if (!response.ok) return showToast("カテゴリを復元できませんでした");
    setHiddenCategories((current) => current.filter((category) => category.id !== item.id));
    showToast(`${item.name}を復元しました`);
  };

  const removeItem = async (resource: "subscription" | "budget" | "account" | "recurring", id: string, label: string) => {
    if (!window.confirm(`「${label}」を削除しますか？`)) return;
    const response = await fetch(`/api/app-data?resource=${resource}&id=${encodeURIComponent(id)}`, { method: "DELETE", credentials: "same-origin" });
    if (!response.ok) return showToast("削除できませんでした");
    if (resource === "subscription") setSubscriptions((current) => current.filter((item) => item.id !== id));
    if (resource === "budget") setBudgets((current) => current.filter((item) => item.id !== id));
    if (resource === "account") setAccounts((current) => current.filter((item) => item.id !== id));
    if (resource === "recurring") setRecurringTransactions((current) => current.filter((item) => item.id !== id));
    showToast("削除しました");
  };

  const removeTransaction = async (item: Transaction) => {
    if (!window.confirm(`「${item.title}」を削除しますか？`)) return;
    const response = await fetch(`/api/transactions?id=${encodeURIComponent(item.id)}`, { method: "DELETE", credentials: "same-origin" });
    if (response.ok) { setTransactions((current) => current.filter((row) => row.id !== item.id)); showToast("取引を削除しました"); }
    else showToast("削除できませんでした");
  };

  const topAddLabel = active === "subscriptions" ? "定期購入を追加" : active === "budget" ? "予算を追加" : active === "reports" ? "定期取引を追加" : "取引を追加";

  return (
    <main className="app-shell">
      <aside className="sidebar" aria-label="メインナビゲーション">
        <button className="brand" type="button" onClick={() => selectTab("overview")}><span className="brand-symbol" aria-hidden="true"><i></i><i></i><i></i></span><span>LifeLedger</span></button>
        <nav className="side-nav" role="tablist" aria-label="機能タブ"><p className="nav-label">メニュー</p>
          {navItems.map((item) => <button key={item.id} role="tab" aria-selected={active === item.id} className={active === item.id ? "active" : ""} onClick={() => selectTab(item.id)}><span>{item.icon}</span>{item.label}</button>)}
        </nav>
        <div className="sidebar-card"><span className="card-doodle">✦</span><p>今月の記録</p><strong>{monthTransactions.length}件</strong><small>こまめな記録が、<br />未来の余白をつくります。</small></div>
        <div className="profile"><span className="avatar">{settings.displayName.slice(0, 1) || "L"}</span><span><strong>{settings.displayName || "LifeLedger"}</strong><small>{settings.lifeStage === "student" ? "学生モード" : "家計を自分らしく管理"}</small></span></div>
      </aside>

      <section className="workspace">
        <header className="topbar">
          <div className="mobile-brand"><span className="brand-symbol"><i></i><i></i><i></i></span>LifeLedger</div>
          {active === "transactions" ? <label className="search"><span>⌕</span><input value={query} onChange={(event) => setQuery(event.target.value)} aria-label="取引を検索" placeholder="取引を検索..." /></label> : <div className="current-tab"><span>{navItems.find((item) => item.id === active)?.icon}</span>{navItems.find((item) => item.id === active)?.label}</div>}
          <div className="top-actions">
            <button className="add-button" onClick={() => openAdd()}><span>＋</span>{topAddLabel}</button>
            <button className="settings-shortcut" type="button" aria-label="個人設定を開く" aria-haspopup="dialog" onClick={() => { setError(""); setSettingsOpen(true); }}>⚙</button>
          </div>
        </header>

        <div className="content tab-content">
          {error && !modal && <div className="data-error" role="alert">{error}<button onClick={() => void loadData()}>再読み込み</button></div>}
          {loading ? <div className="loading-state">データを読み込んでいます…</div> : (
            <div role="tabpanel" aria-label={navItems.find((item) => item.id === active)?.label} key={active} className="tab-panel">
              {active === "overview" && <>
                <PageHeading eyebrow="MONTHLY OVERVIEW" title="暮らしのお金を、ひと目で。" copy="各機能はタブで整理。必要な情報だけに集中できます。">
                  <MonthSwitcher year={year} monthIndex={monthIndex} setMonthIndex={setMonthIndex} />
                </PageHeading>
                <section className="kpi-grid" aria-label="資産と今月の概要">
                  <article className="kpi-card balance-card"><div className="card-heading"><span>総資産</span><b className="trend positive">{assetAccountCount}口座</b></div><strong className="kpi-value private-amount">{amount(totalAssets)}</strong><p>現金・銀行・電子マネーの現在残高</p><span className="balance-orbit"></span></article>
                  <article className="kpi-card"><div className="card-heading"><span>収入</span><button className="icon-add" aria-label="収入を追加" onClick={() => { setType("income"); setModal("transaction"); }}>＋</button></div><strong className="kpi-value private-amount">{amount(totals.income)}</strong><p><b className="green">{monthTransactions.filter((item) => item.kind === "income").length}件</b> の収入</p></article>
                  <article className="kpi-card"><div className="card-heading"><span>支出</span><button className="icon-add coral-add" aria-label="支出を追加" onClick={() => { setType("expense"); setModal("transaction"); }}>＋</button></div><strong className="kpi-value private-amount">{amount(totals.expense)}</strong><p><b className="coral">{monthTransactions.filter((item) => item.kind === "expense").length}件</b> の支出</p></article>
                  <article className="kpi-card"><div className="card-heading"><span>今月の収支</span><b className={`trend ${totals.income - totals.expense >= 0 ? "positive" : "negative"}`}>{monthTransactions.length}件</b></div><strong className="kpi-value private-amount">{amount(totals.income - totals.expense)}</strong><p>今月の収入から支出を差し引いた金額</p></article>
                  <article className="kpi-card"><div className="card-heading"><span>固定費</span><button className="icon-add amber-add" aria-label="定期取引を追加" onClick={() => openAdd("recurring")}>＋</button></div><strong className="kpi-value private-amount">{amount(fixedCostTotal)}</strong><p>定期購入{subscriptions.length}件・定期取引{recurringExpenseCount}件（月額換算）</p></article>
                </section>
                <section className="dashboard-grid">
                  <article className="panel spending-panel"><PanelTitle eyebrow="SPENDING BREAKDOWN" title="カテゴリ別の支出" addLabel="支出を追加" onAdd={() => { setType("expense"); setModal("transaction"); }} />
                    {categoryTotals.length ? <div className="spending-body"><div className="donut" style={{ background: donutBackground }} role="img" aria-label={`支出合計${yen.format(totals.expense)}`}><div><small>支出合計</small><strong className="private-amount">{amount(totals.expense)}</strong><span>今月</span></div></div><div className="category-list">{categoryTotals.map((item) => <button key={item.name} onClick={() => { setQuery(item.name); selectTab("transactions"); }}><i style={{ background: item.color }}></i><span><b>{item.name}</b><small>{item.percent}%</small></span><strong className="private-amount">{amount(item.value)}</strong></button>)}</div></div> : <EmptyState text="支出を登録すると、カテゴリ別の内訳が表示されます。" label="支出を追加" action={() => { setType("expense"); setModal("transaction"); }} />}
                  </article>
                  <CashflowPanel sixMonths={sixMonths} chartMax={chartMax} monthIndex={monthIndex} income={totals.income} expense={totals.expense} amount={amount} />
                </section>
                <section className="overview-shortcuts">
                  <button onClick={() => selectTab("transactions")}><span>↕</span><b>取引を確認</b><small>{monthTransactions.length}件の記録</small></button>
                  <button onClick={() => selectTab("subscriptions")}><span>↻</span><b>定期購入を管理</b><small>月額 {amount(subscriptionTotal)}</small></button>
                  <button onClick={() => selectTab("budget")}><span>◎</span><b>予算を確認</b><small>{budgets.length}カテゴリ設定済み</small></button>
                  <button onClick={() => selectTab("settings")}><span>⚙</span><b>自分好みに設定</b><small>表示・通知・家計設定</small></button>
                </section>
              </>}

              {active === "transactions" && <>
                <PageHeading eyebrow="TRANSACTIONS" title="取引" copy="収入と支出を月ごとに確認・追加できます。"><MonthSwitcher year={year} monthIndex={monthIndex} setMonthIndex={setMonthIndex} /></PageHeading>
                <article className="panel transactions-panel"><PanelTitle eyebrow="MONTHLY RECORDS" title={`${monthIndex + 1}月の取引`} addLabel="取引を追加" onAdd={() => setModal("transaction")} />
                  <div className="transaction-tools">
                    <label>表示する口座<select value={accountFilter} onChange={(event) => setAccountFilter(event.target.value)}><option value="all">すべての口座</option>{accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></label>
                    <button type="button" onClick={exportCsv}>CSVエクスポート</button>
                    <label className="csv-import">CSVインポート<input type="file" accept=".csv,text/csv" disabled={saving} onChange={(event) => { const file = event.target.files?.[0]; if (file) void importCsv(file); event.currentTarget.value = ""; }} /></label>
                  </div>
                  {filteredTransactions.length ? <div className="transaction-list">{filteredTransactions.map((item) => <div className="transaction" key={item.id}><span className="transaction-mark" style={{ background: `${categoryColorMap[item.category] ?? categoryColors.その他}2e` }}>{item.category.slice(0, 1)}</span><span className="transaction-info"><strong>{item.title}</strong><small>{item.note || item.category} · {accountNames.get(item.accountId || "") || "口座未設定"} · {formatDate(item.occurredOn)}</small></span><span className="transaction-category">{item.category}</span><strong className={`${item.kind} private-amount`}>{item.kind === "income" ? "+" : "−"}{settings.hideAmounts ? "••••" : yen.format(item.amountMinor).replace("￥", "¥")}</strong><button className="edit-item" aria-label={`${item.title}を編集`} onClick={() => openEdit({ kind: "transaction", item })}>✎</button><button className="delete-transaction" aria-label={`${item.title}を削除`} onClick={() => void removeTransaction(item)}>×</button></div>)}</div> : <EmptyState text={query || accountFilter !== "all" ? "条件に一致する取引がありません。" : "まだ取引がありません。"} label="取引を追加" action={() => setModal("transaction")} />}
                </article>
                <section className="management-grid">
                  <article className="panel"><PanelTitle eyebrow="ACCOUNTS & CARDS" title="口座・カード" addLabel="口座を追加" onAdd={() => setModal("account")} />
                    {accountBalances.length ? <div className="account-grid">{accountBalances.map((account) => <article className={`account-card ${account.type}`} key={account.id}><div><small>{accountTypeLabels[account.type]}</small><h3>{account.name}</h3>{account.type === "credit_card" && <p>{account.closingDay}日締め・{account.billingDay}日支払い</p>}</div><span>{account.type === "credit_card" ? "利用額（概算）" : "現在残高（概算）"}<strong className="private-amount">{amount(account.balance)}</strong></span><button className="edit-item" aria-label={`${account.name}を編集`} onClick={() => openEdit({ kind: "account", item: account })}>✎</button><button className="delete-item" aria-label={`${account.name}を削除`} onClick={() => void removeItem("account", account.id, account.name)}>×</button></article>)}</div> : <EmptyState text="現金、銀行口座、カード、電子マネーをまとめて管理できます。" label="口座を追加" action={() => setModal("account")} />}
                  </article>
                  <article className="panel"><PanelTitle eyebrow="RECURRING" title="定期取引" addLabel="定期取引を追加" onAdd={() => setModal("recurring")} />
                    {recurringTransactions.length ? <div className="recurring-list">{recurringTransactions.map((item) => <article className="recurring-card" key={item.id}><span className="recurring-mark">↻</span><div><h3>{item.title}</h3><p>{item.frequency === "monthly" ? "毎月" : "毎週"}・次回 {formatDate(item.nextRunOn)}・{accountNames.get(item.accountId || "") || "口座未設定"}</p></div><strong className="private-amount">{item.kind === "income" ? "+" : "−"}{amount(item.amountMinor)}</strong><button className="edit-item" aria-label={`${item.title}を編集`} onClick={() => openEdit({ kind: "recurring", item })}>✎</button><button className="delete-item" aria-label={`${item.title}を削除`} onClick={() => void removeItem("recurring", item.id, item.title)}>×</button></article>)}</div> : <EmptyState text="家賃や給与などを登録すると、毎日自動で取引へ反映します。" label="定期取引を追加" action={() => setModal("recurring")} />}
                  </article>
                </section>
              </>}

              {active === "subscriptions" && <>
                <PageHeading eyebrow="RECURRING PURCHASES" title="定期購入" copy="毎月の固定費と次回請求日をまとめて把握できます。"><div className="heading-stat"><small>月額合計</small><strong className="private-amount">{amount(subscriptionTotal)}</strong></div></PageHeading>
                <article className="panel"><PanelTitle eyebrow="ACTIVE SERVICES" title="登録中のサービス" addLabel="定期購入を追加" onAdd={() => setModal("subscription")} />
                  {subscriptions.length ? <div className="subscription-grid">{subscriptions.map((item) => <article className="subscription-card" key={item.id}><span className="service-icon">{item.name.slice(0, 1)}</span><div><small>{item.category}</small><h3>{item.name}</h3><p>毎月 {item.billingDay}日</p></div><strong className="private-amount">{amount(item.amountMinor)}</strong><button className="edit-item" aria-label={`${item.name}を編集`} onClick={() => openEdit({ kind: "subscription", item })}>✎</button><button className="delete-item" aria-label={`${item.name}を削除`} onClick={() => void removeItem("subscription", item.id, item.name)}>×</button></article>)}</div> : <EmptyState text="動画、音楽、クラウドなどの定期購入を登録しましょう。" label="定期購入を追加" action={() => setModal("subscription")} />}
                </article>
              </>}

              {active === "budget" && <>
                <PageHeading eyebrow="BUDGET & REPORT" title="予算・レポート" copy="カテゴリごとの上限と、今月の利用状況を確認できます。"><MonthSwitcher year={year} monthIndex={monthIndex} setMonthIndex={setMonthIndex} /></PageHeading>
                <section className="budget-layout">
                  <article className="panel"><PanelTitle eyebrow="MONTHLY LIMITS" title="カテゴリ別予算" addLabel="予算を追加" onAdd={() => setModal("budget")} />
                    {budgets.length ? <div className="budget-list">{budgets.map((item) => { const spent = categoryTotals.find((entry) => entry.name === item.category)?.value ?? 0; const progress = Math.min(100, Math.round(spent / item.limitMinor * 100)); return <article className={`budget-card ${progress >= settings.budgetAlertPercent ? "warning" : ""}`} key={item.id}><div><span style={{ background: categoryColors[item.category] ?? categoryColors.その他 }}>{item.category.slice(0, 1)}</span><div><h3>{item.category}</h3><p><b className="private-amount">{amount(spent)}</b> / <span className="private-amount">{amount(item.limitMinor)}</span></p></div><strong>{progress}%</strong><div className="inline-actions"><button className="edit-item" aria-label={`${item.category}予算を編集`} onClick={() => openEdit({ kind: "budget", item })}>✎</button><button className="delete-item" aria-label={`${item.category}予算を削除`} onClick={() => void removeItem("budget", item.id, `${item.category}予算`)}>×</button></div></div><div className="budget-progress"><i style={{ width: `${progress}%` }}></i></div></article>; })}</div> : <EmptyState text="カテゴリ別の予算を設定すると、使いすぎを確認できます。" label="予算を追加" action={() => setModal("budget")} />}
                  </article>
                  <CashflowPanel sixMonths={sixMonths} chartMax={chartMax} monthIndex={monthIndex} income={totals.income} expense={totals.expense} amount={amount} />
                </section>
              </>}

              {active === "reports" && <>
                <PageHeading eyebrow="ANNUAL REPORT" title={`${reportYear}年 年間レポート`} copy="1年間の収支、月別推移、支出カテゴリをまとめて振り返れます。"><div className="month-switcher"><button aria-label="前年" onClick={() => setReportYear((value) => value - 1)}>‹</button><strong>{reportYear}年</strong><button aria-label="翌年" onClick={() => setReportYear((value) => value + 1)}>›</button></div></PageHeading>
                <section className="annual-kpis" aria-label="年間集計">
                  <article><small>年間収入</small><strong className="private-amount green">{amount(annualTotals.income)}</strong></article>
                  <article><small>年間支出</small><strong className="private-amount coral">{amount(annualTotals.expense)}</strong></article>
                  <article><small>年間収支</small><strong className="private-amount">{amount(annualTotals.income - annualTotals.expense)}</strong></article>
                  <article><small>貯蓄率</small><strong>{annualTotals.income ? Math.round((annualTotals.income - annualTotals.expense) / annualTotals.income * 100) : 0}%</strong></article>
                </section>
                <section className="annual-layout">
                  <article className="panel annual-chart-panel" tabIndex={0} aria-label="横にスクロールできる月別収支グラフ"><div className="panel-header"><div><p className="eyebrow">12 MONTHS</p><h2>月別の収支</h2></div><div className="legend"><span><i className="income-dot"></i>収入</span><span><i className="expense-dot"></i>支出</span></div></div><div className="annual-chart" role="img" aria-label={`${reportYear}年の月別収支グラフ`}>{annualMonths.map((month) => <div className="annual-bar" key={month.label}><div><i className="income-bar" style={{ height: `${month.income / annualMax * 100}%` }}></i><i className="expense-bar" style={{ height: `${month.expense / annualMax * 100}%` }}></i></div><span>{month.label.replace("月", "")}</span></div>)}</div></article>
                  <article className="panel"><PanelTitle eyebrow="CATEGORIES" title="年間支出の内訳" addLabel="取引を追加" onAdd={() => setModal("transaction")} />{annualCategories.length ? <div className="annual-category-list">{annualCategories.map((item) => <button key={item.name} onClick={() => { setQuery(item.name); selectTab("transactions"); }}><i style={{ background: categoryColors[item.name] ?? categoryColors.その他 }}></i><span><b>{item.name}</b><small>{item.percent}%</small></span><strong className="private-amount">{amount(item.value)}</strong></button>)}</div> : <EmptyState text="対象年の支出データがありません。" label="取引を追加" action={() => setModal("transaction")} />}</article>
                </section>
              </>}

            </div>
          )}
        </div>
      </section>

      <nav className="mobile-nav" role="tablist" aria-label="機能タブ">{navItems.map((item) => <button key={item.id} role="tab" aria-selected={active === item.id} className={active === item.id ? "active" : ""} onClick={() => selectTab(item.id)}><span>{item.icon}</span>{item.label}</button>)}</nav>
      <button className="mobile-context-add" aria-label={topAddLabel} onClick={() => openAdd()}>＋</button>

      {settingsOpen && <div className="modal-backdrop settings-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setSettingsOpen(false); }}><section className="settings-modal" role="dialog" aria-modal="true" aria-labelledby="settings-title"><button className="modal-close" type="button" aria-label="設定を閉じる" onClick={() => setSettingsOpen(false)}>×</button><header className="settings-modal-heading"><p className="eyebrow">PERSONAL SETTINGS</p><h2 id="settings-title">個人設定</h2><p>LifeLedgerを、あなたの暮らしと家計管理スタイルに合わせます。</p></header>
        <form className="settings-form" onSubmit={saveSettings}>
          <SettingsSection icon="☺" title="プロフィール" copy="あなたに合った項目と表示へ調整">
            <label className="setting-field"><span>表示名<small>サイドバーとホームに表示します</small></span><input value={settings.displayName} maxLength={60} placeholder="例：さくら" onChange={(event) => setSettings((current) => ({ ...current, displayName: event.target.value }))} /></label>
            <label className="setting-field"><span>利用スタイル<small>学生向け項目などを使いやすくします</small></span><select value={settings.lifeStage} onChange={(event) => setSettings((current) => ({ ...current, lifeStage: event.target.value as Settings["lifeStage"] }))}><option value="general">一般</option><option value="student">学生</option><option value="working">社会人</option><option value="family">家族・世帯</option></select></label>
            {settings.lifeStage === "student" && <div className="student-preset"><span>学</span><div><strong>学生向けカテゴリを利用できます</strong><p>学費・教材・サークル、アルバイト・仕送り・奨学金を収支へ登録できます。</p></div><button type="button" onClick={() => setSettings((current) => ({ ...current, defaultKind: "expense", defaultTab: "overview", budgetAlerts: true, billReminders: true }))}>おすすめ設定</button></div>}
          </SettingsSection>
          <SettingsSection icon="◐" title="表示とデザイン" copy="色、テーマ、情報量を調整">
            <label className="setting-field"><span>テーマ<small>端末設定に合わせることもできます</small></span><select value={settings.theme} onChange={(event) => setSettings((current) => ({ ...current, theme: event.target.value as Settings["theme"] }))}><option value="system">端末に合わせる</option><option value="light">ライト</option><option value="dark">ダーク</option></select></label>
            <div className="setting-field"><span>アクセントカラー<small>ボタンや強調表示の色</small></span><div className="accent-picker">{(["forest", "coral", "amber", "blue"] as const).map((color) => <button type="button" key={color} className={`${color} ${settings.accent === color ? "active" : ""}`} aria-label={color} aria-pressed={settings.accent === color} onClick={() => setSettings((current) => ({ ...current, accent: color }))}></button>)}</div></div>
            <Toggle label="コンパクト表示" copy="カードや一覧の余白を小さくします" checked={settings.compactMode} onChange={(value) => setSettings((current) => ({ ...current, compactMode: value }))} />
            <Toggle label="金額を隠す" copy="人前で画面を開くときに金額を伏せます" checked={settings.hideAmounts} onChange={(value) => setSettings((current) => ({ ...current, hideAmounts: value }))} />
          </SettingsSection>
          <SettingsSection icon="¥" title="家計のルール" copy="集計方法と初期値を設定">
            <label className="setting-field"><span>月の開始日<small>1日〜28日から選択</small></span><input type="number" min="1" max="28" value={settings.monthStartDay} onChange={(event) => setSettings((current) => ({ ...current, monthStartDay: Number(event.target.value) }))} /></label>
            <label className="setting-field"><span>追加時の初期項目<small>よく入力する種類を先に表示</small></span><select value={settings.defaultKind} onChange={(event) => setSettings((current) => ({ ...current, defaultKind: event.target.value as Settings["defaultKind"] }))}><option value="expense">支出</option><option value="income">収入</option></select></label>
            <label className="setting-field"><span>起動時のタブ<small>アプリを開いたときの最初の画面</small></span><select value={settings.defaultTab} onChange={(event) => setSettings((current) => ({ ...current, defaultTab: event.target.value as Settings["defaultTab"] }))}>{navItems.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
          </SettingsSection>
          <SettingsSection icon="＋" title="カテゴリ管理" copy="用途に合わせた収入・支出カテゴリを追加">
            <div className="category-create">
              <label><span>種類</span><select aria-label="カテゴリの種類" value={newCategoryKind} onChange={(event) => setNewCategoryKind(event.target.value as "expense" | "income")}><option value="expense">支出</option><option value="income">収入</option></select></label>
              <label><span>カテゴリ名</span><input aria-label="新しいカテゴリ名" value={newCategoryName} maxLength={40} placeholder="例：ペット" onChange={(event) => setNewCategoryName(event.target.value)} /></label>
              <button type="button" disabled={saving || !newCategoryName.trim()} onClick={() => void addCategory()}>追加</button>
            </div>
            <div className="category-manager" aria-label="カテゴリ一覧">
              <p>標準カテゴリ</p><div>{(newCategoryKind === "expense" ? expenseCategories : incomeCategories).filter((name) => !hiddenCategories.some((item) => item.kind === newCategoryKind && item.name === name)).map((name) => <span className="category-chip standard" key={name}>{name}<button type="button" aria-label={`${name}を削除`} onClick={() => void hideStandardCategory(name, newCategoryKind)}>×</button></span>)}</div>
              <p>追加したカテゴリ</p><div>{customCategories.filter((item) => item.kind === newCategoryKind).length ? customCategories.filter((item) => item.kind === newCategoryKind).map((item) => <span className="category-chip custom" key={item.id}><i style={{ background: item.color }}></i>{item.name}<button type="button" aria-label={`${item.name}を削除`} onClick={() => void removeCategory(item)}>×</button></span>) : <small>追加したカテゴリはありません。</small>}</div>
              {hiddenCategories.some((item) => item.kind === newCategoryKind) && <><p>削除した標準カテゴリ</p><div>{hiddenCategories.filter((item) => item.kind === newCategoryKind).map((item) => <span className="category-chip restored" key={item.id}>{item.name}<button type="button" aria-label={`${item.name}を復元`} onClick={() => void restoreStandardCategory(item)}>↺</button></span>)}</div></>}
            </div>
          </SettingsSection>
          <SettingsSection icon="♢" title="通知とお知らせ" copy="必要なタイミングだけお知らせ">
            <PushNotificationControl />
            <Toggle label="予算アラート" copy="設定割合を超えたカテゴリを強調します" checked={settings.budgetAlerts} onChange={(value) => setSettings((current) => ({ ...current, budgetAlerts: value }))} />
            {settings.budgetAlerts && <label className="setting-field"><span>アラート基準<small>50〜100%で設定</small></span><div className="range-field"><input type="range" min="50" max="100" step="5" value={settings.budgetAlertPercent} onChange={(event) => setSettings((current) => ({ ...current, budgetAlertPercent: Number(event.target.value) }))} /><b>{settings.budgetAlertPercent}%</b></div></label>}
            <Toggle label="請求リマインダー" copy="定期購入の請求予定を知らせます" checked={settings.billReminders} onChange={(value) => setSettings((current) => ({ ...current, billReminders: value }))} />
            <Toggle label="週間サマリー" copy="1週間の収支をまとめて確認します" checked={settings.weeklySummary} onChange={(value) => setSettings((current) => ({ ...current, weeklySummary: value }))} />
          </SettingsSection>
          <div className="settings-save"><p>設定はアカウントに保存されます。</p><button type="button" onClick={() => setSettingsOpen(false)}>キャンセル</button><button className="save-button" disabled={saving} type="submit">{saving ? "保存中…" : "設定を保存"}</button></div>
        </form>
      </section></div>}

      {modal && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) closeModal(); }}><section className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><button className="modal-close" aria-label="閉じる" onClick={closeModal}>×</button>
        {modal === "transaction" && <><p className="eyebrow">QUICK ENTRY</p><h2 id="modal-title">{editing?.kind === "transaction" ? "取引を編集" : "新しい取引を記録"}</h2><p>保存すると、ホームとレポートへすぐ反映されます。</p><div className="type-switch"><button type="button" className={type === "expense" ? "active" : ""} onClick={() => setType("expense")}>支出</button><button type="button" className={type === "income" ? "active" : ""} onClick={() => setType("income")}>収入</button></div><form onSubmit={addTransaction}><label>内容<input name="title" autoFocus required maxLength={80} placeholder="例：スーパーで買い物" defaultValue={editing?.kind === "transaction" ? editing.item.title : ""} /></label><label>金額<div className="amount-input"><span>¥</span><input name="amount" required type="number" min="1" max="999999999" placeholder="0" defaultValue={editing?.kind === "transaction" ? editing.item.amountMinor : undefined} /></div></label><div className="form-grid"><label>日付<input name="occurredOn" required type="date" defaultValue={editing?.kind === "transaction" ? editing.item.occurredOn : now.toISOString().slice(0, 10)} /></label><label>カテゴリ<select key={type} name="category" defaultValue={editing?.kind === "transaction" && (type === editing.item.kind) ? editing.item.category : type === "income" ? (settings.lifeStage === "student" ? "アルバイト" : "給与") : "食費"}>{(type === "income" ? incomeCategoryOptions : expenseCategoryOptions).map((category) => <option key={category}>{category}</option>)}</select></label></div><label>口座・カード<select name="accountId" defaultValue={editing?.kind === "transaction" ? editing.item.accountId ?? "" : ""}><option value="">未設定</option>{accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></label><label>メモ（任意）<input name="note" maxLength={160} placeholder="補足を入力" defaultValue={editing?.kind === "transaction" ? editing.item.note : ""} /></label><ModalActions saving={saving} close={closeModal} error={error} /></form></>}
        {modal === "subscription" && <><p className="eyebrow">RECURRING PURCHASE</p><h2 id="modal-title">{editing?.kind === "subscription" ? "定期購入を編集" : "定期購入を追加"}</h2><p>定期購入と毎月の請求日を登録します。</p><form onSubmit={addSubscription}><label>サービス名<input name="name" autoFocus required maxLength={80} placeholder="例：動画配信サービス" defaultValue={editing?.kind === "subscription" ? editing.item.name : ""} /></label><label>月額<div className="amount-input"><span>¥</span><input name="amount" required type="number" min="1" max="999999999" placeholder="0" defaultValue={editing?.kind === "subscription" ? editing.item.amountMinor : undefined} /></div></label><div className="form-grid"><label>請求日<input name="billingDay" required type="number" min="1" max="31" defaultValue={editing?.kind === "subscription" ? editing.item.billingDay : 1} /></label><label>カテゴリ<select name="category" defaultValue={editing?.kind === "subscription" ? editing.item.category : "暮らし"}>{expenseCategoryOptions.map((category) => <option key={category}>{category}</option>)}</select></label></div><ModalActions saving={saving} close={closeModal} error={error} /></form></>}
        {modal === "budget" && <><p className="eyebrow">MONTHLY BUDGET</p><h2 id="modal-title">{editing?.kind === "budget" ? "カテゴリ予算を編集" : "カテゴリ予算を設定"}</h2><p>カテゴリごとの月間上限を設定します。</p><form onSubmit={addBudget}><label>カテゴリ<select name="category" autoFocus defaultValue={editing?.kind === "budget" ? editing.item.category : "食費"}>{expenseCategoryOptions.map((category) => <option key={category}>{category}</option>)}</select></label><label>月間上限<div className="amount-input"><span>¥</span><input name="limit" required type="number" min="1" max="999999999" placeholder="0" defaultValue={editing?.kind === "budget" ? editing.item.limitMinor : undefined} /></div></label><ModalActions saving={saving} close={closeModal} error={error} /></form></>}
        {modal === "account" && <><p className="eyebrow">ACCOUNTS & CARDS</p><h2 id="modal-title">{editing?.kind === "account" ? "口座・カードを編集" : "口座・カードを追加"}</h2><p>取引先を分けて、口座ごとの残高やカード利用額を確認できます。</p><form onSubmit={addAccount}><label>名前<input name="name" autoFocus required maxLength={80} placeholder="例：生活費口座" defaultValue={editing?.kind === "account" ? editing.item.name : ""} /></label><label>種類<select name="type" defaultValue={editing?.kind === "account" ? editing.item.type : "bank"}><option value="cash">現金</option><option value="bank">銀行口座</option><option value="credit_card">クレジットカード</option><option value="e_money">電子マネー</option></select></label><label>開始残高・利用額<div className="amount-input"><span>¥</span><input name="openingBalance" required type="number" min="0" max="999999999" defaultValue={editing?.kind === "account" ? editing.item.openingBalanceMinor : 0} /></div></label><fieldset className="card-details"><legend>クレジットカードの場合</legend><div className="form-grid"><label>締め日<input name="closingDay" type="number" min="1" max="31" defaultValue={editing?.kind === "account" ? editing.item.closingDay ?? 15 : 15} /></label><label>支払日<input name="billingDay" type="number" min="1" max="31" defaultValue={editing?.kind === "account" ? editing.item.billingDay ?? 10 : 10} /></label></div><label>引落口座<select name="paymentAccountId" defaultValue={editing?.kind === "account" ? editing.item.paymentAccountId ?? "" : ""}><option value="">未設定</option>{accounts.filter((account) => account.type === "bank").map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></label></fieldset><ModalActions saving={saving} close={closeModal} error={error} /></form></>}
        {modal === "recurring" && <><p className="eyebrow">AUTOMATION</p><h2 id="modal-title">{editing?.kind === "recurring" ? "定期取引を編集" : "定期取引を追加"}</h2><p>次回日を起点に、毎週または毎月、自動で取引を登録します。支出は固定費にも月額換算で反映されます。</p><div className="type-switch"><button type="button" className={type === "expense" ? "active" : ""} onClick={() => setType("expense")}>支出</button><button type="button" className={type === "income" ? "active" : ""} onClick={() => setType("income")}>収入</button></div><form onSubmit={addRecurring}><label>内容<input name="title" autoFocus required maxLength={80} placeholder="例：家賃" defaultValue={editing?.kind === "recurring" ? editing.item.title : ""} /></label><label>金額<div className="amount-input"><span>¥</span><input name="amount" required type="number" min="1" max="999999999" defaultValue={editing?.kind === "recurring" ? editing.item.amountMinor : undefined} /></div></label><div className="form-grid"><label>繰り返し<select name="frequency" defaultValue={editing?.kind === "recurring" ? editing.item.frequency : "monthly"}><option value="monthly">毎月</option><option value="weekly">毎週</option></select></label><label>次回登録日<input name="nextRunOn" required type="date" defaultValue={editing?.kind === "recurring" ? editing.item.nextRunOn : now.toISOString().slice(0, 10)} /></label></div><div className="form-grid"><label>カテゴリ<select key={type} name="category" defaultValue={editing?.kind === "recurring" && (type === editing.item.kind) ? editing.item.category : type === "income" ? (settings.lifeStage === "student" ? "アルバイト" : "給与") : "住まい"}>{(type === "income" ? incomeCategoryOptions : expenseCategoryOptions).map((category) => <option key={category}>{category}</option>)}</select></label><label>口座・カード<select name="accountId" defaultValue={editing?.kind === "recurring" ? editing.item.accountId ?? "" : ""}><option value="">未設定</option>{accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></label></div><label>メモ（任意）<input name="note" maxLength={160} defaultValue={editing?.kind === "recurring" ? editing.item.note : ""} /></label><ModalActions saving={saving} close={closeModal} error={error} /></form></>}
      </section></div>}
      {toast && <div className="toast" role="status"><span>✓</span>{toast}</div>}
    </main>
  );
}

function PageHeading({ eyebrow, title, copy, children }: { eyebrow: string; title: string; copy: string; children?: React.ReactNode }) {
  return <section className="intro tab-heading"><div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1><p className="intro-copy">{copy}</p></div>{children}</section>;
}

function MonthSwitcher({ year, monthIndex, setMonthIndex }: { year: number; monthIndex: number; setMonthIndex: React.Dispatch<React.SetStateAction<number>> }) {
  return <div className="month-switcher"><button aria-label="前の月" onClick={() => setMonthIndex((index) => Math.max(0, index - 1))}>‹</button><strong>{year}年 {monthIndex + 1}月</strong><button aria-label="次の月" onClick={() => setMonthIndex((index) => Math.min(11, index + 1))}>›</button></div>;
}

function PanelTitle({ eyebrow, title, addLabel, onAdd }: { eyebrow: string; title: string; addLabel: string; onAdd: () => void }) {
  return <div className="panel-header"><div><p className="eyebrow">{eyebrow}</p><h2>{title}</h2></div><button className="panel-add" aria-label={addLabel} onClick={onAdd}><span>＋</span>{addLabel}</button></div>;
}

function CashflowPanel({ sixMonths, chartMax, monthIndex, income, expense, amount }: { sixMonths: { label: string; income: number; expense: number }[]; chartMax: number; monthIndex: number; income: number; expense: number; amount: (value: number) => string }) {
  return <article className="panel cashflow-panel"><div className="panel-header"><div><p className="eyebrow">6 MONTHS</p><h2>収支の推移</h2></div><div className="legend"><span><i className="income-dot"></i>収入</span><span><i className="expense-dot"></i>支出</span></div></div><div className="chart"><div className="grid-line g1"><span>{shortYen.format(chartMax)}</span></div><div className="grid-line g2"></div><div className="grid-line g3"></div><div className="grid-line g4"><span>0</span></div><div className="bars">{sixMonths.map((month) => <div className="bar-group" key={month.label}><div className="bar-pair"><i className="income-bar" style={{ height: `${month.income / chartMax * 100}%` }}></i><i className="expense-bar" style={{ height: `${month.expense / chartMax * 100}%` }}></i></div><span>{month.label}</span></div>)}</div></div><p className="chart-summary">{monthIndex + 1}月は収入<span className="private-amount">{amount(income)}</span>、支出<span className="private-amount">{amount(expense)}</span>です。</p></article>;
}

function SettingsSection({ icon, title, copy, children }: { icon: string; title: string; copy: string; children: React.ReactNode }) {
  return <section className="settings-section"><header><span>{icon}</span><div><h2>{title}</h2><p>{copy}</p></div></header><div className="settings-fields">{children}</div></section>;
}

function Toggle({ label, copy, checked, onChange }: { label: string; copy: string; checked: boolean; onChange: (value: boolean) => void }) {
  return <label className="setting-field toggle-row"><span>{label}<small>{copy}</small></span><input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} /><i aria-hidden="true"></i></label>;
}

function ModalActions({ saving, close, error }: { saving: boolean; close: () => void; error: string }) {
  return <>{error && <div className="form-error" role="alert">{error}</div>}<div className="form-actions"><button type="button" onClick={close}>キャンセル</button><button className="save-button" disabled={saving} type="submit">{saving ? "保存中…" : "保存する →"}</button></div></>;
}

function EmptyState({ text, label, action }: { text: string; label: string; action: () => void }) {
  return <div className="empty-state"><span>＋</span><p>{text}</p><button onClick={action}>{label}</button></div>;
}
