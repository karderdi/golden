import { useState, useEffect, useMemo, useRef } from "react";
import {
  Bus, Wrench, Gauge, Droplet, Droplets, Fuel, Wind, Cog, Disc, CircleDot,
  Thermometer, AlertTriangle, CheckCircle2, Clock, Calendar, Search, Filter as FilterIcon,
  Download, Upload, Plus, Trash2, DollarSign, BarChart3, RefreshCw, X,
  ClipboardList, LayoutDashboard, FileSpreadsheet, Settings2, ShieldAlert, Info, Zap
} from "lucide-react";

// ---------------------------------------------------------------------------
// Static configuration
// ---------------------------------------------------------------------------

const ICONS = {
  Droplet, Fuel, Wind, Cog, Gauge, Settings2, CircleDot, Disc, Droplets, Wrench, Thermometer,
};

const CATEGORIES = [
  "Motor/Turbo",
  "Inyección Diésel",
  "Frenos",
  "Transmisión/Corona",
  "Suspensión/Llantas",
  "Fluidos/Filtros",
];

const CATEGORY_COLOR = {
  "Motor/Turbo": "#f7a828",
  "Inyección Diésel": "#ff6b35",
  "Frenos": "#f0453f",
  "Transmisión/Corona": "#2f7dd1",
  "Suspensión/Llantas": "#34d399",
  "Fluidos/Filtros": "#22d3ee",
};

const PARTS_DEF = [
  { id: "oil", name: "Aceite de Motor Turbo Diésel y Filtro", critical: true, category: "Motor/Turbo", icon: "Droplet",
    variableKey: "oilType", intervals: { mineral: 5000, semi: 7500 },
    note: "Mineral 15W-40 CI-4/CK-4: cada 5.000 km · Semisintético 10W-40: cada 7.500 km" },
  { id: "fuelFilter", name: "Filtro de Combustible (Trampa de Agua + Secundario)", category: "Inyección Diésel", icon: "Fuel",
    interval: 10000, note: "Drenar la trampa de agua cada 2.500 km, aparte del cambio total" },
  { id: "airFilter", name: "Filtro de Aire (Motor Turbo)", category: "Motor/Turbo", icon: "Wind",
    interval: 15000, note: "Limpieza intermedia recomendada cada 5.000 km" },
  { id: "belt", name: "Banda de Distribución / Cadenilla + Accesorios", category: "Motor/Turbo", icon: "Cog",
    variableKey: "beltType", intervals: { banda: 50000, cadenilla: 100000 },
    note: "Incluye bandas de alternador y aire acondicionado" },
  { id: "turbo", name: "Turbo Intercooler y Tuberías", category: "Motor/Turbo", icon: "Gauge",
    interval: 30000, note: "Revisar radiador intercooler, abrazaderas y fugas de aire" },
  { id: "transOil", name: "Aceite de Transmisión Manual", category: "Transmisión/Corona", icon: "Settings2",
    interval: 30000, note: "80W-90 / 85W-140 · Capacidad aprox. 2.2 L" },
  { id: "diffOil", name: "Aceite de Diferencial (Corona)", category: "Transmisión/Corona", icon: "CircleDot",
    interval: 30000, note: "85W-140 GL-5 Heavy Duty · Capacidad aprox. 2.5 L" },
  { id: "tires", name: "Llantas: Alineación, Balanceo y Rotación", category: "Suspensión/Llantas", icon: "Disc",
    interval: 10000, note: "Cambio por desgaste entre 40.000 y 50.000 km" },
  { id: "brakesFront", name: "Frenos Delanteros (Pastillas y Discos)", category: "Frenos", icon: "Disc",
    interval: 15000, note: "Discos ventilados de carga" },
  { id: "brakesRear", name: "Frenos Traseros (Tambores y Zapatas)", category: "Frenos", icon: "Disc",
    interval: 10000, note: "Limpieza y regulación · cambio de zapatas cada 35.000 km" },
  { id: "brakeFluid", name: "Líquido de Frenos y Embrague", category: "Frenos", icon: "Droplets",
    interval: 30000, note: "DOT 4 Heavy Duty · o cada 1 año, lo que ocurra primero" },
  { id: "clutch", name: "Kit de Embrague (Disco / Prensa / Rulimán)", category: "Transmisión/Corona", icon: "Cog",
    interval: 70000, note: "Uso comercial: rango real 60.000 – 80.000 km" },
  { id: "grease", name: "Grasa de Rodamientos, Bocinas y Crujetas", category: "Suspensión/Llantas", icon: "Wrench",
    interval: 10000, note: "Incluye masas de rueda y crucetas de cardán" },
  { id: "coolant", name: "Líquido Refrigerante Heavy Duty", category: "Motor/Turbo", icon: "Thermometer",
    interval: 40000, note: "Mezcla 50/50 · o cada 1 año, lo que ocurra primero" },
];

const STORAGE_KEY = "golden-dragon-xml6531e22-bitacora";

const defaultVehicle = { currentKm: 240000, dailyAvg: 120, oilType: "mineral", beltType: "banda" };
const defaultParts = () =>
  Object.fromEntries(PARTS_DEF.map((p) => [p.id, { lastChangeKm: 0, lastChangeDate: null }]));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const fmt = (n) => Math.round(n || 0).toLocaleString("es-CO");
