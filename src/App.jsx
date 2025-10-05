import logo from "./assets/logo.png";
import React, { useEffect, useMemo, useRef, useState } from "react";

// =============================
// Utilidades de datas
// =============================
function startOfDay(d) {
  const dt = new Date(d);
  dt.setHours(0, 0, 0, 0);
  return dt;
}
function addMonths(date, months) {
  const d = new Date(date);
  const day = d.getDate();
  d.setMonth(d.getMonth() + months);
  // Corrige para meses com menos dias
  if (d.getDate() < day) {
    d.setDate(0);
  }
  return d;
}
function formatISODate(date) {
  const d = new Date(date);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const da = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${da}`;
}
function daysUntil(date) {
  const today = startOfDay(new Date());
  const target = startOfDay(date);
  const diffMs = target - today;
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}

// =============================
// Armazenamento local
// =============================
const STORAGE_KEY = "gym_students_v1";
function loadStudents() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch (e) {
    console.error(e);
    return [];
  }
}
function saveStudents(list) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
}

// =============================
// Componentes simples
// =============================
function Badge({ children, className = "" }) {
  return (
    <span className={`inline-flex items-center px-2 py-0.5 text-xs font-medium rounded-full border ${className}`}>{children}</span>
  );
}

function StatusPill({ dueDate }) {
  const d = new Date(dueDate);
  const delta = daysUntil(d);
  if (delta < 0) return <Badge className="bg-red-50 text-red-700 border-red-200">Atrasado {Math.abs(delta)}d</Badge>;
  if (delta === 0) return <Badge className="bg-amber-50 text-amber-700 border-amber-200">Vence hoje</Badge>;
  if (delta <= 7) return <Badge className="bg-orange-50 text-orange-700 border-orange-200">Vence em {delta}d</Badge>;
  return <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200">Em {delta}d</Badge>;
}

function Button({ children, onClick, type = "button", className = "" }) {
  return (
    <button
      type={type}
      onClick={onClick}
      className={`px-3 py-2 rounded-xl border shadow-sm hover:shadow transition text-sm ${className}`}
    >
      {children}
    </button>
  );
}

function Input({ label, ...props }) {
  return (
    <label className="block text-sm">
      <span className="text-gray-700">{label}</span>
      <input
        {...props}
        className={`mt-1 w-full px-3 py-2 rounded-xl border focus:outline-none focus:ring-2 focus:ring-indigo-500`}
      />
    </label>
  );
}

function Select({ label, children, ...props }) {
  return (
    <label className="block text-sm">
      <span className="text-gray-700">{label}</span>
      <select {...props} className="mt-1 w-full px-3 py-2 rounded-xl border focus:outline-none focus:ring-2 focus:ring-indigo-500">
        {children}
      </select>
    </label>
  );
}

function Section({ title, children, right = null }) {
  return (
    <div className="bg-white border rounded-2xl p-4 shadow-sm">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-lg font-semibold">{title}</h2>
        {right}
      </div>
      {children}
    </div>
  );
}

// =============================
// App principal
// =============================
export default function App() {
  const [students, setStudents] = useState(loadStudents());
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [notifEnabled, setNotifEnabled] = useState(false);
  const [planMonths, setPlanMonths] = useState(1); // duração padrão do plano em meses
  const fileInputRef = useRef(null);

  useEffect(() => {
    saveStudents(students);
  }, [students]);

  // Solicitar permissão de notificação
  function requestNotifications() {
    if (!("Notification" in window)) return alert("Seu navegador não suporta Notificações.");
    Notification.requestPermission().then((perm) => {
      const ok = perm === "granted";
      setNotifEnabled(ok);
      if (ok) notifyDueStudents();
    });
  }

  // Notifica alunos com vencimento hoje ou atrasados
  function notifyDueStudents() {
    if (!("Notification" in window) || Notification.permission !== "granted") return;
    const today = startOfDay(new Date());
    const msgs = students
      .filter((s) => {
        const dd = startOfDay(new Date(s.nextDueDate));
        return dd <= today;
      })
      .map((s) => `${s.name} — ${formatISODate(s.nextDueDate)}`);
    if (msgs.length > 0) {
      new Notification("Cobranças pendentes", {
        body: msgs.join("\n"),
      });
    }
  }

  // Checagem periódica enquanto o app estiver aberto
  useEffect(() => {
    notifyDueStudents();
    const id = setInterval(() => notifyDueStudents(), 60 * 60 * 1000); // cada hora
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [students]);

  // Métricas rápidas
  const today = startOfDay(new Date());
  const alertCount = useMemo(() => students.filter((s) => startOfDay(new Date(s.nextDueDate)) <= today).length, [students]);

  const totals = useMemo(() => {
    const overdue = students.filter((s) => startOfDay(new Date(s.nextDueDate)) < today);
    const dueToday = students.filter((s) => startOfDay(new Date(s.nextDueDate)).getTime() === today.getTime());

    const month = today.getMonth();
    const year = today.getFullYear();
    const expectedThisMonth = students
      .filter((s) => {
        const d = new Date(s.nextDueDate);
        return d.getMonth() === month && d.getFullYear() === year;
      })
      .reduce((acc, s) => acc + (Number(s.fee) || 0), 0);

    return {
      total: students.length,
      overdueCount: overdue.length,
      dueTodayCount: dueToday.length,
      expectedThisMonth,
    };
  }, [students]);

  // Derivados da lista
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const today = startOfDay(new Date());
    const next7 = new Date(today);
    next7.setDate(next7.getDate() + 7);

    return students
      .filter((s) => (q ? s.name.toLowerCase().includes(q) : true))
      .filter((s) => {
        const dd = startOfDay(new Date(s.nextDueDate));
        if (filter === "today") return dd.getTime() === today.getTime();
        if (filter === "overdue") return dd < today;
        if (filter === "next7") return dd > today && dd <= next7;
        return true;
      })
      .sort((a, b) => new Date(a.nextDueDate) - new Date(b.nextDueDate));
  }, [students, search, filter]);

  function addStudent(e) {
    e.preventDefault();
    const form = e.target;
    const name = form.name.value.trim();
    const fee = parseFloat(form.fee.value || "0");
    const firstDue = form.nextDueDate.value ? new Date(form.nextDueDate.value) : new Date();
    const phone = form.phone.value.trim();

    if (!name) return alert("Informe o nome do aluno.");

    const newS = {
      id: crypto.randomUUID(),
      name,
      phone,
      fee: isNaN(fee) ? 0 : fee,
      nextDueDate: formatISODate(firstDue),
      notes: form.notes.value.trim(),
      months: Number(form.months.value || planMonths),
    };
    setStudents((prev) => [newS, ...prev]);
    form.reset();
  }

  function markPaid(id) {
    setStudents((prev) =>
      prev.map((s) => {
        if (s.id !== id) return s;
        const months = Number(s.months || planMonths || 1);
        const next = addMonths(new Date(s.nextDueDate), months);
        return { ...s, nextDueDate: formatISODate(next) };
      })
    );
  }

  function postponeOneWeek(id) {
    setStudents((prev) =>
      prev.map((s) => (s.id === id ? { ...s, nextDueDate: formatISODate(new Date(new Date(s.nextDueDate).getTime() + 7 * 86400000)) } : s))
    );
  }

  function editStudent(id, updates) {
    setStudents((prev) => prev.map((s) => (s.id === id ? { ...s, ...updates } : s)));
  }

  function removeStudent(id) {
    if (!confirm("Remover este aluno?")) return;
    setStudents((prev) => prev.filter((s) => s.id !== id));
  }

  function exportJson() {
    const blob = new Blob([JSON.stringify(students, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `alunos-ginasio-${formatISODate(new Date())}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function exportCSV() {
    const headers = ["name", "phone", "fee", "nextDueDate", "months", "notes"]; 
    const rows = students.map((s) => headers.map((h) => (s[h] ?? "").toString().replaceAll('"', '""')));
    const csv = [headers.join(","), ...rows.map((r) => r.map((v) => `"${v}"`).join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `alunos-ginasio-${formatISODate(new Date())}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function importJson(file) {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = JSON.parse(e.target.result);
        if (!Array.isArray(data)) throw new Error("Arquivo inválido");
        // Normaliza registros
        const normalized = data.map((s) => ({
          id: s.id || crypto.randomUUID(),
          name: String(s.name || "Sem nome"),
          phone: String(s.phone || ""),
          fee: Number(s.fee || 0),
          nextDueDate: formatISODate(s.nextDueDate || new Date()),
          notes: String(s.notes || ""),
          months: Number(s.months || 1),
        }));
        setStudents(normalized);
      } catch (err) {
        alert("Falha ao importar JSON: " + err.message);
      }
    };
    reader.readAsText(file);
  }

  function handleImportClick() {
    fileInputRef.current?.click();
  }

  // Link rápido para WhatsApp
  function whatsappLink(s) {
    const due = formatISODate(s.nextDueDate);
    const fee = (Number(s.fee) || 0).toFixed(2).replace(".", ",");
    const msg = encodeURIComponent(
      `Olá ${s.name}! Aqui é do ginásio Athletic Factory. Lembrando que sua mensalidade de € ${fee} vence em ${due}. Pode confirmar o pagamento ou prefere um link MB Way?`
    );
    const phone = (s.phone || "").replace(/\D/g, "");
    // Prefixo 351 para Portugal se vier sem código
    const target = phone && !phone.startsWith("+") && !phone.startsWith("00") && phone.length <= 11 ? `351${phone}` : phone;
    return `https://wa.me/${target}?text=${msg}`;
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-slate-100 text-slate-800 p-4 md:p-8">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <header className="flex items-start sm:items-center gap-4 justify-between flex-col sm:flex-row">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold">Athletic Factory</h1>
            <p className="text-sm text-slate-600 mt-1">Cadastre alunos, acompanhe vencimentos e receba alertas de cobrança.</p>
          </div>
          <div className="flex items-center gap-2">
            <Button onClick={requestNotifications} className="bg-indigo-600 text-white border-indigo-600 hover:bg-indigo-700">Ativar notificações</Button>
            <Button onClick={exportJson}>Exportar JSON</Button>
            <Button onClick={exportCSV}>Exportar CSV</Button>
            <input ref={fileInputRef} type="file" accept="application/json" hidden onChange={(e) => e.target.files?.[0] && importJson(e.target.files[0])} />
            <Button onClick={handleImportClick}>Importar JSON</Button>
          </div>
        </header>

        {/* KPIs */}
        <div className="grid md:grid-cols-4 gap-3">
          <Section title="Alunos">
            <div className="text-2xl font-bold">{totals.total}</div>
          </Section>
          <Section title="Atrasados">
            <div className="text-2xl font-bold text-red-600">{totals.overdueCount}</div>
          </Section>
          <Section title="Vencem hoje">
            <div className="text-2xl font-bold text-amber-600">{totals.dueTodayCount}</div>
          </Section>
          <Section title="Previsto este mês (€)">
            <div className="text-2xl font-bold">{totals.expectedThisMonth.toFixed(2)}</div>
          </Section>
        </div>

        {/* Alertas */}
        <Section
          title="Alertas"
          right={
            <Badge className={
              alertCount > 0
                ? "bg-red-50 text-red-700 border-red-200"
                : "bg-emerald-50 text-emerald-700 border-emerald-200"
            }>
              {alertCount > 0 ? `${alertCount} cobrança(s) pendente(s)` : "Sem pendências hoje"}
            </Badge>
          }
        >
          {alertCount > 0 ? (
            <div className="text-sm text-slate-700">
              Existem alunos com mensalidade vencida ou vencendo hoje. Use os filtros abaixo para agir rapidamente.
            </div>
          ) : (
            <div className="text-sm text-slate-700">Tudo em dia 🎉</div>
          )}
        </Section>

        {/* Cadastro */}
        <Section title="Adicionar aluno" right={
          <div className="flex items-center gap-2">
            <span className="text-sm text-slate-600">Plano padrão:</span>
            <select value={planMonths} onChange={(e)=>setPlanMonths(Number(e.target.value))} className="px-2 py-1 border rounded-lg">
              <option value={1}>Mensal</option>
              <option value={3}>Trimestral</option>
              <option value={6}>Semestral</option>
              <option value={12}>Anual</option>
            </select>
          </div>
        }>
          <form onSubmit={addStudent} className="grid md:grid-cols-6 gap-3 items-end">
            <div className="md:col-span-2">
              <Input name="name" label="Nome do aluno" placeholder="Ex.: João Silva" />
            </div>
            <div>
              <Input name="phone" label="Telefone (opcional)" placeholder="Ex.: 912 345 678" />
            </div>
            <div>
              <Input name="fee" type="number" step="0.01" min="0" label="Valor da mensalidade (€)" placeholder="Ex.: 35" />
            </div>
            <div>
              <Input name="nextDueDate" type="date" label="Próximo vencimento" defaultValue={formatISODate(new Date())} />
            </div>
            <div>
              <Select name="months" label="Plano">
                <option value={1}>Mensal</option>
                <option value={3}>Trimestral</option>
                <option value={6}>Semestral</option>
                <option value={12}>Anual</option>
              </Select>
            </div>
            <div className="md:col-span-6">
              <Input name="notes" label="Observações (opcional)" placeholder="Plano, horário, etc." />
            </div>
            <div>
              <Button type="submit" className="bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700">Adicionar</Button>
            </div>
          </form>
        </Section>

        {/* Filtros */}
        <Section title="Pesquisar e filtrar">
          <div className="grid md:grid-cols-4 gap-3">
            <Input label="Pesquisar por nome" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Ex.: Maria" />
            <Select label="Filtro" value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="all">Todos</option>
              <option value="today">Vence hoje</option>
              <option value="overdue">Atrasados</option>
              <option value="next7">Próximos 7 dias</option>
            </Select>
            <div className="flex items-end gap-2">
              <Button onClick={() => setFilter("overdue")} className="w-full">Ver atrasados</Button>
              <Button onClick={() => setFilter("today")} className="w-full">Vence hoje</Button>
            </div>
          </div>
        </Section>

        {/* Lista */}
        <Section title={`Alunos (${filtered.length})`}>
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="text-left text-slate-500">
                  <th className="py-2 pr-3">Nome</th>
                  <th className="py-2 pr-3">Telefone</th>
                  <th className="py-2 pr-3">Mensalidade (€)</th>
                  <th className="py-2 pr-3">Plano</th>
                  <th className="py-2 pr-3">Próx. vencimento</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Ações</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((s) => (
                  <tr key={s.id} className="border-t">
                    <td className="py-2 pr-3 font-medium">
                      <div className="flex items-center gap-2">
                        <span>{s.name}</span>
                        {s.notes ? (
                          <span title={s.notes} className="text-xs text-slate-500 italic truncate max-w-[200px]">— {s.notes}</span>
                        ) : null}
                      </div>
                    </td>
                    <td className="py-2 pr-3">
                      {s.phone ? (
                        <a className="text-indigo-600 hover:underline" href={`tel:${s.phone}`}>{s.phone}</a>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="py-2 pr-3">{s.fee ? s.fee.toFixed(2) : <span className="text-slate-400">—</span>}</td>
                    <td className="py-2 pr-3">{s.months || 1}m</td>
                    <td className="py-2 pr-3">{formatISODate(s.nextDueDate)}</td>
                    <td className="py-2 pr-3"><StatusPill dueDate={s.nextDueDate} /></td>
                    <td className="py-2 pr-3">
                      <div className="flex flex-wrap gap-2">
                        <Button onClick={() => markPaid(s.id)} className="bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700">Marcar pago (+ plano)</Button>
                        <Button onClick={() => postponeOneWeek(s.id)} className="bg-amber-500 text-white border-amber-500 hover:bg-amber-600">Adiar 7 dias</Button>
                        <Button onClick={() => editStudent(s.id, { nextDueDate: prompt("Nova data (YYYY-MM-DD)", formatISODate(s.nextDueDate)) || s.nextDueDate })}>Editar data</Button>
                        <Button onClick={() => {
                          const newName = prompt("Editar nome", s.name);
                          if (newName !== null) editStudent(s.id, { name: newName.trim() || s.name });
                        }}>Editar nome</Button>
                        <a className="px-3 py-2 rounded-xl border shadow-sm hover:shadow transition text-sm bg-emerald-50 border-emerald-200" target="_blank" rel="noreferrer" href={whatsappLink(s)}>WhatsApp</a>
                        <Button onClick={() => removeStudent(s.id)} className="bg-red-600 text-white border-red-600 hover:bg-red-700">Remover</Button>
                      </div>
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={7} className="text-center py-8 text-slate-500">Nenhum aluno encontrado.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Section>

        {/* Rodapé */}
        <div className="text-xs text-slate-500 text-center pb-6">
          Os dados ficam salvos no seu navegador (localStorage). Para backup, use "Exportar JSON/CSV" e depois "Importar JSON".
        </div>
      </div>
    </div>
  );
}
