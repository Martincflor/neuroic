/* ============================================================
   NeuroIC — Sistema de interconsultas y seguimiento neurológico
   Almacenamiento local (localStorage). Versión demo.
   ============================================================ */

/* ============================================================
   CÓDIGO DE ACCESO — edite estas dos líneas antes de compartir:
   - habilitado: true (pide código) / false (entra directo)
   - codigo: el código que entregará al personal autorizado
   ============================================================ */
const ACCESO = {
  habilitado: true,
  codigo: "NEURO2026",
};

(() => {
  "use strict";

  const STORE_KEY = "neuroic-data-v1";

  const VIEW_TITLES = {
    dashboard: "Panel de control",
    nueva: "Nueva interconsulta",
    activas: "Interconsultas",
    pacientes: "Pacientes",
    pendientes: "Pendientes",
    reportes: "Reportes",
    hoja: "Hoja de cálculo",
    config: "Configuración",
  };

  const PENDING_TYPES = [
    "RM", "TAC", "EEG", "EMG", "LCR", "Laboratorio",
    "Reevaluación", "Interconsulta a otra especialidad", "Otro",
  ];

  let state = loadState();

  /* ---------------- Persistencia ---------------- */

  function loadState() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.pacientes) && Array.isArray(parsed.consultas)) {
          parsed.seq = parsed.seq || { pac: 1, ic: 1, pend: 1, seg: 1 };
          return parsed;
        }
      }
    } catch (_) { /* datos corruptos: empezar limpio */ }
    return { pacientes: [], consultas: [], seq: { pac: 1, ic: 1, pend: 1, seg: 1 } };
  }

  function saveState() {
    localStorage.setItem(STORE_KEY, JSON.stringify(state));
  }

  function nextId(prefix, key) {
    const n = state.seq[key]++;
    const year = new Date().getFullYear();
    if (key === "ic") return `IC-${year}-${String(n).padStart(4, "0")}`;
    return `${prefix}-${String(n).padStart(5, "0")}`;
  }

  /* ---------------- Utilidades ---------------- */

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  function esc(v) {
    return String(v == null ? "" : v)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function todayISO() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  function nowTime() {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  }

  function fmtDate(iso) {
    if (!iso) return "—";
    const [y, m, d] = iso.split("-");
    if (!y || !m || !d) return iso;
    return `${d}/${m}/${y}`;
  }

  function fmtDateTime(iso) {
    if (!iso) return "—";
    const [date, time] = iso.split("T");
    return time ? `${fmtDate(date)} ${time.slice(0, 5)}` : fmtDate(date);
  }

  function slug(s) {
    return String(s || "").toLowerCase()
      .normalize("NFD").replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  }

  function norm(s) {
    return String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  }

  function patientOf(consulta) {
    return state.pacientes.find((p) => p.id === consulta.pacienteId) || null;
  }

  function consultaById(id) {
    return state.consultas.find((c) => c.id === id) || null;
  }

  function estadoBadge(estado) {
    return `<span class="badge est-${slug(estado)}">${esc(estado)}</span>`;
  }

  function prioridadBadge(p) {
    return `<span class="badge prio-${slug(p)}">${esc(p || "Ordinaria")}</span>`;
  }

  function pendBadge(estado, vencido) {
    if (vencido && estado === "Pendiente") return `<span class="badge pend-vencido">Vencido</span>`;
    return `<span class="badge pend-${slug(estado)}">${esc(estado)}</span>`;
  }

  function pendVencido(pend) {
    if (pend.estado !== "Pendiente" || !pend.fechaSolicitada) return false;
    const dias = (Date.parse(todayISO()) - Date.parse(pend.fechaSolicitada)) / 86400000;
    return dias > 7;
  }

  function mainDx(c) {
    return c.dxPrincipal || c.dxActualizado || c.dxInicial || c.diagnosticoSindromico || "";
  }

  function download(filename, text, mime) {
    const blob = new Blob([text], { type: mime || "text/plain;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  /* ---------------- Pacientes ---------------- */

  function findPatientBy(hc, dni) {
    hc = String(hc || "").trim();
    dni = String(dni || "").trim();
    return state.pacientes.find((p) =>
      (hc && String(p.hc).trim() === hc) || (dni && String(p.dni).trim() === dni)
    ) || null;
  }

  function upsertPatient(data) {
    let p = findPatientBy(data.hc, data.dni);
    if (p) {
      // Actualizar datos vacíos con la nueva información
      ["hc", "dni", "nombre", "edad", "sexo", "telefono", "notas"].forEach((k) => {
        if (data[k]) p[k] = data[k];
      });
      return p;
    }
    p = {
      id: nextId("PAC", "pac"),
      hc: data.hc || "",
      dni: data.dni || "",
      nombre: data.nombre || "",
      edad: data.edad || "",
      sexo: data.sexo || "",
      telefono: data.telefono || "",
      notas: data.notas || "",
      creadoEn: todayISO(),
    };
    state.pacientes.push(p);
    return p;
  }

  function consultasDe(pacienteId) {
    return state.consultas
      .filter((c) => c.pacienteId === pacienteId)
      .sort((a, b) => (b.fechaSolicitud || "").localeCompare(a.fechaSolicitud || ""));
  }

  /* ---------------- Navegación ---------------- */

  function showView(name) {
    $$(".view").forEach((v) => v.classList.remove("active"));
    const view = document.getElementById(name);
    if (view) view.classList.add("active");
    $$(".nav-btn").forEach((b) => b.classList.toggle("active", b.dataset.view === name));
    $("#viewTitle").textContent = VIEW_TITLES[name] || "NeuroIC";
    $("#globalResults").classList.add("hidden");
    renderAll();
  }

  $$(".nav-btn").forEach((b) => b.addEventListener("click", () => showView(b.dataset.view)));

  document.addEventListener("click", (e) => {
    const jump = e.target.closest("[data-view-jump]");
    if (jump) showView(jump.dataset.viewJump);
    const closer = e.target.closest("[data-close-dialog]");
    if (closer) {
      const dlg = document.getElementById(closer.dataset.closeDialog);
      if (dlg) dlg.close();
    }
  });

  /* ---------------- Render general ---------------- */

  function renderAll() {
    renderMetrics();
    renderDashboardLists();
    renderConsultaList();
    renderPatientList();
    renderPendingList();
    renderReports();
    renderSheetView();
  }

  function activeConsultas() {
    return state.consultas.filter((c) => c.estado !== "Cerrada" && c.estado !== "Archivo pasivo");
  }

  function allPendings() {
    const out = [];
    state.consultas.forEach((c) => {
      (c.pendientes || []).forEach((p) => out.push({ pend: p, consulta: c }));
    });
    return out;
  }

  function renderMetrics() {
    const act = activeConsultas();
    $("#mActivas").textContent = act.length;
    $("#mPendientes").textContent = allPendings().filter((x) => x.pend.estado === "Pendiente").length;
    $("#mSeguimiento").textContent = state.consultas.filter((c) => c.estado === "En seguimiento").length;
    const mes = todayISO().slice(0, 7);
    $("#mMes").textContent = state.consultas.filter((c) => (c.fechaSolicitud || "").startsWith(mes)).length;
  }

  function consultaListItem(c) {
    const p = patientOf(c);
    return `
      <div class="list-item">
        <div class="li-main">
          <p class="li-title">${esc(p ? p.nombre : "Paciente desconocido")} <span style="font-weight:400;color:var(--ink-faint)">· HC ${esc(p ? p.hc : "—")}</span></p>
          <p class="li-sub">${esc(c.servicio || "—")} · Cama ${esc(c.cama || "—")} · ${fmtDate(c.fechaSolicitud)} · ${esc(mainDx(c) || c.motivo || "Sin diagnóstico aún")}</p>
        </div>
        <div class="li-actions">
          ${prioridadBadge(c.prioridad)} ${estadoBadge(c.estado)}
          <button class="small-btn" data-action="ver" data-id="${c.id}">Abrir</button>
        </div>
      </div>`;
  }

  function renderDashboardLists() {
    const act = activeConsultas()
      .sort((a, b) => (b.fechaSolicitud || "").localeCompare(a.fechaSolicitud || ""))
      .slice(0, 6);
    $("#dashboardActiveList").innerHTML = act.length
      ? act.map(consultaListItem).join("")
      : `<p class="empty-msg">No hay interconsultas activas. Registre una nueva o cargue la demo ficticia.</p>`;

    const criticos = allPendings()
      .filter((x) => x.pend.estado === "Pendiente" &&
        (pendVencido(x.pend) || x.consulta.prioridad === "Emergente" || x.consulta.prioridad === "Urgente"))
      .sort((a, b) => (a.pend.fechaSolicitada || "").localeCompare(b.pend.fechaSolicitada || ""))
      .slice(0, 6);
    $("#dashboardPendingList").innerHTML = criticos.length
      ? criticos.map(({ pend, consulta }) => {
          const p = patientOf(consulta);
          return `
            <div class="list-item">
              <div class="li-main">
                <p class="li-title">${esc(pend.tipo)}: ${esc(pend.descripcion || "—")}</p>
                <p class="li-sub">${esc(p ? p.nombre : "—")} · ${esc(consulta.servicio || "")} · Solicitado ${fmtDate(pend.fechaSolicitada)}</p>
              </div>
              <div class="li-actions">
                ${prioridadBadge(consulta.prioridad)} ${pendBadge(pend.estado, pendVencido(pend))}
                <button class="small-btn" data-action="ver" data-id="${consulta.id}">Abrir</button>
              </div>
            </div>`;
        }).join("")
      : `<p class="empty-msg">Sin pendientes críticos ni vencidos. 🎉</p>`;
  }

  /* ---------------- Lista de interconsultas ---------------- */

  function consultaMatchesText(c, q) {
    if (!q) return true;
    const p = patientOf(c) || {};
    const blob = norm([
      p.nombre, p.hc, p.dni, c.id, c.servicio, c.cama, c.medicoSolicitante, c.motivo,
      c.resumen, c.examen, c.diagnosticoSindromico, c.diagnosticoEtiologico, c.dxPrincipal,
      c.cie10, c.dxInicial, c.dxActualizado, c.dxFinal, c.planDiagnostico, c.planTerapeutico,
      c.recomendaciones, c.asistente, c.residente1, c.residente2, c.estado, c.prioridad,
    ].join(" | "));
    return norm(q).split(/\s+/).every((t) => blob.includes(t));
  }

  function renderConsultaList() {
    const q = $("#consultaSearch").value.trim();
    const fe = $("#filterEstado").value;
    const fp = $("#filterPrioridad").value;
    const fs = norm($("#filterServicio").value.trim());
    const fd = $("#filterDesde").value;
    const fh = $("#filterHasta").value;

    let list = state.consultas.filter((c) => {
      if (fe && c.estado !== fe) return false;
      if (!fe && c.estado === "Archivo pasivo") return false;
      if (fp && c.prioridad !== fp) return false;
      if (fs && !norm(c.servicio).includes(fs)) return false;
      if (fd && (c.fechaSolicitud || "") < fd) return false;
      if (fh && (c.fechaSolicitud || "") > fh) return false;
      return consultaMatchesText(c, q);
    }).sort((a, b) => (b.fechaSolicitud || "").localeCompare(a.fechaSolicitud || ""));

    if (!list.length) {
      $("#consultaList").innerHTML = `<p class="empty-msg">No se encontraron interconsultas con esos filtros. (El archivo pasivo solo se muestra al filtrar por ese estado.)</p>`;
      return;
    }

    $("#consultaList").innerHTML = `
      <table class="data-table">
        <thead><tr>
          <th>Fecha</th><th>Paciente</th><th>Servicio / cama</th><th>Diagnóstico</th>
          <th>Prioridad</th><th>Estado</th><th>Validación</th><th>Acciones</th>
        </tr></thead>
        <tbody>
          ${list.map((c) => {
            const p = patientOf(c) || {};
            return `<tr>
              <td>${fmtDate(c.fechaSolicitud)}<br><small>${esc(c.horaSolicitud || "")}</small></td>
              <td><strong>${esc(p.nombre || "—")}</strong><br><small>HC ${esc(p.hc || "—")} · DNI ${esc(p.dni || "—")}</small></td>
              <td>${esc(c.servicio || "—")}<br><small>Cama ${esc(c.cama || "—")}</small></td>
              <td>${esc(mainDx(c) || "—")}</td>
              <td>${prioridadBadge(c.prioridad)}</td>
              <td>${estadoBadge(c.estado)}</td>
              <td><span class="badge val-${slug(c.validacion || "Borrador")}">${esc(c.validacion || "Borrador")}</span></td>
              <td><div class="row-actions">
                <button data-action="ver" data-id="${c.id}">Ver</button>
                <button data-action="validar" data-id="${c.id}">Validar</button>
                <button data-action="seguimiento" data-id="${c.id}">Seguimiento</button>
                <button data-action="timeline" data-id="${c.id}">Línea tiempo</button>
                <button data-action="imprimir" data-id="${c.id}">Imprimir</button>
                <button data-action="archivar" data-id="${c.id}">Archivar</button>
              </div></td>
            </tr>`;
          }).join("")}
        </tbody>
      </table>`;
  }

  ["consultaSearch", "filterServicio"].forEach((id) =>
    document.getElementById(id).addEventListener("input", renderConsultaList));
  ["filterEstado", "filterPrioridad", "filterDesde", "filterHasta"].forEach((id) =>
    document.getElementById(id).addEventListener("change", renderConsultaList));

  /* ---------------- Pacientes ---------------- */

  function renderPatientList() {
    const q = norm($("#patientSearch").value.trim());
    let list = state.pacientes.filter((p) => {
      if (!q) return true;
      return norm(`${p.nombre} ${p.hc} ${p.dni}`).includes(q);
    });

    if (!list.length) {
      $("#patientList").innerHTML = `<p class="empty-msg">No hay pacientes registrados aún.</p>`;
      return;
    }

    $("#patientList").innerHTML = list.map((p) => {
      const cs = consultasDe(p.id);
      const ultima = cs[0];
      const pendAct = cs.reduce((n, c) => n + (c.pendientes || []).filter((x) => x.estado === "Pendiente").length, 0);
      return `
        <div class="list-item">
          <div class="li-main">
            <p class="li-title">${esc(p.nombre)} <span style="font-weight:400;color:var(--ink-faint)">· ${esc(p.edad ? p.edad + " años" : "")} ${esc(p.sexo || "")}</span></p>
            <p class="li-sub">HC ${esc(p.hc || "—")} · DNI ${esc(p.dni || "—")} · ${cs.length} evaluación(es) · ${pendAct} pendiente(s) activo(s)
            ${ultima ? `· Última: ${fmtDate(ultima.fechaSolicitud)} (${esc(mainDx(ultima) || ultima.motivo || "")})` : ""}</p>
          </div>
          <div class="li-actions">
            <button class="small-btn" data-action="timeline-pac" data-id="${p.id}">Línea de tiempo</button>
            <button class="small-btn" data-action="nueva-vinculada" data-id="${p.id}">Nueva evaluación</button>
          </div>
        </div>`;
    }).join("");
  }

  $("#patientSearch").addEventListener("input", renderPatientList);

  /* ---------------- Pendientes ---------------- */

  function renderPendingList() {
    const q = norm($("#pendingSearch").value.trim());
    const fe = $("#pendingFilterEstado").value;

    let list = allPendings().filter(({ pend, consulta }) => {
      if (fe && pend.estado !== fe) return false;
      if (!q) return true;
      const p = patientOf(consulta) || {};
      return norm(`${pend.tipo} ${pend.descripcion} ${pend.responsable} ${p.nombre} ${p.hc} ${p.dni} ${consulta.servicio}`).includes(q);
    }).sort((a, b) => {
      const rank = (x) => (x.pend.estado === "Pendiente" ? 0 : 1);
      return rank(a) - rank(b) || (a.pend.fechaSolicitada || "").localeCompare(b.pend.fechaSolicitada || "");
    });

    if (!list.length) {
      $("#pendingList").innerHTML = `<p class="empty-msg">No hay pendientes registrados con esos filtros.</p>`;
      return;
    }

    $("#pendingList").innerHTML = `
      <table class="data-table">
        <thead><tr>
          <th>Tipo</th><th>Descripción</th><th>Paciente</th><th>Solicitado</th>
          <th>Responsable</th><th>Estado</th><th>Resultado</th><th>Acciones</th>
        </tr></thead>
        <tbody>
          ${list.map(({ pend, consulta }) => {
            const p = patientOf(consulta) || {};
            return `<tr>
              <td><strong>${esc(pend.tipo)}</strong></td>
              <td>${esc(pend.descripcion || "—")}</td>
              <td>${esc(p.nombre || "—")}<br><small>HC ${esc(p.hc || "—")} · ${esc(consulta.servicio || "")}</small></td>
              <td>${fmtDate(pend.fechaSolicitada)}</td>
              <td>${esc(pend.responsable || "—")}</td>
              <td>${pendBadge(pend.estado, pendVencido(pend))}</td>
              <td>${esc(pend.resultado || "—")}</td>
              <td><div class="row-actions">
                ${pend.estado === "Pendiente" ? `<button data-paction="Realizado" data-cid="${consulta.id}" data-pid="${pend.id}">Marcar realizado</button>` : ""}
                ${pend.estado !== "Revisado" && pend.estado !== "Cancelado" ? `<button data-paction="Revisado" data-cid="${consulta.id}" data-pid="${pend.id}">Marcar revisado</button>` : ""}
                ${pend.estado === "Pendiente" ? `<button data-paction="Cancelado" data-cid="${consulta.id}" data-pid="${pend.id}">Cancelar</button>` : ""}
                <button data-action="ver" data-id="${consulta.id}">Ver IC</button>
              </div></td>
            </tr>`;
          }).join("")}
        </tbody>
      </table>`;
  }

  $("#pendingSearch").addEventListener("input", renderPendingList);
  $("#pendingFilterEstado").addEventListener("change", renderPendingList);

  function updatePendingEstado(cid, pid, estado) {
    const c = consultaById(cid);
    if (!c) return;
    const pend = (c.pendientes || []).find((x) => x.id === pid);
    if (!pend) return;
    if (estado === "Realizado" || estado === "Revisado") {
      const res = prompt(`Resultado resumido de "${pend.tipo}" (opcional):`, pend.resultado || "");
      if (res !== null && res.trim()) pend.resultado = res.trim();
    }
    pend.estado = estado;
    pend.fechaCierre = (estado === "Revisado" || estado === "Cancelado") ? todayISO() : pend.fechaCierre || "";
    saveState();
    renderAll();
  }

  /* ---------------- Reportes ---------------- */

  function countBy(list, keyFn) {
    const map = new Map();
    list.forEach((x) => {
      const k = (keyFn(x) || "").trim();
      if (!k) return;
      map.set(k, (map.get(k) || 0) + 1);
    });
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }

  function renderBars(el, entries) {
    if (!entries.length) {
      el.innerHTML = `<p class="empty-msg">Sin datos todavía.</p>`;
      return;
    }
    const max = entries[0][1];
    el.innerHTML = entries.slice(0, 10).map(([label, n]) => `
      <div class="report-bar-row">
        <span class="bar-label" title="${esc(label)}">${esc(label)}</span>
        <div class="report-bar-track"><div class="report-bar-fill" style="width:${Math.max(6, (n / max) * 100)}%"></div></div>
        <span class="bar-count">${n}</span>
      </div>`).join("");
  }

  function renderReports() {
    $("#rTotal").textContent = state.consultas.length;
    const servicios = countBy(state.consultas, (c) => c.servicio);
    const dx = countBy(state.consultas, (c) => mainDx(c));
    $("#rServicios").textContent = servicios.length;
    $("#rDx").textContent = dx.length;
    $("#rArchivadas").textContent = state.consultas.filter((c) => c.estado === "Archivo pasivo").length;
    renderBars($("#reportServicios"), servicios);
    renderBars($("#reportDx"), dx);
  }

  /* ---------------- Formulario: pendientes iniciales ---------------- */

  function addPendingRow(data) {
    data = data || {};
    const row = document.createElement("div");
    row.className = "pending-row";
    row.innerHTML = `
      <label>Tipo
        <select data-pf="tipo">${PENDING_TYPES.map((t) => `<option ${t === data.tipo ? "selected" : ""}>${t}</option>`).join("")}</select>
      </label>
      <label>Descripción
        <input data-pf="descripcion" value="${esc(data.descripcion || "")}" placeholder="Ej.: RM cerebral con difusión" />
      </label>
      <label>Responsable
        <input data-pf="responsable" value="${esc(data.responsable || "")}" />
      </label>
      <label>Fecha solicitada
        <input data-pf="fechaSolicitada" type="date" value="${esc(data.fechaSolicitada || todayISO())}" />
      </label>
      <button type="button" class="icon-btn" data-remove-row title="Quitar">×</button>`;
    row.querySelector("[data-remove-row]").addEventListener("click", () => {
      row.remove();
      refreshPendingEmptyMsg();
    });
    $("#pendingRows").appendChild(row);
    refreshPendingEmptyMsg();
  }

  function refreshPendingEmptyMsg() {
    const wrap = $("#pendingRows");
    let msg = wrap.querySelector(".pending-empty");
    const hasRows = wrap.querySelector(".pending-row");
    if (!hasRows && !msg) {
      msg = document.createElement("p");
      msg.className = "pending-empty";
      msg.textContent = "Sin pendientes agregados. Use “Agregar pendiente” si corresponde.";
      wrap.appendChild(msg);
    } else if (hasRows && msg) {
      msg.remove();
    }
  }

  $("#btnAddPendingRow").addEventListener("click", () => addPendingRow());
  refreshPendingEmptyMsg();

  function collectPendingRows() {
    return $$("#pendingRows .pending-row").map((row) => {
      const get = (k) => row.querySelector(`[data-pf="${k}"]`).value.trim();
      return {
        id: nextId("PEND", "pend"),
        tipo: get("tipo"),
        descripcion: get("descripcion"),
        responsable: get("responsable"),
        fechaSolicitada: get("fechaSolicitada"),
        estado: "Pendiente",
        resultado: "",
        fechaCierre: "",
      };
    }).filter((p) => p.tipo || p.descripcion);
  }

  /* ---------------- Alerta de paciente conocido ---------------- */

  function checkKnownPatient() {
    const hc = $("#hcInput").value.trim();
    const dni = $("#dniInput").value.trim();
    const box = $("#knownPatientAlert");
    if (!hc && !dni) { box.classList.add("hidden"); return; }

    const p = findPatientBy(hc, dni);
    if (!p) { box.classList.add("hidden"); return; }

    const cs = consultasDe(p.id);
    const ultima = cs[0];
    const pendPrev = cs.flatMap((c) => (c.pendientes || [])
      .filter((x) => x.estado === "Pendiente")
      .map((x) => `${x.tipo}: ${x.descripcion || "—"} (${fmtDate(x.fechaSolicitada)})`));

    box.innerHTML = `
      <h4>⚠ Paciente ya evaluado por Neurología</h4>
      <ul>
        <li><strong>${esc(p.nombre)}</strong> · HC ${esc(p.hc || "—")} · DNI ${esc(p.dni || "—")}</li>
        <li>Evaluaciones previas: <strong>${cs.length}</strong></li>
        ${ultima ? `<li>Última evaluación: ${fmtDate(ultima.fechaSolicitud)} (${esc(ultima.servicio || "—")}) — ${esc(mainDx(ultima) || ultima.motivo || "sin diagnóstico consignado")} · ${esc(ultima.estado)}</li>` : ""}
        ${pendPrev.length
          ? `<li>Pendientes activos previos: ${pendPrev.map(esc).join("; ")}</li>`
          : `<li>Sin pendientes activos previos.</li>`}
      </ul>
      <div class="alert-actions">
        <button type="button" class="small-btn" data-action="timeline-pac" data-id="${p.id}">Ver línea de tiempo</button>
        <button type="button" class="small-btn" data-fill-patient="${p.id}">Usar datos del paciente</button>
      </div>`;
    box.classList.remove("hidden");
  }

  $("#hcInput").addEventListener("input", checkKnownPatient);
  $("#dniInput").addEventListener("input", checkKnownPatient);

  document.addEventListener("click", (e) => {
    const fill = e.target.closest("[data-fill-patient]");
    if (!fill) return;
    const p = state.pacientes.find((x) => x.id === fill.dataset.fillPatient);
    if (!p) return;
    const f = $("#consultaForm");
    f.hc.value = p.hc || f.hc.value;
    f.dni.value = p.dni || f.dni.value;
    f.nombre.value = p.nombre || "";
    f.edad.value = p.edad || "";
    f.sexo.value = p.sexo || "";
    f.telefono.value = p.telefono || "";
    f.tipoEvento.value = "Nueva interconsulta vinculada";
  });

  /* ---------------- Guardar interconsulta ---------------- */

  $("#consultaForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const f = e.target;
    const fd = new FormData(f);
    const val = (k) => String(fd.get(k) || "").trim();

    const paciente = upsertPatient({
      hc: val("hc"), dni: val("dni"), nombre: val("nombre"), edad: val("edad"),
      sexo: val("sexo"), telefono: val("telefono"), notas: val("notasPaciente"),
    });

    const consulta = {
      id: nextId("IC", "ic"),
      pacienteId: paciente.id,
      fechaSolicitud: val("fechaSolicitud") || todayISO(),
      horaSolicitud: val("horaSolicitud"),
      servicio: val("servicio"),
      cama: val("cama"),
      medicoSolicitante: val("medicoSolicitante"),
      prioridad: val("prioridad") || "Ordinaria",
      tipoEvento: val("tipoEvento"),
      estado: val("estado") || "Nueva",
      motivo: val("motivo"),
      fechaEvaluacion: val("fechaEvaluacion"),
      horaEvaluacion: val("horaEvaluacion"),
      asistente: val("asistente"),
      residente1: val("residente1"),
      residente2: val("residente2"),
      validacion: val("validacion") || "Borrador",
      resumen: val("resumen"),
      examen: val("examen"),
      diagnosticoSindromico: val("diagnosticoSindromico"),
      diagnosticoEtiologico: val("diagnosticoEtiologico"),
      dxPrincipal: val("dxPrincipal"),
      cie10: val("cie10"),
      dxInicial: val("dxInicial"),
      dxActualizado: val("dxActualizado"),
      dxFinal: val("dxFinal"),
      comparacionPrevia: val("comparacionPrevia"),
      planDiagnostico: val("planDiagnostico"),
      planTerapeutico: val("planTerapeutico"),
      recomendaciones: val("recomendaciones"),
      requiereSeguimiento: val("requiereSeguimiento"),
      fechaReevaluacion: val("fechaReevaluacion"),
      firmaAsistente: val("firmaAsistente"),
      fechaValidacion: val("fechaValidacion"),
      pendientes: collectPendingRows(),
      seguimientos: [],
      creadoEn: new Date().toISOString(),
    };

    if (consulta.requiereSeguimiento === "Sí" &&
        !["Cerrada", "Archivo pasivo"].includes(consulta.estado)) {
      consulta.estado = "En seguimiento";
    }

    state.consultas.push(consulta);
    saveState();

    f.reset();
    $("#pendingRows").innerHTML = "";
    refreshPendingEmptyMsg();
    $("#knownPatientAlert").classList.add("hidden");
    setFormDefaults();

    alert(`Interconsulta ${consulta.id} guardada para ${paciente.nombre}.`);
    showView("activas");
  });

  function setFormDefaults() {
    const f = $("#consultaForm");
    if (!f.fechaSolicitud.value) f.fechaSolicitud.value = todayISO();
    if (!f.horaSolicitud.value) f.horaSolicitud.value = nowTime();
  }

  $("#consultaForm").addEventListener("reset", () => {
    setTimeout(() => {
      $("#pendingRows").innerHTML = "";
      refreshPendingEmptyMsg();
      $("#knownPatientAlert").classList.add("hidden");
      setFormDefaults();
    }, 0);
  });

  setFormDefaults();

  /* ---------------- Dictado ---------------- */

  (function setupDictation() {
    const btn = $("#btnDictate");
    const status = $("#dictationStatus");
    const target = $("#dictationTarget");
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SR) {
      btn.disabled = true;
      status.textContent = "Dictado no disponible en este navegador (use Chrome o Edge).";
      return;
    }

    let rec = null;
    let listening = false;

    function stop() {
      listening = false;
      if (rec) { try { rec.stop(); } catch (_) {} }
      btn.textContent = "Iniciar dictado";
      status.textContent = "Dictado inactivo";
      status.classList.remove("recording");
    }

    btn.addEventListener("click", () => {
      if (listening) { stop(); return; }
      rec = new SR();
      rec.lang = "es-PE";
      rec.continuous = true;
      rec.interimResults = false;
      rec.onresult = (ev) => {
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          if (ev.results[i].isFinal) {
            const txt = ev.results[i][0].transcript.trim();
            if (txt) target.value = (target.value ? target.value.trimEnd() + " " : "") + txt;
          }
        }
      };
      rec.onerror = (ev) => {
        status.textContent = `Error de dictado: ${ev.error}`;
        listening = false;
        btn.textContent = "Iniciar dictado";
        status.classList.remove("recording");
      };
      rec.onend = () => { if (listening) { try { rec.start(); } catch (_) { stop(); } } };
      try {
        rec.start();
        listening = true;
        btn.textContent = "Detener dictado";
        status.textContent = "● Grabando... hable con claridad";
        status.classList.add("recording");
      } catch (_) {
        status.textContent = "No se pudo iniciar el dictado.";
      }
    });
  })();

  /* ---------------- Acciones sobre interconsultas ---------------- */

  document.addEventListener("click", (e) => {
    const pbtn = e.target.closest("[data-paction]");
    if (pbtn) {
      updatePendingEstado(pbtn.dataset.cid, pbtn.dataset.pid, pbtn.dataset.paction);
      return;
    }

    const btn = e.target.closest("[data-action]");
    if (!btn) return;
    const action = btn.dataset.action;
    const id = btn.dataset.id;

    if (action === "ver") openConsultaDetail(id);
    else if (action === "validar") validarConsulta(id);
    else if (action === "seguimiento") openFollowDialog(id);
    else if (action === "timeline") { const c = consultaById(id); if (c) openTimeline(c.pacienteId); }
    else if (action === "timeline-pac") openTimeline(id);
    else if (action === "imprimir") printConsulta(id);
    else if (action === "archivar") archivarConsulta(id);
    else if (action === "cerrar") cerrarConsulta(id);
    else if (action === "nueva-vinculada") nuevaVinculada(id);
  });

  function validarConsulta(id) {
    const c = consultaById(id);
    if (!c) return;
    if (c.validacion === "Validado") { alert("Esta interconsulta ya está validada."); return; }
    const firma = prompt("Nombre completo del médico asistente que valida:", c.asistente || c.firmaAsistente || "");
    if (firma === null || !firma.trim()) return;
    c.validacion = "Validado";
    c.firmaAsistente = firma.trim();
    c.fechaValidacion = `${todayISO()}T${nowTime()}`;
    if (["Nueva", "En evaluación", "Borrador"].includes(c.estado)) {
      c.estado = c.requiereSeguimiento === "Sí" ? "En seguimiento" : "Contestada";
    }
    saveState();
    renderAll();
    alert(`Interconsulta ${c.id} validada y firmada por ${c.firmaAsistente}.`);
  }

  function archivarConsulta(id) {
    const c = consultaById(id);
    if (!c) return;
    if (!confirm(`¿Enviar la interconsulta ${c.id} al archivo pasivo? No se borra: podrá seguir buscándose.`)) return;
    c.estado = "Archivo pasivo";
    saveState();
    renderAll();
  }

  function cerrarConsulta(id) {
    const c = consultaById(id);
    if (!c) return;
    if (!confirm(`¿Cerrar el seguimiento neurológico de ${c.id}?`)) return;
    c.estado = "Cerrada";
    saveState();
    renderAll();
    $("#consultaDialog").close();
  }

  function nuevaVinculada(pacienteId) {
    const p = state.pacientes.find((x) => x.id === pacienteId);
    if (!p) return;
    showView("nueva");
    const f = $("#consultaForm");
    f.hc.value = p.hc || "";
    f.dni.value = p.dni || "";
    f.nombre.value = p.nombre || "";
    f.edad.value = p.edad || "";
    f.sexo.value = p.sexo || "";
    f.telefono.value = p.telefono || "";
    f.tipoEvento.value = "Nueva interconsulta vinculada";
    checkKnownPatient();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  /* ---------------- Detalle de interconsulta ---------------- */

  function dtRow(label, value) {
    if (!value) return "";
    return `<div><p class="dt">${esc(label)}</p><p class="dd">${esc(value)}</p></div>`;
  }

  function textBlock(title, value) {
    if (!value) return "";
    return `<div class="detail-block"><h4>${esc(title)}</h4><p class="detail-text">${esc(value)}</p></div>`;
  }

  function openConsultaDetail(id) {
    const c = consultaById(id);
    if (!c) return;
    const p = patientOf(c) || {};

    $("#consultaDialogTitle").textContent = `${c.id} — ${p.nombre || "Paciente"}`;

    const pendHtml = (c.pendientes || []).length
      ? `<div class="detail-block"><h4>Pendientes</h4>${c.pendientes.map((x) => `
          <p class="detail-text">• <strong>${esc(x.tipo)}</strong>: ${esc(x.descripcion || "—")} — ${pendBadge(x.estado, pendVencido(x))}
          ${x.resultado ? `<br>&nbsp;&nbsp;Resultado: ${esc(x.resultado)}` : ""}</p>`).join("")}</div>`
      : "";

    const segHtml = (c.seguimientos || []).length
      ? `<div class="detail-block"><h4>Seguimientos (${c.seguimientos.length})</h4>${c.seguimientos.map((s) => `
          <p class="detail-text"><strong>${fmtDate(s.fecha)} ${esc(s.hora || "")}</strong> — ${esc(s.responsable || "")}<br>
          ${esc(s.evolucion)}${s.nuevosHallazgos ? `<br>Hallazgos: ${esc(s.nuevosHallazgos)}` : ""}
          ${s.cambiosDx ? `<br>Cambio Dx: ${esc(s.cambiosDx)}` : ""}${s.cambiosPlan ? `<br>Cambio plan: ${esc(s.cambiosPlan)}` : ""}
          ${s.proximaFecha ? `<br>Próximo control sugerido: ${fmtDate(s.proximaFecha)}` : ""}</p>`).join("")}</div>`
      : "";

    $("#consultaDetail").innerHTML = `
      <div class="detail-block">
        <h4>Paciente</h4>
        <div class="detail-grid">
          ${dtRow("Nombre", p.nombre)}${dtRow("HC", p.hc)}${dtRow("DNI", p.dni)}
          ${dtRow("Edad", p.edad ? p.edad + " años" : "")}${dtRow("Sexo", p.sexo)}${dtRow("Teléfono", p.telefono)}
        </div>
      </div>
      <div class="detail-block">
        <h4>Solicitud</h4>
        <div class="detail-grid">
          ${dtRow("Fecha", fmtDate(c.fechaSolicitud) + (c.horaSolicitud ? " " + c.horaSolicitud : ""))}
          ${dtRow("Servicio", c.servicio)}${dtRow("Cama", c.cama)}
          ${dtRow("Médico solicitante", c.medicoSolicitante)}${dtRow("Tipo de evento", c.tipoEvento)}
        </div>
        <p style="margin:8px 0 0">${prioridadBadge(c.prioridad)} ${estadoBadge(c.estado)}
        <span class="badge val-${slug(c.validacion || "Borrador")}">${esc(c.validacion || "Borrador")}</span></p>
      </div>
      ${textBlock("Motivo de interconsulta", c.motivo)}
      <div class="detail-block">
        <h4>Equipo evaluador</h4>
        <div class="detail-grid">
          ${dtRow("Evaluación", c.fechaEvaluacion ? fmtDate(c.fechaEvaluacion) + " " + (c.horaEvaluacion || "") : "")}
          ${dtRow("Médico asistente", c.asistente)}${dtRow("Residente evaluador", c.residente1)}
          ${dtRow("Residente acompañante", c.residente2)}
          ${dtRow("Firma", c.firmaAsistente)}${dtRow("Validado el", fmtDateTime(c.fechaValidacion))}
        </div>
      </div>
      ${textBlock("Resumen clínico", c.resumen)}
      ${textBlock("Examen neurológico", c.examen)}
      <div class="detail-block">
        <h4>Diagnósticos</h4>
        <div class="detail-grid">
          ${dtRow("Sindrómico", c.diagnosticoSindromico)}${dtRow("Etiología", c.diagnosticoEtiologico)}
          ${dtRow("Principal", c.dxPrincipal)}${dtRow("CIE-10", c.cie10)}
          ${dtRow("Inicial", c.dxInicial)}${dtRow("Actualizado", c.dxActualizado)}
        </div>
        ${c.dxFinal ? `<p class="detail-text" style="margin-top:8px"><strong>Final / al cierre:</strong> ${esc(c.dxFinal)}</p>` : ""}
      </div>
      ${textBlock("Cambios respecto a evaluación previa", c.comparacionPrevia)}
      ${textBlock("Plan diagnóstico", c.planDiagnostico)}
      ${textBlock("Plan terapéutico", c.planTerapeutico)}
      ${textBlock("Recomendaciones / respuesta oficial", c.recomendaciones)}
      ${pendHtml}
      ${segHtml}
      <div class="detail-actions">
        <button class="primary-light" data-action="validar" data-id="${c.id}">Validar / firmar</button>
        <button class="primary-light" data-action="seguimiento" data-id="${c.id}">Registrar seguimiento</button>
        <button class="primary-light" data-action="timeline" data-id="${c.id}">Línea de tiempo</button>
        <button class="primary-light" data-action="imprimir" data-id="${c.id}">Imprimir / PDF</button>
        <button class="ghost-btn" data-action="cerrar" data-id="${c.id}">Cerrar interconsulta</button>
        <button class="ghost-btn" data-action="archivar" data-id="${c.id}">Archivo pasivo</button>
      </div>`;

    $("#consultaDialog").showModal();
  }

  /* ---------------- Seguimientos ---------------- */

  function openFollowDialog(consultaId) {
    const f = $("#followForm");
    f.reset();
    f.consultaId.value = consultaId;
    f.fecha.value = todayISO();
    f.hora.value = nowTime();
    $("#followDialog").showModal();
  }

  $("#followForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const f = e.target;
    const fd = new FormData(f);
    const val = (k) => String(fd.get(k) || "").trim();
    const c = consultaById(val("consultaId"));
    if (!c) { $("#followDialog").close(); return; }

    c.seguimientos = c.seguimientos || [];
    c.seguimientos.push({
      id: nextId("SEG", "seg"),
      fecha: val("fecha"),
      hora: val("hora"),
      responsable: val("responsable"),
      evolucion: val("evolucion"),
      nuevosHallazgos: val("nuevosHallazgos"),
      cambiosDx: val("cambiosDx"),
      cambiosPlan: val("cambiosPlan"),
      requiereControl: val("requiereControl"),
      proximaFecha: val("proximaFecha"),
    });

    if (val("requiereControl") === "Sí") {
      c.estado = "En seguimiento";
      if (val("proximaFecha")) c.fechaReevaluacion = val("proximaFecha");
    }

    saveState();
    $("#followDialog").close();
    renderAll();
    alert(`Seguimiento registrado en ${c.id}.`);
  });

  /* ---------------- Línea de tiempo ---------------- */

  function openTimeline(pacienteId) {
    const p = state.pacientes.find((x) => x.id === pacienteId);
    if (!p) return;
    const cs = consultasDe(p.id).slice().reverse(); // cronológico ascendente

    $("#timelineTitle").textContent = `Línea de tiempo — ${p.nombre} (HC ${p.hc || "—"} · DNI ${p.dni || "—"})`;

    if (!cs.length) {
      $("#timelineContent").innerHTML = `<p class="empty-msg">Este paciente no tiene evaluaciones registradas.</p>`;
    } else {
      $("#timelineContent").innerHTML = cs.map((c) => {
        const segs = (c.seguimientos || []).map((s) => `
          <div class="tl-sub tl-seg"><strong>Seguimiento ${fmtDate(s.fecha)}:</strong> ${esc(s.evolucion)}
          ${s.cambiosDx ? ` · Dx: ${esc(s.cambiosDx)}` : ""}${s.cambiosPlan ? ` · Plan: ${esc(s.cambiosPlan)}` : ""}</div>`).join("");
        const pends = (c.pendientes || []).map((x) => `
          <div class="tl-sub tl-pend"><strong>${esc(x.tipo)}</strong> (${esc(x.estado)}${pendVencido(x) ? " · VENCIDO" : ""}): ${esc(x.descripcion || "—")}
          ${x.resultado ? ` → ${esc(x.resultado)}` : ""}</div>`).join("");
        return `
          <div class="timeline-item">
            <p class="tl-date">${fmtDate(c.fechaSolicitud)} — ${esc(c.servicio || "—")} ${prioridadBadge(c.prioridad)} ${estadoBadge(c.estado)}</p>
            <div class="tl-body">
              <p><strong>${esc(c.tipoEvento || "Interconsulta")}</strong> · ${esc(c.id)}</p>
              ${c.motivo ? `<p><strong>Motivo:</strong> ${esc(c.motivo)}</p>` : ""}
              ${mainDx(c) ? `<p><strong>Impresión Dx:</strong> ${esc(mainDx(c))}${c.diagnosticoEtiologico ? ` (${esc(c.diagnosticoEtiologico)})` : ""}</p>` : ""}
              ${c.dxFinal ? `<p><strong>Dx final:</strong> ${esc(c.dxFinal)}</p>` : ""}
              ${c.planDiagnostico ? `<p><strong>Plan Dx:</strong> ${esc(c.planDiagnostico)}</p>` : ""}
              ${c.planTerapeutico ? `<p><strong>Plan Tx:</strong> ${esc(c.planTerapeutico)}</p>` : ""}
              ${c.comparacionPrevia ? `<p><strong>Cambios vs. previa:</strong> ${esc(c.comparacionPrevia)}</p>` : ""}
              ${c.asistente || c.residente1 ? `<p><strong>Equipo:</strong> ${esc([c.asistente, c.residente1, c.residente2].filter(Boolean).join(" / "))}</p>` : ""}
              ${pends}${segs}
              <p style="margin-top:8px"><button class="small-btn" data-action="ver" data-id="${c.id}">Abrir interconsulta</button></p>
            </div>
          </div>`;
      }).join("");
    }

    $("#timelineDialog").showModal();
  }

  /* ---------------- Impresión / PDF ---------------- */

  function printConsulta(id) {
    const c = consultaById(id);
    if (!c) return;
    const p = patientOf(c) || {};
    const sec = (t, v) => (v ? `<h3>${esc(t)}</h3><p>${esc(v).replace(/\n/g, "<br>")}</p>` : "");

    const html = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8">
      <title>${esc(c.id)} — ${esc(p.nombre || "")}</title>
      <style>
        body{font-family:Georgia,'Times New Roman',serif;color:#222;max-width:820px;margin:24px auto;padding:0 20px;font-size:14px;line-height:1.55}
        header{text-align:center;border-bottom:2px solid #444;padding-bottom:10px;margin-bottom:18px}
        header h1{margin:0;font-size:19px}header p{margin:2px 0;font-size:13px;color:#555}
        h2{font-size:15px;border-bottom:1px solid #bbb;padding-bottom:3px;margin:20px 0 8px}
        h3{font-size:13.5px;margin:14px 0 4px;color:#333}
        table{width:100%;border-collapse:collapse;font-size:13px}
        td{padding:4px 8px;border:1px solid #ccc}td.k{background:#f2f2f2;font-weight:bold;width:24%}
        .firma{margin-top:50px;display:flex;justify-content:space-between;gap:30px}
        .firma div{flex:1;text-align:center;border-top:1px solid #444;padding-top:6px;font-size:12.5px}
        @media print{body{margin:8mm auto}}
      </style></head><body>
      <header>
        <h1>Servicio de Neurología — Respuesta de Interconsulta</h1>
        <p>${esc(c.id)} · Emitido: ${fmtDate(todayISO())} · Estado: ${esc(c.estado)} · Validación: ${esc(c.validacion || "Borrador")}</p>
      </header>
      <h2>Datos del paciente</h2>
      <table>
        <tr><td class="k">Paciente</td><td>${esc(p.nombre || "—")}</td><td class="k">HC</td><td>${esc(p.hc || "—")}</td></tr>
        <tr><td class="k">DNI</td><td>${esc(p.dni || "—")}</td><td class="k">Edad / sexo</td><td>${esc(p.edad || "—")} / ${esc(p.sexo || "—")}</td></tr>
        <tr><td class="k">Servicio solicitante</td><td>${esc(c.servicio || "—")}</td><td class="k">Cama</td><td>${esc(c.cama || "—")}</td></tr>
        <tr><td class="k">Fecha de solicitud</td><td>${fmtDate(c.fechaSolicitud)} ${esc(c.horaSolicitud || "")}</td>
            <td class="k">Médico solicitante</td><td>${esc(c.medicoSolicitante || "—")}</td></tr>
        <tr><td class="k">Prioridad</td><td>${esc(c.prioridad || "—")}</td><td class="k">Tipo de evento</td><td>${esc(c.tipoEvento || "—")}</td></tr>
      </table>
      <h2>Evaluación neurológica</h2>
      ${sec("Motivo de interconsulta", c.motivo)}
      ${sec("Resumen clínico", c.resumen)}
      ${sec("Examen neurológico relevante", c.examen)}
      ${sec("Diagnóstico sindrómico", c.diagnosticoSindromico)}
      ${sec("Etiología probable", c.diagnosticoEtiologico)}
      ${sec("Diagnóstico principal", [c.dxPrincipal, c.cie10 ? `(CIE-10: ${c.cie10})` : ""].filter(Boolean).join(" "))}
      ${sec("Diagnóstico final / al cierre", c.dxFinal)}
      ${sec("Cambios respecto a evaluación previa", c.comparacionPrevia)}
      ${sec("Plan diagnóstico", c.planDiagnostico)}
      ${sec("Plan terapéutico", c.planTerapeutico)}
      ${sec("Recomendaciones al servicio tratante", c.recomendaciones)}
      ${(c.pendientes || []).length ? `<h2>Pendientes</h2><ul>${c.pendientes.map((x) =>
        `<li><strong>${esc(x.tipo)}</strong>: ${esc(x.descripcion || "—")} — ${esc(x.estado)}${x.resultado ? ` · ${esc(x.resultado)}` : ""}</li>`).join("")}</ul>` : ""}
      ${(c.seguimientos || []).length ? `<h2>Seguimientos</h2>${c.seguimientos.map((s) =>
        `<p><strong>${fmtDate(s.fecha)}:</strong> ${esc(s.evolucion)}${s.cambiosPlan ? ` — Plan: ${esc(s.cambiosPlan)}` : ""}</p>`).join("")}` : ""}
      ${sec("Requiere seguimiento neurológico", c.requiereSeguimiento === "Sí"
        ? `Sí${c.fechaReevaluacion ? " — reevaluación sugerida: " + fmtDate(c.fechaReevaluacion) : ""}` : "")}
      <div class="firma">
        <div>${esc(c.residente1 || "Residente evaluador")}<br>Residente de Neurología</div>
        <div>${esc(c.firmaAsistente || c.asistente || "Médico asistente")}<br>Médico Asistente — Neurología<br>
        ${c.fechaValidacion ? "Validado: " + fmtDateTime(c.fechaValidacion) : "Pendiente de validación"}</div>
      </div>
      <script>window.addEventListener('load',()=>setTimeout(()=>window.print(),300));<\/script>
      </body></html>`;

    const w = window.open("", "_blank");
    if (!w) { alert("El navegador bloqueó la ventana de impresión. Permita ventanas emergentes."); return; }
    w.document.write(html);
    w.document.close();
  }

  /* ---------------- Búsqueda global ---------------- */

  $("#globalSearch").addEventListener("input", () => {
    const q = $("#globalSearch").value.trim();
    const box = $("#globalResults");
    if (q.length < 2) { box.classList.add("hidden"); return; }

    const matches = state.consultas
      .filter((c) => consultaMatchesText(c, q))
      .sort((a, b) => (b.fechaSolicitud || "").localeCompare(a.fechaSolicitud || ""))
      .slice(0, 12);

    box.innerHTML = `<h3>Resultados para “${esc(q)}” (${matches.length})</h3>` +
      (matches.length
        ? `<div class="list-stack">${matches.map(consultaListItem).join("")}</div>`
        : `<p class="empty-msg">Sin coincidencias en pacientes ni interconsultas (incluye archivo pasivo).</p>`);
    box.classList.remove("hidden");
  });

  /* ---------------- Archivo pasivo por rango ---------------- */

  $("#btnArchiveRange").addEventListener("click", () => {
    const desde = $("#archiveDesde").value;
    const hasta = $("#archiveHasta").value;
    const estado = $("#archiveEstado").value;
    if (!desde || !hasta) { alert("Indique el rango de fechas (desde / hasta)."); return; }

    const objetivo = state.consultas.filter((c) =>
      c.estado !== "Archivo pasivo" &&
      (c.fechaSolicitud || "") >= desde && (c.fechaSolicitud || "") <= hasta &&
      (estado === "all" || c.estado === estado));

    if (!objetivo.length) { alert("No hay interconsultas que cumplan ese criterio."); return; }
    if (!confirm(`Se enviarán ${objetivo.length} interconsulta(s) al archivo pasivo. ¿Continuar?`)) return;

    objetivo.forEach((c) => { c.estado = "Archivo pasivo"; });
    saveState();
    renderAll();
    alert(`${objetivo.length} interconsulta(s) archivadas. Siguen disponibles en búsquedas.`);
  });

  /* ---------------- Exportar / importar ---------------- */

  $("#btnExportJson").addEventListener("click", () => {
    download(`neuroic-respaldo-${todayISO()}.json`, JSON.stringify(state, null, 2), "application/json");
  });

  $("#btnExportCsv").addEventListener("click", () => {
    const cell = (v) => `"${String(v == null ? "" : v).replace(/"/g, '""').replace(/\r?\n/g, " ")}"`;
    const head = ["ID", "Fecha", "Hora", "Paciente", "HC", "DNI", "Servicio", "Cama", "Médico solicitante",
      "Prioridad", "Tipo evento", "Estado", "Motivo", "Dx sindrómico", "Etiología", "Dx principal", "CIE-10",
      "Dx final", "Plan diagnóstico", "Plan terapéutico", "Recomendaciones", "Asistente", "Residente 1",
      "Residente 2", "Validación", "Firma", "Fecha validación", "Requiere seguimiento", "Pendientes", "Seguimientos"];
    const rows = state.consultas.map((c) => {
      const p = patientOf(c) || {};
      return [
        c.id, c.fechaSolicitud, c.horaSolicitud, p.nombre, p.hc, p.dni, c.servicio, c.cama, c.medicoSolicitante,
        c.prioridad, c.tipoEvento, c.estado, c.motivo, c.diagnosticoSindromico, c.diagnosticoEtiologico,
        c.dxPrincipal, c.cie10, c.dxFinal, c.planDiagnostico, c.planTerapeutico, c.recomendaciones,
        c.asistente, c.residente1, c.residente2, c.validacion, c.firmaAsistente, c.fechaValidacion,
        c.requiereSeguimiento,
        (c.pendientes || []).map((x) => `${x.tipo}: ${x.descripcion} [${x.estado}]`).join(" | "),
        (c.seguimientos || []).map((s) => `${s.fecha}: ${s.evolucion}`).join(" | "),
      ].map(cell).join(",");
    });
    download(`neuroic-interconsultas-${todayISO()}.csv`,
      "﻿" + [head.map(cell).join(","), ...rows].join("\r\n"), "text/csv;charset=utf-8");
  });

  $("#importJson").addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        if (!data || !Array.isArray(data.pacientes) || !Array.isArray(data.consultas)) {
          throw new Error("Formato inválido");
        }
        if (!confirm(`El respaldo contiene ${data.pacientes.length} paciente(s) y ${data.consultas.length} interconsulta(s). ¿Reemplazar los datos actuales?`)) return;
        data.seq = data.seq || { pac: 1000, ic: 1000, pend: 1000, seg: 1000 };
        state = data;
        saveState();
        renderAll();
        alert("Respaldo importado correctamente.");
      } catch (err) {
        alert("No se pudo importar: el archivo no es un respaldo válido de NeuroIC.");
      }
      e.target.value = "";
    };
    reader.readAsText(file);
  });

  /* ---------------- Hoja de cálculo ---------------- */

  const SHEET_HEADER = [
    "ID", "Año", "Fecha", "Hora", "Paciente", "HC", "DNI", "Edad",
    "Servicio solicitante", "Cama", "Médico solicitante", "Prioridad", "Motivo",
    "Diagnóstico principal", "CIE-10", "Diagnóstico final",
    "Respuesta / recomendaciones", "Plan diagnóstico", "Plan terapéutico",
    "Médico asistente", "Residentes", "Validación", "Firma", "Fecha validación",
    "Estado", "Requiere seguimiento", "Pendientes",
  ];

  function sheetRowOf(c) {
    const p = patientOf(c) || {};
    return [
      c.id,
      (c.fechaSolicitud || "").slice(0, 4),
      fmtDate(c.fechaSolicitud),
      c.horaSolicitud || "",
      p.nombre || "",
      p.hc || "",
      p.dni || "",
      p.edad || "",
      c.servicio || "",
      c.cama || "",
      c.medicoSolicitante || "",
      c.prioridad || "",
      c.motivo || "",
      mainDx(c),
      c.cie10 || "",
      c.dxFinal || "",
      c.recomendaciones || "",
      c.planDiagnostico || "",
      c.planTerapeutico || "",
      c.asistente || "",
      [c.residente1, c.residente2].filter(Boolean).join(" / "),
      c.validacion || "Borrador",
      c.firmaAsistente || "",
      c.fechaValidacion ? fmtDateTime(c.fechaValidacion) : "",
      c.estado || "",
      c.requiereSeguimiento || "No",
      (c.pendientes || []).map((x) => `${x.tipo}: ${x.descripcion || "—"} [${x.estado}]`).join(" | "),
    ];
  }

  function sheetConsultas() {
    const desde = $("#sheetDesde").value;
    const hasta = $("#sheetHasta").value;
    return state.consultas
      .filter((c) => (!desde || (c.fechaSolicitud || "") >= desde) &&
                     (!hasta || (c.fechaSolicitud || "") <= hasta))
      .sort((a, b) => (a.fechaSolicitud || "").localeCompare(b.fechaSolicitud || ""));
  }

  function renderSheetView() {
    const el = $("#sheetTable");
    if (!el) return;
    const list = sheetConsultas();
    const desde = $("#sheetDesde").value;
    const hasta = $("#sheetHasta").value;
    $("#sheetRangeInfo").textContent = list.length
      ? `${list.length} interconsulta(s) en el rango ${desde ? fmtDate(desde) : "inicio"} — ${hasta ? fmtDate(hasta) : "hoy"} (incluye archivo pasivo).`
      : "No hay interconsultas en el rango seleccionado.";

    if (!list.length) { el.innerHTML = ""; return; }

    el.innerHTML = `
      <table class="data-table sheet-table">
        <thead><tr>${SHEET_HEADER.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead>
        <tbody>
          ${list.map((c) => `<tr>${sheetRowOf(c).map((v) => `<td>${esc(v)}</td>`).join("")}</tr>`).join("")}
        </tbody>
      </table>`;
  }

  function setSheetDefaults() {
    if (!$("#sheetDesde")) return;
    const hoy = todayISO();
    if (!$("#sheetDesde").value) $("#sheetDesde").value = hoy.slice(0, 8) + "01";
    if (!$("#sheetHasta").value) $("#sheetHasta").value = hoy;
  }

  ["sheetDesde", "sheetHasta"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener("change", renderSheetView);
  });

  document.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-sheet-preset]");
    if (!btn) return;
    const hoy = new Date();
    const d = $("#sheetDesde"), h = $("#sheetHasta");
    const isoOf = (dt) => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
    switch (btn.dataset.sheetPreset) {
      case "mes":
        d.value = todayISO().slice(0, 8) + "01"; h.value = todayISO(); break;
      case "mes-anterior": {
        const ini = new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1);
        const fin = new Date(hoy.getFullYear(), hoy.getMonth(), 0);
        d.value = isoOf(ini); h.value = isoOf(fin); break;
      }
      case "30": {
        const ini = new Date(hoy); ini.setDate(ini.getDate() - 30);
        d.value = isoOf(ini); h.value = todayISO(); break;
      }
      case "anio":
        d.value = `${hoy.getFullYear()}-01-01`; h.value = todayISO(); break;
      case "todo":
        d.value = ""; h.value = ""; break;
    }
    renderSheetView();
  });

  $("#btnSheetExcel").addEventListener("click", () => {
    const list = sheetConsultas();
    if (!list.length) { alert("No hay interconsultas en el rango seleccionado."); return; }
    const cell = (v) => `"${String(v == null ? "" : v).replace(/"/g, '""').replace(/\r?\n/g, " ")}"`;
    const csv = "﻿" + [SHEET_HEADER.map(cell).join(","),
      ...list.map((c) => sheetRowOf(c).map(cell).join(","))].join("\r\n");
    const d = $("#sheetDesde").value || "inicio";
    const h = $("#sheetHasta").value || todayISO();
    download(`neuroic-hoja-${d}_a_${h}.csv`, csv, "text/csv;charset=utf-8");
  });

  /* --- Conexión con Google Sheets --- */

  function sheetsConfig() {
    state.config = state.config || {};
    return state.config;
  }

  function initSheetsConfigInputs() {
    const cfg = sheetsConfig();
    const u1 = $("#cfgSheetUrl"), u2 = $("#cfgWebAppUrl");
    if (!u1) return;
    u1.value = cfg.sheetUrl || "";
    u2.value = cfg.webAppUrl || "";
    u1.addEventListener("change", () => { cfg.sheetUrl = u1.value.trim(); saveState(); });
    u2.addEventListener("change", () => { cfg.webAppUrl = u2.value.trim(); saveState(); });
  }

  $("#btnSheetOpen").addEventListener("click", () => {
    const cfg = sheetsConfig();
    if (!cfg.sheetUrl) {
      alert("Primero pegue el enlace de su hoja de Google Sheets en la sección “Conexión con Google Sheets” (más abajo en esta misma pantalla).");
      return;
    }
    window.open(cfg.sheetUrl, "_blank");
  });

  $("#btnSheetSync").addEventListener("click", async () => {
    const cfg = sheetsConfig();
    if (!cfg.webAppUrl) {
      alert("Falta configurar el enlace del Web App de Apps Script. Siga las instrucciones de la carpeta google-apps-script y pegue el enlace en “Conexión con Google Sheets”.");
      return;
    }
    const list = sheetConsultas();
    if (!list.length) { alert("No hay interconsultas en el rango seleccionado."); return; }
    if (!confirm(`Se enviarán ${list.length} interconsulta(s) a Google Sheets. Las ya enviadas se actualizarán sin duplicarse. ¿Continuar?`)) return;

    const btn = $("#btnSheetSync");
    btn.disabled = true;
    btn.textContent = "Sincronizando...";
    try {
      const res = await fetch(cfg.webAppUrl, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ action: "sync", header: SHEET_HEADER, rows: list.map(sheetRowOf) }),
      });
      let msg = "";
      try {
        const data = await res.json();
        if (data && data.ok) msg = `Sincronización correcta: ${data.added} fila(s) nueva(s), ${data.updated} actualizada(s).`;
        else msg = "El servidor respondió pero con un formato inesperado. Revise la hoja para confirmar.";
      } catch (_) {
        msg = res.ok
          ? "Datos enviados. Abra su hoja para confirmar que llegaron."
          : `El servidor respondió con error (HTTP ${res.status}). Verifique el despliegue del Web App.`;
      }
      alert(msg);
    } catch (err) {
      alert("No se pudo conectar con Google Sheets. Verifique su conexión a internet y que el Web App esté desplegado con acceso “Cualquier persona”. Detalle: " + err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = "Sincronizar con Google Sheets";
    }
  });

  setSheetDefaults();
  initSheetsConfigInputs();

  /* ---------------- Demo ficticia ---------------- */

  function iso(diasAtras) {
    const d = new Date();
    d.setDate(d.getDate() - diasAtras);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  $("#btnSeed").addEventListener("click", () => {
    if (state.consultas.length &&
        !confirm("Ya hay datos registrados. La demo agregará pacientes ficticios adicionales. ¿Continuar?")) return;

    const pj = upsertPatient({ hc: "654321", dni: "12345678", nombre: "PÉREZ GARCÍA, JUAN (FICTICIO)", edad: "72", sexo: "Masculino" });
    const pm = upsertPatient({ hc: "778899", dni: "87654321", nombre: "QUISPE ROJAS, MARÍA (FICTICIA)", edad: "58", sexo: "Femenino" });
    const pl = upsertPatient({ hc: "334455", dni: "45612378", nombre: "TORRES HUAMÁN, LUIS (FICTICIO)", edad: "34", sexo: "Masculino" });

    state.consultas.push(
      {
        id: nextId("IC", "ic"), pacienteId: pj.id,
        fechaSolicitud: iso(9), horaSolicitud: "10:45", servicio: "Medicina Interna", cama: "27",
        medicoSolicitante: "Dra. Salazar", prioridad: "Urgente", tipoEvento: "Interconsulta inicial",
        estado: "En seguimiento",
        motivo: "Paciente con alteración del sensorio de 48 horas de evolución, sin déficit focal aparente.",
        fechaEvaluacion: iso(9), horaEvaluacion: "12:10",
        asistente: "Dr. Flores", residente1: "R2 Medina", residente2: "",
        validacion: "Validado", firmaAsistente: "Dr. Flores",
        fechaValidacion: `${iso(9)}T14:30`,
        resumen: "Varón de 72 años, ERC en hemodiálisis, ingresa por somnolencia progresiva. Urea elevada, sodio 128.",
        examen: "Somnoliento, despierta al llamado, orientado parcialmente. Pupilas isocóricas reactivas. Sin déficit motor focal. Asterixis bilateral. ROT simétricos.",
        diagnosticoSindromico: "Encefalopatía", diagnosticoEtiologico: "Metabólica",
        dxPrincipal: "Encefalopatía urémica-hiponatrémica", cie10: "G93.4",
        dxInicial: "Alteración del sensorio en estudio", dxActualizado: "Encefalopatía metabólica multifactorial",
        dxFinal: "", comparacionPrevia: "",
        planDiagnostico: "Electrolitos seriados, TAC cerebral sin contraste, EEG si no mejora en 48 h.",
        planTerapeutico: "Corrección gradual de hiponatremia, optimizar diálisis, evitar sedantes.",
        recomendaciones: "Se sugiere corrección metabólica y reevaluación neurológica en 48 horas. Avisar si aparecen crisis o focalización.",
        requiereSeguimiento: "Sí", fechaReevaluacion: iso(7),
        pendientes: [
          { id: nextId("PEND", "pend"), tipo: "EEG", descripcion: "EEG si persiste alteración del sensorio", fechaSolicitada: iso(9), responsable: "R2 Medina", estado: "Pendiente", resultado: "", fechaCierre: "" },
          { id: nextId("PEND", "pend"), tipo: "TAC", descripcion: "TAC cerebral sin contraste", fechaSolicitada: iso(9), responsable: "R2 Medina", estado: "Realizado", resultado: "Sin lesiones agudas, atrofia leve difusa.", fechaCierre: "" },
        ],
        seguimientos: [
          { id: nextId("SEG", "seg"), fecha: iso(7), hora: "09:30", responsable: "R2 Medina",
            evolucion: "Mejoría parcial del sensorio tras diálisis. Persiste desorientación leve, sin crisis.",
            nuevosHallazgos: "Sodio corregido a 133.", cambiosDx: "Se mantiene encefalopatía metabólica.",
            cambiosPlan: "Continuar manejo causal, mantener EEG pendiente.", requiereControl: "Sí", proximaFecha: iso(5) },
        ],
        creadoEn: new Date().toISOString(),
      },
      {
        id: nextId("IC", "ic"), pacienteId: pj.id,
        fechaSolicitud: iso(4), horaSolicitud: "03:15", servicio: "UCI", cama: "UCI-4",
        medicoSolicitante: "Dr. Paredes", prioridad: "Emergente", tipoEvento: "Nueva interconsulta vinculada",
        estado: "Contestada",
        motivo: "Crisis tónico-clónica generalizada presenciada, primera vez.",
        fechaEvaluacion: iso(4), horaEvaluacion: "04:05",
        asistente: "Dra. Cárdenas", residente1: "R3 Soto", residente2: "R1 Vega",
        validacion: "Validado", firmaAsistente: "Dra. Cárdenas", fechaValidacion: `${iso(4)}T07:20`,
        resumen: "Mismo paciente con encefalopatía metabólica, presenta crisis TCG de 2 minutos, postictal prolongado.",
        examen: "Postictal, Glasgow 12, sin focalización. Mordedura lateral de lengua.",
        diagnosticoSindromico: "Crisis epiléptica / epilepsia", diagnosticoEtiologico: "Metabólica",
        dxPrincipal: "Crisis sintomática aguda en contexto metabólico", cie10: "G40.5",
        dxInicial: "Crisis TCG única", dxActualizado: "", dxFinal: "",
        comparacionPrevia: "Conciencia: peor (postictal). Nuevo evento: crisis TCG. Diagnóstico: se amplía. Plan: se modifica (se agrega anticrisis).",
        planDiagnostico: "EEG urgente, monitoreo de electrolitos, vigilar recurrencia.",
        planTerapeutico: "Levetiracetam 1 g EV carga, luego 500 mg c/12 h ajustado a función renal.",
        recomendaciones: "Iniciar levetiracetam según esquema. EEG urgente. Reevaluación neurológica diaria mientras esté en UCI.",
        requiereSeguimiento: "Sí", fechaReevaluacion: iso(3),
        pendientes: [
          { id: nextId("PEND", "pend"), tipo: "EEG", descripcion: "EEG urgente post crisis", fechaSolicitada: iso(4), responsable: "R3 Soto", estado: "Realizado", resultado: "Lentificación difusa, sin actividad epileptiforme.", fechaCierre: "" },
        ],
        seguimientos: [],
        creadoEn: new Date().toISOString(),
      },
      {
        id: nextId("IC", "ic"), pacienteId: pm.id,
        fechaSolicitud: iso(2), horaSolicitud: "16:40", servicio: "Emergencia", cama: "E-12",
        medicoSolicitante: "Dr. Ramírez", prioridad: "Emergente", tipoEvento: "Interconsulta inicial",
        estado: "Nueva",
        motivo: "Hemiparesia derecha y afasia de inicio brusco hace 3 horas.",
        fechaEvaluacion: "", horaEvaluacion: "", asistente: "", residente1: "", residente2: "",
        validacion: "Borrador",
        resumen: "", examen: "",
        diagnosticoSindromico: "ACV isquémico", diagnosticoEtiologico: "Vascular",
        dxPrincipal: "", cie10: "I63", dxInicial: "Síndrome neurovascular agudo", dxActualizado: "", dxFinal: "",
        comparacionPrevia: "", planDiagnostico: "", planTerapeutico: "", recomendaciones: "",
        requiereSeguimiento: "No", fechaReevaluacion: "",
        firmaAsistente: "", fechaValidacion: "",
        pendientes: [
          { id: nextId("PEND", "pend"), tipo: "TAC", descripcion: "TAC cerebral urgente para descartar hemorragia", fechaSolicitada: iso(2), responsable: "Emergencia", estado: "Pendiente", resultado: "", fechaCierre: "" },
        ],
        seguimientos: [],
        creadoEn: new Date().toISOString(),
      },
      {
        id: nextId("IC", "ic"), pacienteId: pl.id,
        fechaSolicitud: iso(40), horaSolicitud: "11:00", servicio: "Traumatología", cama: "T-8",
        medicoSolicitante: "Dr. Núñez", prioridad: "Ordinaria", tipoEvento: "Interconsulta inicial",
        estado: "Archivo pasivo",
        motivo: "Parestesias en mano derecha post fractura de radio distal.",
        fechaEvaluacion: iso(40), horaEvaluacion: "13:00",
        asistente: "Dr. Flores", residente1: "R1 Vega", residente2: "",
        validacion: "Validado", firmaAsistente: "Dr. Flores", fechaValidacion: `${iso(39)}T09:00`,
        resumen: "Varón de 34 años con fractura de radio distal, parestesias en territorio mediano.",
        examen: "Hipoestesia en territorio del nervio mediano derecho. Fuerza conservada. Tinel positivo en muñeca.",
        diagnosticoSindromico: "Neuropatía periférica", diagnosticoEtiologico: "Traumática",
        dxPrincipal: "Neuropatía del mediano post-traumática", cie10: "G56.1",
        dxInicial: "Parestesias en estudio", dxActualizado: "Neuropatía del mediano",
        dxFinal: "Neuropatía compresiva del mediano derecho, en resolución. Alta neurológica.",
        comparacionPrevia: "", planDiagnostico: "EMG electiva en 3 semanas si persisten síntomas.",
        planTerapeutico: "Vigilancia, férula nocturna.",
        recomendaciones: "Control ambulatorio por consultorio de Neurología si persisten parestesias tras retiro de yeso.",
        requiereSeguimiento: "No", fechaReevaluacion: "",
        pendientes: [
          { id: nextId("PEND", "pend"), tipo: "EMG", descripcion: "EMG de miembro superior derecho (electiva)", fechaSolicitada: iso(40), responsable: "R1 Vega", estado: "Revisado", resultado: "Neuropatía leve del mediano, patrón desmielinizante focal.", fechaCierre: iso(20) },
        ],
        seguimientos: [],
        creadoEn: new Date().toISOString(),
      }
    );

    saveState();
    renderAll();
    showView("dashboard");
    alert("Demo ficticia cargada: 3 pacientes y 4 interconsultas de ejemplo (datos NO reales).");
  });

  $("#btnClearAll").addEventListener("click", () => {
    if (!confirm("Esto BORRARÁ todos los datos guardados en este navegador. ¿Está seguro?")) return;
    if (!confirm("Confirmación final: se perderán pacientes, interconsultas, pendientes y seguimientos. ¿Borrar todo?")) return;
    state = { pacientes: [], consultas: [], seq: { pac: 1, ic: 1, pend: 1, seg: 1 } };
    saveState();
    renderAll();
    showView("dashboard");
  });

  /* ---------------- Código de acceso ---------------- */

  (function setupLock() {
    const AUTH_KEY = "neuroic-auth";
    const screen = $("#lockScreen");
    const input = $("#lockInput");
    const errorMsg = $("#lockError");

    function unlocked() {
      if (!ACCESO.habilitado) return true;
      // El código guardado debe coincidir con el actual: si se cambia
      // el código en app.js, los accesos recordados quedan revocados.
      return sessionStorage.getItem(AUTH_KEY) === ACCESO.codigo ||
             localStorage.getItem(AUTH_KEY) === ACCESO.codigo;
    }

    function unlock() {
      screen.classList.add("hidden");
      document.body.classList.remove("locked");
    }

    if (unlocked()) return;

    document.body.classList.add("locked");
    screen.classList.remove("hidden");
    setTimeout(() => input.focus(), 100);

    function intentar() {
      if (input.value === ACCESO.codigo) {
        sessionStorage.setItem(AUTH_KEY, ACCESO.codigo);
        if ($("#lockRemember").checked) localStorage.setItem(AUTH_KEY, ACCESO.codigo);
        unlock();
      } else {
        errorMsg.classList.remove("hidden");
        input.value = "";
        input.focus();
      }
    }

    $("#lockBtn").addEventListener("click", intentar);
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") intentar(); });
    input.addEventListener("input", () => errorMsg.classList.add("hidden"));
  })();

  /* ---------------- Inicio ---------------- */

  renderAll();
})();