const fmtMoney = (n) => "$" + Math.round(n || 0).toLocaleString("es-CO");
const todayISO = () => new Date().toISOString().slice(0, 10);
const fmtDate = (iso) => {
  if (!iso) return "—";
  const d = new Date(iso + "T00:00:00");
  if (isNaN(d)) return "—";
  return d.toLocaleDateString("es-CO", { day: "2-digit", month: "short", year: "numeric" });
};
const addDaysISO = (days) => {
  const d = new Date();
  d.setDate(d.getDate() + Math.round(days));
  return d.toISOString().slice(0, 10);
};

function getInterval(part, vehicle) {
  if (part.variableKey) return part.intervals[vehicle[part.variableKey]];
  return part.interval;
}

function getPartStatus(part, state, vehicle) {
  const interval = getInterval(part, vehicle);
  const last = state.lastChangeKm || 0;
  const next = last + interval;
  const remaining = next - vehicle.currentKm;
  const pctRaw = ((vehicle.currentKm - last) / interval) * 100;
  const pct = Math.min(100, Math.max(0, pctRaw));
  let status = "green";
  if (remaining <= 0) status = "red";
  else if (remaining < 1000) status = "yellow";
  let estDate = null;
  if (remaining > 0 && vehicle.dailyAvg > 0) estDate = addDaysISO(remaining / vehicle.dailyAvg);
  return { interval, next, remaining, pct, status, estDate };
}

const STATUS_STYLE = {
  green: { ring: "#34d399", bg: "rgba(52,211,153,0.08)", border: "border-emerald-500/40", text: "text-emerald-400", label: "AL DÍA" },
  yellow: { ring: "#fbbf24", bg: "rgba(251,191,36,0.08)", border: "border-yellow-500/40", text: "text-yellow-400", label: "PRÓXIMO" },
  red: { ring: "#f0453f", bg: "rgba(240,69,63,0.10)", border: "border-red-500/50", text: "text-red-400", label: "VENCIDO" },
};

// ---------------------------------------------------------------------------
// Small presentational pieces
// ---------------------------------------------------------------------------

function RadialGauge({ pct, status }) {
  const r = 30;
  const c = 2 * Math.PI * r;
  const offset = c - (pct / 100) * c;
  const color = STATUS_STYLE[status].ring;
  return (
    <div className="relative w-20 h-20 shrink-0">
      <svg viewBox="0 0 72 72" className="w-20 h-20 -rotate-90">
        <circle cx="36" cy="36" r={r} fill="none" stroke="#2a3038" strokeWidth="7" />
        <circle
          cx="36" cy="36" r={r} fill="none" stroke={color} strokeWidth="7"
          strokeDasharray={c} strokeDashoffset={offset} strokeLinecap="round"
          style={{ transition: "stroke-dashoffset 0.5s ease", filter: status === "red" ? `drop-shadow(0 0 4px ${color})` : "none" }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <span className="font-mono text-[11px] font-bold" style={{ color }}>{Math.round(pct)}%</span>
      </div>
    </div>
  );
}

function StatBadge({ icon: Icon, label, value, color }) {
  return (
    <div className="flex items-center gap-2 bg-slate-900/60 border border-slate-700/60 rounded-lg px-3 py-2">
      <Icon size={16} style={{ color }} />
      <div className="leading-tight">
        <div className="text-[10px] uppercase tracking-wide text-slate-400 font-semibold">{label}</div>
        <div className="text-sm font-mono font-bold" style={{ color }}>{value}</div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// TAB 1: Dashboard
// ---------------------------------------------------------------------------

function Dashboard({ vehicle, setVehicle, parts, setParts }) {
  const statuses = useMemo(
    () => PARTS_DEF.map((p) => ({ part: p, s: getPartStatus(p, parts[p.id], vehicle) })),
    [parts, vehicle]
  );
  const counts = useMemo(() => {
    const c = { green: 0, yellow: 0, red: 0 };
    statuses.forEach(({ s }) => c[s.status]++);
    return c;
  }, [statuses]);

  const updatePartField = (id, field, value) => {
    setParts((prev) => ({ ...prev, [id]: { ...prev[id], [field]: value } }));
  };

  return (
    <div className="space-y-5">
      {/* Vehicle input console */}
      <div className="bg-slate-900/70 border border-slate-700/60 rounded-xl p-4 sm:p-5">
        <div className="flex items-center gap-2 mb-4">
          <Gauge size={18} className="text-amber-400" />
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-200" style={{ fontFamily: "Oswald, sans-serif" }}>
            Consola de Kilometraje
          </h2>
        </div>
        <div className="grid sm:grid-cols-2 gap-4 mb-4">
          <div>
            <label className="text-[11px] uppercase tracking-wide text-slate-400 font-semibold">Kilometraje Actual de la Furgoneta</label>
            <div className="mt-1 flex items-center bg-slate-950 border border-slate-700 rounded-lg overflow-hidden focus-within:border-amber-500">
              <input
                type="number" value={vehicle.currentKm}
                onChange={(e) => setVehicle((v) => ({ ...v, currentKm: Number(e.target.value) || 0 }))}
                className="w-full bg-transparent px-3 py-2.5 font-mono text-lg font-bold text-amber-300 outline-none"
              />
              <span className="px-3 text-xs text-slate-500 font-mono">km</span>
            </div>
          </div>
          <div>
            <label className="text-[11px] uppercase tracking-wide text-slate-400 font-semibold">Uso Promedio Diario</label>
            <div className="mt-1 flex items-center bg-slate-950 border border-slate-700 rounded-lg overflow-hidden focus-within:border-amber-500">
              <input
                type="number" value={vehicle.dailyAvg}
                onChange={(e) => setVehicle((v) => ({ ...v, dailyAvg: Number(e.target.value) || 0 }))}
                className="w-full bg-transparent px-3 py-2.5 font-mono text-lg font-bold text-blue-300 outline-none"
              />
              <span className="px-3 text-xs text-slate-500 font-mono">km/día</span>
            </div>
          </div>
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="text-[11px] uppercase tracking-wide text-slate-400 font-semibold">Tipo de Aceite de Motor</label>
            <select
              value={vehicle.oilType}
              onChange={(e) => setVehicle((v) => ({ ...v, oilType: e.target.value }))}
              className="mt-1 w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 outline-none focus:border-amber-500"
            >
              <option value="mineral">Mineral 15W-40 CI-4/CK-4 (cada 5.000 km)</option>
              <option value="semi">Semisintético 10W-40 (cada 7.500 km)</option>
            </select>
          </div>
          <div>
            <label className="text-[11px] uppercase tracking-wide text-slate-400 font-semibold">Distribución</label>
            <select
              value={vehicle.beltType}
              onChange={(e) => setVehicle((v) => ({ ...v, beltType: e.target.value }))}
              className="mt-1 w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 outline-none focus:border-amber-500"
            >
              <option value="banda">Banda de distribución (cada 50.000 km)</option>
              <option value="cadenilla">Cadenilla (inspección a los 100.000 km)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Summary badges */}
      <div className="flex flex-wrap gap-3">
        <StatBadge icon={CheckCircle2} label="Al día" value={counts.green} color="#34d399" />
        <StatBadge icon={Clock} label="Próximo a vencer" value={counts.yellow} color="#fbbf24" />
        <StatBadge icon={AlertTriangle} label="Vencido / Urgente" value={counts.red} color="#f0453f" />
      </div>

      {/* Cards grid */}
      <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {statuses.map(({ part, s }) => {
          const Icon = ICONS[part.icon];
          const st = STATUS_STYLE[s.status];
          const partState = parts[part.id];
          return (
            <div
              key={part.id}
              className={`rounded-xl border ${st.border} p-4 flex flex-col gap-3`}
              style={{ background: `linear-gradient(180deg, ${st.bg}, rgba(15,18,23,0.4))`, boxShadow: s.status === "red" ? "0 0 18px rgba(240,69,63,0.25)" : "none" }}
            >
              <div className="flex items-start gap-3">
                <RadialGauge pct={s.pct} status={s.status} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <Icon size={14} className="text-slate-400 shrink-0" />
                    {part.critical && <ShieldAlert size={13} className="text-orange-400 shrink-0" />}
                    <span className={`text-[10px] font-bold tracking-wider px-1.5 py-0.5 rounded ${st.text}`} style={{ background: st.bg }}>
                      {st.label}
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-slate-100 mt-1 leading-snug">{part.name}</h3>
                  <p className="text-[11px] text-slate-400 mt-1 leading-snug">{part.note}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px] font-mono">
                <div className="bg-slate-950/60 rounded-md px-2 py-1.5">
                  <div className="text-slate-500 text-[9px] uppercase">Intervalo</div>
                  <div className="text-slate-200 font-bold">{fmt(s.interval)} km</div>
                </div>
                <div className="bg-slate-950/60 rounded-md px-2 py-1.5">
                  <div className="text-slate-500 text-[9px] uppercase">Próximo en</div>
                  <div className={`font-bold ${s.remaining <= 0 ? "text-red-400" : "text-slate-200"}`}>
                    {s.remaining <= 0 ? `${fmt(Math.abs(s.remaining))} km atrás` : `${fmt(s.remaining)} km`}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                <Calendar size={12} />
                {s.estDate ? <span>Estimado: <span className="text-slate-200 font-medium">{fmtDate(s.estDate)}</span></span> : <span>Vencido — atender ahora</span>}
              </div>

              <div className="border-t border-slate-700/50 pt-2 grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[9px] uppercase text-slate-500">Último cambio (km)</label>
                  <input
                    type="number" value={partState.lastChangeKm}
                    onChange={(e) => updatePartField(part.id, "lastChangeKm", Number(e.target.value) || 0)}
                    className="w-full mt-0.5 bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs font-mono text-slate-200 outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="text-[9px] uppercase text-slate-500">Fecha último cambio</label>
                  <input
                    type="date" value={partState.lastChangeDate || ""}
                    onChange={(e) => updatePartField(part.id, "lastChangeDate", e.target.value)}
                    className="w-full mt-0.5 bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs font-mono text-slate-200 outline-none focus:border-amber-500"
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// TAB 2: Ficha Técnica
// ---------------------------------------------------------------------------

function SpecPlate({ icon: Icon, title, children, accent = "#f7a828" }) {
  return (
    <div className="bg-slate-900/70 border border-slate-700/60 rounded-xl p-4">
      <div className="flex items-center gap-2 mb-2 pb-2 border-b border-slate-700/50">
        <Icon size={16} style={{ color: accent }} />
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">{title}</h3>
      </div>
      <div className="text-sm text-slate-300 space-y-1 leading-relaxed">{children}</div>
    </div>
  );
}

function TechSheet() {
  return (
    <div className="space-y-5">
      <div className="bg-gradient-to-r from-slate-900 to-slate-800 border border-amber-600/40 rounded-xl p-4 flex items-center gap-4">
        <div className="bg-slate-950 border-2 border-amber-500 rounded-md px-4 py-2 font-mono text-xl font-bold tracking-widest text-amber-300">
          XML 6531E22
        </div>
        <div>
          <div className="text-slate-200 font-semibold" style={{ fontFamily: "Oswald, sans-serif" }}>GOLDEN DRAGON</div>
          <div className="text-xs text-slate-400">Motor Turbo Diésel Intercooler · Common Rail High Pressure</div>
        </div>
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        <SpecPlate icon={Droplet} title="Aceite de Motor" accent="#f7a828">
          <p>Viscosidad <b className="text-slate-100">15W-40</b> o <b className="text-slate-100">10W-40</b></p>
          <p>Especificación API <b className="text-slate-100">CI-4, CJ-4 o CK-4</b> para Diésel Turbo</p>
          <p>Capacidad: <b className="text-slate-100">6.0 – 7.0 L</b> con filtro</p>
        </SpecPlate>
        <SpecPlate icon={Settings2} title="Aceite de Caja de Cambios" accent="#2f7dd1">
          <p><b className="text-slate-100">SAE 80W-90 GL-4 / GL-5</b></p>
          <p>Capacidad: <b className="text-slate-100">2.2 L</b></p>
        </SpecPlate>
        <SpecPlate icon={CircleDot} title="Aceite de Diferencial (Corona)" accent="#2f7dd1">
          <p><b className="text-slate-100">SAE 85W-140 GL-5</b> Heavy Duty</p>
          <p>Capacidad: <b className="text-slate-100">2.5 L</b></p>
        </SpecPlate>
        <SpecPlate icon={Droplets} title="Líquido de Frenos y Embrague" accent="#f0453f">
          <p><b className="text-slate-100">DOT 4</b> Heavy Duty</p>
        </SpecPlate>
        <SpecPlate icon={Thermometer} title="Refrigerante" accent="#22d3ee">
          <p>Etilenglicol orgánico Heavy Duty (rojo/verde)</p>
          <p>Capacidad del sistema: <b className="text-slate-100">9.0 – 10.0 L</b></p>
        </SpecPlate>
        <SpecPlate icon={Disc} title="Neumáticos" accent="#34d399">
          <p>Carga "C" Comercial: <b className="text-slate-100">195 R15C</b> o <b className="text-slate-100">215/70 R15C</b></p>
          <p>Presión: <b className="text-slate-100">45–50 PSI</b> delante / <b className="text-slate-100">50–55 PSI</b> atrás (cargado)</p>
        </SpecPlate>
      </div>

      <div className="bg-amber-950/30 border border-amber-600/50 rounded-xl p-4">
        <div className="flex items-center gap-2 mb-3">
          <Zap size={17} className="text-amber-400" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-amber-300">Protocolo de Cuidado del Turbo</h3>
        </div>
        <ol className="space-y-2 text-sm text-slate-200">
          <li className="flex gap-2"><span className="font-mono font-bold text-amber-400 shrink-0">1.</span>Al encender en frío: dejar el motor en ralentí de 1 a 2 minutos antes de acelerar.</li>
          <li className="flex gap-2"><span className="font-mono font-bold text-amber-400 shrink-0">2.</span>Al llegar de un viaje largo: dejar el motor en ralentí 2 minutos antes de apagar, para enfriar el lubricante del turbo y evitar la carbonización.</li>
        </ol>
      </div>

      <div className="bg-red-950/30 border border-red-600/50 rounded-xl p-4">
        <div className="flex items-center gap-2 mb-3">
          <AlertTriangle size={17} className="text-red-400" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-red-300">Cuidados Críticos · Sistema Common Rail</h3>
        </div>
        <ul className="space-y-2 text-sm text-slate-200">
          <li className="flex gap-2"><span className="text-red-400 shrink-0">•</span>Nunca dejar bajar el tanque a menos de 1/4, para evitar absorber sedimentos.</li>
          <li className="flex gap-2"><span className="text-red-400 shrink-0">•</span>Drenar la trampa de agua del filtro diésel semanalmente o al encender el testigo del tablero.</li>
        </ul>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// TAB 3: Registro de Piezas y Cambios
// ---------------------------------------------------------------------------

const emptyEntry = () => ({
  fecha: todayISO(), km: "", parteId: "", servicio: "", categoria: CATEGORIES[0], costo: "", marca: "", mecanico: "",
});

function HistoryLog({ history, setHistory, parts, setParts, vehicle }) {
  const [form, setForm] = useState(emptyEntry());
  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState("Todas");
  const [syncMsg, setSyncMsg] = useState("");

  const partOptions = PARTS_DEF;

  const onPartChange = (id) => {
    const p = partOptions.find((p) => p.id === id);
    setForm((f) => ({ ...f, parteId: id, categoria: p ? p.category : f.categoria, servicio: f.servicio || (p ? p.name : "") }));
  };

  const addEntry = () => {
    if (!form.km || !form.servicio) return;
    setHistory((h) => [{ id: Date.now() + "-" + Math.random().toString(36).slice(2, 7), ...form, km: Number(form.km), costo: Number(form.costo) || 0 }, ...h]);
    setForm(emptyEntry());
  };

  const deleteEntry = (id) => setHistory((h) => h.filter((e) => e.id !== id));

  const filtered = useMemo(() => {
    return history
      .filter((e) => (catFilter === "Todas" ? true : e.categoria === catFilter))
      .filter((e) => {
        const q = search.toLowerCase();
        if (!q) return true;
        return [e.servicio, e.marca, e.mecanico].join(" ").toLowerCase().includes(q);
      })
      .sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
  }, [history, search, catFilter]);

  const syncAlerts = () => {
    const updated = { ...parts };
    let count = 0;
    PARTS_DEF.forEach((p) => {
      const matches = history.filter((e) => e.parteId === p.id);
      if (matches.length === 0) return;
      const best = matches.reduce((a, b) => (b.km > a.km ? b : a));
      if (!updated[p.id] || best.km !== updated[p.id].lastChangeKm || best.fecha !== updated[p.id].lastChangeDate) {
        updated[p.id] = { lastChangeKm: best.km, lastChangeDate: best.fecha };
        count++;
      }
    });
    setParts(updated);
    setSyncMsg(count > 0 ? `${count} pieza(s) actualizadas desde la bitácora.` : "Todo ya estaba sincronizado.");
    setTimeout(() => setSyncMsg(""), 3500);
  };

  return (
    <div className="space-y-5">
      {/* Add form */}
      <div className="bg-slate-900/70 border border-slate-700/60 rounded-xl p-4">
        <div className="flex items-center gap-2 mb-3">
          <ClipboardList size={17} className="text-amber-400" />
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-200">Registrar Mantenimiento</h2>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="text-[10px] uppercase text-slate-500">Fecha</label>
            <input type="date" value={form.fecha} onChange={(e) => setForm((f) => ({ ...f, fecha: e.target.value }))}
              className="w-full mt-0.5 bg-slate-950 border border-slate-700 rounded px-2 py-1.5 text-sm text-slate-200 outline-none focus:border-amber-500" />
          </div>
          <div>
            <label className="text-[10px] uppercase text-slate-500">Kilometraje</label>
            <input type="number" placeholder="Ej. 241500" value={form.km} onChange={(e) => setForm((f) => ({ ...f, km: e.target.value }))}
              className="w-full mt-0.5 bg-slate-950 border border-slate-700 rounded px-2 py-1.5 text-sm font-mono text-slate-200 outline-none focus:border-amber-500" />
          </div>
          <div>
            <label className="text-[10px] uppercase text-slate-500">Pieza / Sistema</label>
            <select value={form.parteId} onChange={(e) => onPartChange(e.target.value)}
              className="w-full mt-0.5 bg-slate-950 border border-slate-700 rounded px-2 py-1.5 text-sm text-slate-200 outline-none focus:border-amber-500">
              <option value="">— General / Otro —</option>
              {partOptions.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
          <div>
            <label className="text-[10px] uppercase text-slate-500">Categoría</label>
            <select value={form.categoria} onChange={(e) => setForm((f) => ({ ...f, categoria: e.target.value }))}
              className="w-full mt-0.5 bg-slate-950 border border-slate-700 rounded px-2 py-1.5 text-sm text-slate-200 outline-none focus:border-amber-500">
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div className="lg:col-span-2">
            <label className="text-[10px] uppercase text-slate-500">Pieza / Servicio Realizado</label>
            <input type="text" placeholder='Ej. "Cambio de Filtro Diésel Racor/Trampa de Agua"' value={form.servicio} onChange={(e) => setForm((f) => ({ ...f, servicio: e.target.value }))}
              className="w-full mt-0.5 bg-slate-950 border border-slate-700 rounded px-2 py-1.5 text-sm text-slate-200 outline-none focus:border-amber-500" />
          </div>
          <div>
            <label className="text-[10px] uppercase text-slate-500">Costo Total ($)</label>
            <input type="number" placeholder="0" value={form.costo} onChange={(e) => setForm((f) => ({ ...f, costo: e.target.value }))}
              className="w-full mt-0.5 bg-slate-950 border border-slate-700 rounded px-2 py-1.5 text-sm font-mono text-slate-200 outline-none focus:border-amber-500" />
          </div>
          <div>
            <label className="text-[10px] uppercase text-slate-500">Marca del Repuesto</label>
            <input type="text" placeholder="Ej. Mobil Delvac" value={form.marca} onChange={(e) => setForm((f) => ({ ...f, marca: e.target.value }))}
              className="w-full mt-0.5 bg-slate-950 border border-slate-700 rounded px-2 py-1.5 text-sm text-slate-200 outline-none focus:border-amber-500" />
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <label className="text-[10px] uppercase text-slate-500">Mecánico / Taller</label>
            <input type="text" placeholder="Nombre del mecánico o taller" value={form.mecanico} onChange={(e) => setForm((f) => ({ ...f, mecanico: e.target.value }))}
              className="w-full mt-0.5 bg-slate-950 border border-slate-700 rounded px-2 py-1.5 text-sm text-slate-200 outline-none focus:border-amber-500" />
          </div>
          <div className="flex items-end">
            <button onClick={addEntry} className="w-full flex items-center justify-center gap-1.5 bg-amber-600 hover:bg-amber-500 text-slate-950 font-bold text-sm rounded-lg px-3 py-2 transition-colors">
              <Plus size={16} /> Agregar
            </button>
          </div>
        </div>
      </div>

      {/* Sync + filters */}
      <div className="flex flex-wrap items-center gap-3">
        <button onClick={syncAlerts} className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold uppercase tracking-wide rounded-lg px-3 py-2 transition-colors">
          <RefreshCw size={14} /> Sincronizar Alertas
        </button>
        {syncMsg && <span className="text-xs text-emerald-400">{syncMsg}</span>}
        <div className="flex-1 min-w-[160px] flex items-center gap-1.5 bg-slate-950 border border-slate-700 rounded-lg px-2.5">
          <Search size={14} className="text-slate-500" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar servicio, marca, mecánico..."
            className="w-full bg-transparent py-2 text-sm text-slate-200 outline-none" />
        </div>
        <div className="flex items-center gap-1.5 bg-slate-950 border border-slate-700 rounded-lg px-2.5">
          <FilterIcon size={14} className="text-slate-500" />
          <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className="bg-transparent py-2 text-sm text-slate-200 outline-none">
            <option value="Todas">Todas las categorías</option>
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="bg-slate-900/70 border border-slate-700/60 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-950/60 text-[10px] uppercase tracking-wide text-slate-400">
                <th className="text-left px-3 py-2">Fecha</th>
                <th className="text-left px-3 py-2">Km</th>
                <th className="text-left px-3 py-2">Servicio</th>
                <th className="text-left px-3 py-2">Categoría</th>
                <th className="text-left px-3 py-2">Marca</th>
                <th className="text-left px-3 py-2">Taller</th>
                <th className="text-right px-3 py-2">Costo</th>
                <th className="px-2 py-2"></th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 && (
                <tr><td colSpan={8} className="text-center text-slate-500 py-6 text-sm">Sin registros todavía. Agrega el primer mantenimiento arriba.</td></tr>
              )}
              {filtered.map((e) => (
                <tr key={e.id} className="border-t border-slate-800 hover:bg-slate-800/30">
                  <td className="px-3 py-2 whitespace-nowrap text-slate-300">{fmtDate(e.fecha)}</td>
                  <td className="px-3 py-2 font-mono text-slate-300">{fmt(e.km)}</td>
                  <td className="px-3 py-2 text-slate-200">{e.servicio}</td>
                  <td className="px-3 py-2">
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded" style={{ color: CATEGORY_COLOR[e.categoria], background: "rgba(255,255,255,0.05)" }}>
                      {e.categoria}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-slate-400">{e.marca || "—"}</td>
                  <td className="px-3 py-2 text-slate-400">{e.mecanico || "—"}</td>
                  <td className="px-3 py-2 text-right font-mono text-slate-200">{fmtMoney(e.costo)}</td>
                  <td className="px-2 py-2 text-right">
                    <button onClick={() => deleteEntry(e.id)} className="text-slate-500 hover:text-red-400 transition-colors">
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// TAB 4: Gastos y Respaldos
// ---------------------------------------------------------------------------

function Expenses({ history, vehicle, parts, setVehicle, setParts, setHistory }) {
  const fileRef = useRef(null);
  const [importMsg, setImportMsg] = useState("");
  const [copyMsg, setCopyMsg] = useState("");
  const [showPaste, setShowPaste] = useState(false);
  const [pasteText, setPasteText] = useState("");

  const total = useMemo(() => history.reduce((s, e) => s + (Number(e.costo) || 0), 0), [history]);
  const byCategory = useMemo(() => {
    const map = Object.fromEntries(CATEGORIES.map((c) => [c, 0]));
    history.forEach((e) => { map[e.categoria] = (map[e.categoria] || 0) + (Number(e.costo) || 0); });
    return map;
  }, [history]);
  const maxCat = Math.max(1, ...Object.values(byCategory));

  const buildPayload = () => JSON.stringify(
    { vehicle, parts, history, exportedAt: new Date().toISOString(), meta: "Golden Dragon XML 6531E22" },
    null, 2
  );

  const applyImportedData = (raw) => {
    try {
      const data = JSON.parse(raw);
      if (data.vehicle) setVehicle(data.vehicle);
      if (data.parts) setParts(data.parts);
      if (data.history) setHistory(data.history);
      return true;
    } catch {
      return false;
    }
  };

  // Descarga de archivo — funciona bien en computador; en algunos navegadores
  // móviles (sobre todo dentro de apps con vista integrada) puede no disparar
  // la descarga, por eso existe también la opción de copiar/pegar más abajo.
  const exportFile = () => {
    const blob = new Blob([buildPayload()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `bitacora-golden-dragon-${todayISO()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const copyToClipboard = async () => {
    try {
      await navigator.clipboard.writeText(buildPayload());
      setCopyMsg("Copiado. Pégalo donde quieras guardarlo (notas, chat, correo).");
    } catch {
      setCopyMsg("No se pudo copiar automáticamente; usa 'Exportar archivo' en su lugar.");
    }
    setTimeout(() => setCopyMsg(""), 4000);
  };

  const importFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setImportMsg(applyImportedData(reader.result) ? "Datos importados correctamente." : "El archivo no es un JSON válido de esta bitácora.");
      setTimeout(() => setImportMsg(""), 4000);
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const importFromPaste = () => {
    if (!pasteText.trim()) return;
    const ok = applyImportedData(pasteText);
    setImportMsg(ok ? "Datos importados correctamente." : "Ese texto no es un JSON válido de esta bitácora.");
    if (ok) { setPasteText(""); setShowPaste(false); }
    setTimeout(() => setImportMsg(""), 4000);
  };

  return (
    <div className="space-y-5">
      <div className="grid sm:grid-cols-3 gap-4">
        <div className="bg-slate-900/70 border border-amber-600/40 rounded-xl p-4 sm:col-span-1">
          <div className="flex items-center gap-2 text-slate-400 text-xs uppercase tracking-wide font-semibold">
            <DollarSign size={14} /> Total Invertido
          </div>
          <div className="text-3xl font-mono font-bold text-amber-300 mt-2">{fmtMoney(total)}</div>
          <div className="text-xs text-slate-500 mt-1">{history.length} registro(s) en la bitácora</div>
        </div>
        <div className="bg-slate-900/70 border border-slate-700/60 rounded-xl p-4 sm:col-span-2">
          <div className="flex items-center gap-2 text-slate-400 text-xs uppercase tracking-wide font-semibold mb-3">
            <BarChart3 size={14} /> Desglose de Costos por Categoría
          </div>
          <div className="space-y-2.5">
            {CATEGORIES.map((c) => (
              <div key={c}>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-300">{c}</span>
                  <span className="font-mono text-slate-400">{fmtMoney(byCategory[c])}</span>
                </div>
                <div className="w-full h-2 bg-slate-950 rounded-full overflow-hidden">
                  <div className="h-full rounded-full" style={{ width: `${(byCategory[c] / maxCat) * 100}%`, background: CATEGORY_COLOR[c] }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="bg-blue-950/25 border border-blue-600/40 rounded-xl p-4 flex gap-3">
        <Info size={18} className="text-blue-400 shrink-0 mt-0.5" />
        <p className="text-xs text-slate-300 leading-relaxed">
          Esta bitácora se guarda automáticamente en tu cuenta de Claude (no en el navegador), así que si abres <b className="text-slate-100">esta misma conversación o enlace</b> desde tu celular con la misma cuenta, los datos ya deberían aparecer solos — sin exportar ni importar nada. El módulo de abajo es solo para respaldos manuales o para pasar los datos a otra conversación.
        </p>
      </div>

      <div className="bg-slate-900/70 border border-slate-700/60 rounded-xl p-4">
        <div className="flex items-center gap-2 mb-3">
          <FileSpreadsheet size={16} className="text-blue-400" />
          <h3 className="text-sm font-bold uppercase tracking-wider text-slate-200">Módulo de Respaldos</h3>
        </div>

        <p className="text-[11px] uppercase tracking-wide text-slate-500 font-semibold mb-2">Opción 1 · Copiar y pegar (recomendado en celular)</p>
        <div className="flex flex-wrap gap-3 mb-4">
          <button onClick={copyToClipboard} className="flex items-center gap-1.5 bg-amber-600 hover:bg-amber-500 text-slate-950 text-sm font-bold rounded-lg px-4 py-2 transition-colors">
            <ClipboardList size={15} /> Copiar Bitácora
          </button>
          <button onClick={() => setShowPaste((v) => !v)} className="flex items-center gap-1.5 bg-slate-700 hover:bg-slate-600 text-white text-sm font-bold rounded-lg px-4 py-2 transition-colors">
            <Upload size={15} /> Pegar y Restaurar
          </button>
        </div>
        {copyMsg && <p className="text-xs text-emerald-400 -mt-2 mb-3">{copyMsg}</p>}
        {showPaste && (
          <div className="mb-4 space-y-2">
            <textarea
              value={pasteText} onChange={(e) => setPasteText(e.target.value)}
              placeholder="Pega aquí el JSON que copiaste antes..."
              rows={5}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs font-mono text-slate-200 outline-none focus:border-amber-500"
            />
            <button onClick={importFromPaste} className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-lg px-3 py-1.5 transition-colors">
              <CheckCircle2 size={14} /> Confirmar Importación
            </button>
          </div>
        )}

        <p className="text-[11px] uppercase tracking-wide text-slate-500 font-semibold mb-2">Opción 2 · Archivo JSON (mejor en computador)</p>
        <div className="flex flex-wrap gap-3">
          <button onClick={exportFile} className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold rounded-lg px-4 py-2 transition-colors">
            <Download size={15} /> Exportar Archivo
          </button>
          <button onClick={() => fileRef.current?.click()} className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-500 text-white text-sm font-bold rounded-lg px-4 py-2 transition-colors">
            <Upload size={15} /> Importar Archivo
          </button>
          <input ref={fileRef} type="file" accept="application/json" className="hidden" onChange={importFile} />
        </div>
        {importMsg && <p className="text-xs text-emerald-400 mt-2">{importMsg}</p>}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main App
// ---------------------------------------------------------------------------

const TABS = [
  { id: "dashboard", label: "Estado y Alertas", icon: LayoutDashboard },
  { id: "ficha", label: "Ficha Técnica", icon: Info },
  { id: "registro", label: "Registro / Bitácora", icon: ClipboardList },
  { id: "gastos", label: "Gastos y Respaldos", icon: DollarSign },
];

export default function GoldenDragonManual() {
  const [tab, setTab] = useState("dashboard");
  const [vehicle, setVehicle] = useState(defaultVehicle);
  const [parts, setParts] = useState(defaultParts());
  const [history, setHistory] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [saveState, setSaveState] = useState("idle"); // idle | saving | saved

  useEffect(() => {
    (async () => {
      try {
        const res = await window.storage.get(STORAGE_KEY, false);
        if (res && res.value) {
          const data = JSON.parse(res.value);
          if (data.vehicle) setVehicle(data.vehicle);
          if (data.parts) setParts(data.parts);
          if (data.history) setHistory(data.history);
        }
      } catch (err) {
        // no previous data — start fresh
      } finally {
        setLoaded(true);
      }
    })();
  }, []);

  useEffect(() => {
    if (!loaded) return;
    setSaveState("saving");
    const t = setTimeout(async () => {
      try {
        await window.storage.set(STORAGE_KEY, JSON.stringify({ vehicle, parts, history }), false);
        setSaveState("saved");
      } catch (err) {
        setSaveState("idle");
      }
    }, 500);
    return () => clearTimeout(t);
  }, [vehicle, parts, history, loaded]);

  return (
    <div className="min-h-screen text-slate-200" style={{ background: "#10131a", fontFamily: "Inter, sans-serif" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Oswald:wght@500;600;700&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@500;600;700&display=swap');
        * { font-family: 'Inter', sans-serif; }
        .font-mono { font-family: 'JetBrains Mono', monospace; }
        input[type="date"]::-webkit-calendar-picker-indicator { filter: invert(0.6); }
      `}</style>

      {/* Header */}
      <header className="border-b border-slate-700/60" style={{ background: "#161a21" }}>
        {/* thin hazard-tape accent line — decorative only, never overlaps content */}
        <div
          className="h-1.5 w-full"
          style={{ background: "repeating-linear-gradient(135deg, #f7a828 0px, #f7a828 10px, #14171c 10px, #14171c 20px)" }}
        />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="bg-amber-500 rounded-lg p-2">
              <Bus size={24} className="text-slate-950" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-bold tracking-wide text-slate-50" style={{ fontFamily: "Oswald, sans-serif" }}>
                MANUAL MECÁNICO INTEGRAL
              </h1>
              <p className="text-[11px] sm:text-xs text-slate-400 tracking-wide">
                Sistema de Alertas y Bitácora · Furgoneta <span className="text-amber-400 font-semibold">Golden Dragon XML 6531E22</span> · Turbo Diésel
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-mono text-slate-500">
            <span className={`w-1.5 h-1.5 rounded-full ${saveState === "saving" ? "bg-yellow-400 animate-pulse" : "bg-emerald-400"}`} />
            {saveState === "saving" ? "Guardando..." : "Datos guardados"}
          </div>
        </div>

        {/* Tab nav — solid background, no overlay, so labels are always legible */}
        <nav className="bg-slate-950 border-t border-slate-800">
          <div className="max-w-7xl mx-auto px-2 sm:px-6 flex gap-1 overflow-x-auto">
            {TABS.map((t) => {
              const Icon = t.icon;
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  className={`flex items-center gap-1.5 px-3.5 py-2.5 text-xs sm:text-sm font-semibold whitespace-nowrap border-b-2 transition-colors ${
                    active ? "border-amber-500 text-amber-400 bg-slate-900/80" : "border-transparent text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <Icon size={15} /> {t.label}
                </button>
              );
            })}
          </div>
        </nav>
      </header>

      {/* Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
        {!loaded ? (
          <div className="text-center text-slate-500 py-20 text-sm">Cargando bitácora...</div>
        ) : (
          <>
            {tab === "dashboard" && <Dashboard vehicle={vehicle} setVehicle={setVehicle} parts={parts} setParts={setParts} />}
            {tab === "ficha" && <TechSheet />}
            {tab === "registro" && <HistoryLog history={history} setHistory={setHistory} parts={parts} setParts={setParts} vehicle={vehicle} />}
            {tab === "gastos" && <Expenses history={history} vehicle={vehicle} parts={parts} setVehicle={setVehicle} setParts={setParts} setHistory={setHistory} />}
          </>
        )}
      </main>

      <footer className="text-center text-[11px] text-slate-600 py-6">
        Panel de taller · Golden Dragon XML 6531E22 · Los datos se guardan automáticamente
      </footer>
    </div>
  );
}
