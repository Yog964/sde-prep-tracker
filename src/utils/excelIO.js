import * as XLSXNamespace from 'xlsx';

const defaultKey = 'default';
const XLSX = XLSXNamespace.read ? XLSXNamespace : XLSXNamespace[defaultKey];
import {
  CONFIDENCE_LEVELS,
  INTERVIEW_STATUSES,
  LEARNING_LEVEL_OPTIONS,
  PRACTICAL_STATUSES,
  PRIORITIES,
  THEORY_STATUSES,
} from '../domain/constants';
import {
  addDaysISO,
  computeTopicDerived,
  generateUniqueTopicId,
  getTodayISO,
  isValidISODate,
} from '../domain/calculations';

const META_SHEETS = new Set(['Dashboard', '12 Week Plan', 'Settings', 'START.HERE']);

/**
 * Normalizes an Excel date serial, Date instance, or YYYY-MM-DD string to ISO YYYY-MM-DD or null.
 */
export function normalizeExcelDate(val) {
  if (val === null || val === undefined || val === '') return null;
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, '0');
    const d = String(val.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  if (typeof val === 'number' && Number.isFinite(val)) {
    const ssf = XLSX.SSF;
    if (ssf?.parse_date_code) {
      const parsed = ssf.parse_date_code(val);
      if (parsed && parsed.y && parsed.m && parsed.d) {
        return `${String(parsed.y).padStart(4, '0')}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
      }
    }
    const utcMs = Date.UTC(1899, 11, 30) + Math.floor(val) * 86400000;
    const d = new Date(utcMs);
    if (!Number.isNaN(d.getTime())) {
      return d.toISOString().slice(0, 10);
    }
  }
  const str = String(val).trim();
  if (!str) return null;
  if (isValidISODate(str)) return str;
  const parsedDate = new Date(str);
  if (!Number.isNaN(parsedDate.getTime())) {
    const y = parsedDate.getFullYear();
    const m = String(parsedDate.getMonth() + 1).padStart(2, '0');
    const d = String(parsedDate.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return null;
}

function normalizeChoice(val, allowed, fallback) {
  if (!val) return fallback;
  const s = String(val).trim();
  const exact = allowed.find((a) => a.toLowerCase() === s.toLowerCase());
  return exact || fallback;
}

function findHeaderRow(rows) {
  for (let r = 0; r < Math.min(rows.length, 15); r++) {
    const row = rows[r] || [];
    const normalized = row.map((c) => String(c || '').trim().toLowerCase());
    if (normalized.includes('topic name') || normalized.includes('topic id') || normalized.includes('topic')) {
      return { rowIdx: r, headers: normalized };
    }
  }
  return null;
}

function sheetToRows(ws) {
  return XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
}

/**
 * Parses an ArrayBuffer of an .xlsx/.xls file into normalized syllabus entities.
 */
export function parseExcelWorkbook(arrayBuffer) {
  const wb = XLSX.read(arrayBuffer, { type: 'array', cellDates: false });
  const parsedSettings = {};
  const parsedWeeklyPlan = [];
  const parsedSubjects = [];
  const parsedTopics = [];
  const internalDuplicateIds = [];

  // 1. Settings sheet (label-driven so leading blank rows/cols never shift indices)
  if (wb.Sheets['Settings']) {
    const rows = sheetToRows(wb.Sheets['Settings']);
    for (let r = 0; r < rows.length; r++) {
      const row = rows[r] || [];
      const planIdx = row.findIndex((c) => String(c || '').toLowerCase().includes('plan start'));
      if (planIdx !== -1) {
        const startIso = normalizeExcelDate(row[planIdx + 1]);
        if (startIso) parsedSettings.planStartDate = startIso;
      }
      const lvlHdrIdx = row.findIndex((c) => String(c || '').trim().toLowerCase() === 'learning level');
      if (lvlHdrIdx !== -1) {
        const levels = [];
        for (let k = r + 1; k < Math.min(rows.length, r + 10); k++) {
          const lrow = rows[k] || [];
          const lvl = String(lrow[lvlHdrIdx] || '').trim();
          const days = Number(lrow[lvlHdrIdx + 1]);
          const meaning = String(lrow[lvlHdrIdx + 2] || '').trim();
          if (lvl && Number.isFinite(days) && days >= 1) {
            levels.push({ level: lvl, intervalDays: Math.floor(days), meaning });
          }
        }
        if (levels.length === 7) parsedSettings.learningLevels = levels;
      }
    }
  }

  // 2. Dashboard sheet priorities
  const priorityBySheetName = {};
  if (wb.Sheets['Dashboard']) {
    const rows = sheetToRows(wb.Sheets['Dashboard']);
    let subjCol = -1;
    let prioCol = -1;
    let startRow = -1;
    for (let r = 0; r < rows.length; r++) {
      const norm = (rows[r] || []).map((c) => String(c || '').trim().toLowerCase());
      const sc = norm.indexOf('subject / sheet');
      const pc = norm.indexOf('default priority');
      if (sc !== -1 && pc !== -1) {
        subjCol = sc;
        prioCol = pc;
        startRow = r + 1;
        break;
      }
    }
    if (startRow !== -1) {
      for (let r = startRow; r < rows.length; r++) {
        const row = rows[r] || [];
        const sname = String(row[subjCol] || '').trim();
        const prio = String(row[prioCol] || '').trim();
        if (!sname || sname === 'TOTAL') continue;
        if (PRIORITIES.includes(prio)) {
          priorityBySheetName[sname] = prio;
        }
      }
    }
  }

  // 3. 12 Week Plan sheet
  if (wb.Sheets['12 Week Plan']) {
    const rows = sheetToRows(wb.Sheets['12 Week Plan']);
    let hdrRow = -1;
    let hdrNorm = [];
    for (let r = 0; r < Math.min(rows.length, 15); r++) {
      const norm = (rows[r] || []).map((c) => String(c || '').trim().toLowerCase());
      if (norm.includes('week') && norm.includes('suggested focus')) {
        hdrRow = r;
        hdrNorm = norm;
        break;
      }
    }
    if (hdrRow !== -1) {
      const idxOf = (label) => hdrNorm.indexOf(label);
      const cWeek = idxOf('week');
      const cFocus = idxOf('suggested focus');
      const cDsaNew = idxOf('dsa new');
      const cDsaRev = idxOf('dsa revised');
      const cSql = idxOf('sql solved');
      const cMocks = idxOf('mocks');
      const cNotes = idxOf('notes');

      const numOrEmpty = (v) => (v !== '' && v !== null && v !== undefined && Number.isFinite(Number(v)) ? Number(v) : '');

      for (let r = hdrRow + 1; r < rows.length; r++) {
        const row = rows[r] || [];
        const weekNum = Number(row[cWeek]);
        if (Number.isInteger(weekNum) && weekNum >= 1 && weekNum <= 12) {
          parsedWeeklyPlan.push({
            weekNumber: weekNum,
            suggestedFocus: cFocus >= 0 ? String(row[cFocus] || '').trim() : '',
            dsaNew: cDsaNew >= 0 ? numOrEmpty(row[cDsaNew]) : '',
            dsaRevised: cDsaRev >= 0 ? numOrEmpty(row[cDsaRev]) : '',
            sqlSolved: cSql >= 0 ? numOrEmpty(row[cSql]) : '',
            mocks: cMocks >= 0 ? numOrEmpty(row[cMocks]) : '',
            notes: cNotes >= 0 ? String(row[cNotes] || '').trim() : '',
          });
        }
      }
    }
  }

  // 4. Subject sheets
  const seenFileIds = new Set();
  const allowedLevels = LEARNING_LEVEL_OPTIONS.map((l) => l.value);
  let subjSeq = 0;

  for (const sheetName of wb.SheetNames) {
    if (META_SHEETS.has(sheetName)) continue;
    const ws = wb.Sheets[sheetName];
    const rows = sheetToRows(ws);
    const headerInfo = findHeaderRow(rows);
    if (!headerInfo) continue;

    subjSeq += 1;
    const { rowIdx, headers } = headerInfo;
    const colIndex = (names) => {
      for (const n of names) {
        const idx = headers.indexOf(n);
        if (idx !== -1) return idx;
      }
      return -1;
    };

    const cId = colIndex(['topic id', 'id']);
    const cMod = colIndex(['module', 'category', 'section']);
    const cName = colIndex(['topic name', 'topic', 'name']);
    const cDesc = colIndex(['revision description', 'description', 'summary']);
    const cPrio = colIndex(['priority']);
    const cLevel = colIndex(['learning level', 'level']);
    const cTheory = colIndex(['theory completion', 'theory']);
    const cPrac = colIndex(['practical implementation', 'practical']);
    const cInt = colIndex(['interview question practice', 'interview practice', 'interview']);
    const cFirst = colIndex(['first study date']);
    const cLast = colIndex(['last revision date']);
    const cConf = colIndex(['confidence']);
    const cNotes = colIndex(['notes']);
    const cWeek = colIndex(['planned week', 'week']);

    let titleCell = '';
    let srcCell = '';
    for (let r = 0; r < rowIdx; r++) {
      for (const cell of rows[r] || []) {
        const s = String(cell || '').trim();
        if (!s) continue;
        if (!titleCell && /^subject\s+\d+/i.test(s)) titleCell = s;
        if (!srcCell && /^source status:/i.test(s)) srcCell = s;
      }
    }
    const description = srcCell.replace(/^Source status:\s*/i, '').trim();
    const cleanName = titleCell.replace(/^Subject\s+\d+\s+[—-]\s*/i, '').trim() || sheetName;
    const defaultPriority = priorityBySheetName[sheetName] || 'Important';

    const modules = [];
    const moduleSet = new Set();
    const sheetTopics = [];
    let topicOrder = 0;

    for (let r = rowIdx + 1; r < rows.length; r++) {
      const row = rows[r] || [];
      const rawId = cId >= 0 ? String(row[cId] || '').trim() : '';
      const rawName = cName >= 0 ? String(row[cName] || '').trim() : '';
      if (!rawId && !rawName) continue;

      const modName = cMod >= 0 && String(row[cMod] || '').trim() ? String(row[cMod]).trim() : 'General';
      if (!moduleSet.has(modName)) {
        moduleSet.add(modName);
        modules.push(modName);
      }

      const topicId = rawId || `IMP-${subjSeq}-${r + 1}`;
      if (seenFileIds.has(topicId)) {
        internalDuplicateIds.push(topicId);
      }
      seenFileIds.add(topicId);

      topicOrder += 1;
      const pweekVal = cWeek >= 0 ? Number(row[cWeek]) : NaN;
      const plannedWeek = Number.isInteger(pweekVal) && pweekVal >= 1 && pweekVal <= 12 ? pweekVal : null;

      sheetTopics.push({
        id: topicId,
        sheetName,
        module: modName,
        name: rawName || topicId,
        description: cDesc >= 0 ? String(row[cDesc] || '').trim() : '',
        priority: normalizeChoice(cPrio >= 0 ? row[cPrio] : '', PRIORITIES, defaultPriority),
        learningLevel: normalizeChoice(cLevel >= 0 ? row[cLevel] : '', allowedLevels, 'Unassessed'),
        theoryStatus: normalizeChoice(cTheory >= 0 ? row[cTheory] : '', THEORY_STATUSES, 'Unassessed'),
        practicalStatus: normalizeChoice(cPrac >= 0 ? row[cPrac] : '', PRACTICAL_STATUSES, 'Unassessed'),
        interviewStatus: normalizeChoice(cInt >= 0 ? row[cInt] : '', INTERVIEW_STATUSES, 'Unassessed'),
        firstStudyDate: cFirst >= 0 ? normalizeExcelDate(row[cFirst]) : null,
        lastRevisionDate: cLast >= 0 ? normalizeExcelDate(row[cLast]) : null,
        confidence: normalizeChoice(cConf >= 0 ? row[cConf] : '', CONFIDENCE_LEVELS, 'Unassessed'),
        notes: cNotes >= 0 ? String(row[cNotes] || '').trim() : '',
        plannedWeek,
        archived: false,
        order: topicOrder,
      });
    }

    parsedSubjects.push({
      sheetName,
      fullTitle: titleCell || sheetName,
      name: cleanName,
      description,
      rawSourceStatus: srcCell,
      defaultPriority,
      modules: modules.length ? modules : ['General'],
    });
    parsedTopics.push(...sheetTopics);
  }

  return {
    settings: Object.keys(parsedSettings).length ? parsedSettings : null,
    weeklyPlan: parsedWeeklyPlan.length ? parsedWeeklyPlan : null,
    subjects: parsedSubjects,
    topics: parsedTopics,
    internalDuplicateIds: [...new Set(internalDuplicateIds)],
  };
}

/**
 * Generates an import preview comparing parsed Excel data against existing app state.
 */
export function buildExcelImportPreview(parsed, currentState) {
  const existingTopicById = new Map(currentState.topics.map((t) => [t.id, t]));
  const existingSubjectByKey = new Map();
  for (const s of currentState.subjects) {
    existingSubjectByKey.set(s.sheetName.toLowerCase(), s);
    existingSubjectByKey.set(s.name.toLowerCase(), s);
  }

  const newSubjects = [];
  const matchedSubjects = [];
  for (const ps of parsed.subjects) {
    const match =
      existingSubjectByKey.get(ps.sheetName.toLowerCase()) ||
      existingSubjectByKey.get(ps.name.toLowerCase());
    if (match) matchedSubjects.push({ incoming: ps, existing: match });
    else newSubjects.push(ps);
  }

  const newTopics = [];
  const duplicateTopics = [];
  for (const pt of parsed.topics) {
    const existing = existingTopicById.get(pt.id);
    if (existing) {
      duplicateTopics.push({ incoming: pt, existing });
    } else {
      newTopics.push(pt);
    }
  }

  return {
    parsed,
    newSubjects,
    matchedSubjects,
    newTopics,
    duplicateTopics,
    internalDuplicateIds: parsed.internalDuplicateIds,
    hasWeeklyPlan: Boolean(parsed.weeklyPlan?.length),
    hasSettings: Boolean(parsed.settings),
  };
}

/**
 * Applies a previewed Excel import with the chosen conflict strategy:
 * - 'skip-duplicates': keep existing topics unchanged, add only new topics
 * - 'merge-metadata': update name/module/description/priority/plannedWeek of existing IDs, keep progress/notes/dates
 * - 'overwrite-matching': replace matching topics with incoming rows
 * - 'keep-both': re-ID incoming duplicate topics and add as new
 */
export function applyExcelImport(preview, currentState, { mode = 'skip-duplicates', importSettings = false, importWeeklyPlan = false }) {
  const nextSubjects = currentState.subjects.map((s) => ({ ...s, modules: [...s.modules] }));
  const subjectLookup = new Map();
  for (const s of nextSubjects) {
    subjectLookup.set(s.sheetName.toLowerCase(), s);
    subjectLookup.set(s.name.toLowerCase(), s);
  }

  let maxNum = nextSubjects.reduce((m, s) => Math.max(m, s.number || 0), 0);
  let maxOrder = nextSubjects.reduce((m, s) => Math.max(m, s.order || 0), 0);

  for (const ps of preview.parsed.subjects) {
    const key1 = ps.sheetName.toLowerCase();
    const key2 = ps.name.toLowerCase();
    let target = subjectLookup.get(key1) || subjectLookup.get(key2);
    if (!target) {
      maxNum += 1;
      maxOrder += 1;
      target = {
        id: `sub-imp-${Date.now().toString(36)}-${maxNum}`,
        number: maxNum,
        sheetName: ps.sheetName,
        fullTitle: ps.fullTitle,
        name: ps.name,
        description: ps.description,
        rawSourceStatus: ps.rawSourceStatus,
        defaultPriority: ps.defaultPriority,
        modules: [...ps.modules],
        order: maxOrder,
        archived: false,
      };
      nextSubjects.push(target);
      subjectLookup.set(key1, target);
      subjectLookup.set(key2, target);
    } else {
      for (const m of ps.modules) {
        if (!target.modules.includes(m)) target.modules.push(m);
      }
    }
  }

  const nextTopics = currentState.topics.map((t) => ({ ...t }));
  const topicIndexById = new Map(nextTopics.map((t, idx) => [t.id, idx]));

  const maxOrderBySubj = new Map();
  for (const t of nextTopics) {
    maxOrderBySubj.set(t.subjectId, Math.max(maxOrderBySubj.get(t.subjectId) || 0, t.order || 0));
  }

  const seenAddedIds = new Set(nextTopics.map((t) => t.id));

  for (const pt of preview.parsed.topics) {
    const targetSubj =
      subjectLookup.get(pt.sheetName.toLowerCase()) || nextSubjects[0];
    const subjectId = targetSubj.id;
    const { sheetName: _drop, ...topicFields } = pt;

    const existingIdx = topicIndexById.get(pt.id);
    if (existingIdx !== undefined) {
      if (mode === 'skip-duplicates') {
        continue;
      } else if (mode === 'merge-metadata') {
        const prev = nextTopics[existingIdx];
        nextTopics[existingIdx] = {
          ...prev,
          module: topicFields.module,
          name: topicFields.name,
          description: topicFields.description,
          priority: topicFields.priority,
          plannedWeek: topicFields.plannedWeek ?? prev.plannedWeek,
        };
      } else if (mode === 'overwrite-matching') {
        const prev = nextTopics[existingIdx];
        nextTopics[existingIdx] = {
          ...topicFields,
          subjectId: prev.subjectId,
          order: prev.order,
        };
      } else if (mode === 'keep-both') {
        const newId = generateUniqueTopicId(targetSubj, nextTopics);
        const nextOrd = (maxOrderBySubj.get(subjectId) || 0) + 1;
        maxOrderBySubj.set(subjectId, nextOrd);
        nextTopics.push({
          ...topicFields,
          id: newId,
          subjectId,
          order: nextOrd,
        });
        seenAddedIds.add(newId);
      }
    } else {
      let idToUse = pt.id;
      if (seenAddedIds.has(idToUse)) {
        idToUse = generateUniqueTopicId(targetSubj, nextTopics);
      }
      seenAddedIds.add(idToUse);
      const nextOrd = (maxOrderBySubj.get(subjectId) || 0) + 1;
      maxOrderBySubj.set(subjectId, nextOrd);
      nextTopics.push({
        ...topicFields,
        id: idToUse,
        subjectId,
        order: nextOrd,
      });
    }
  }

  const nextSettings =
    importSettings && preview.parsed.settings
      ? { ...currentState.settings, ...preview.parsed.settings }
      : currentState.settings;

  const nextWeeklyPlan =
    importWeeklyPlan && preview.parsed.weeklyPlan
      ? currentState.weeklyPlan.map((w) => {
          const match = preview.parsed.weeklyPlan.find((pw) => pw.weekNumber === w.weekNumber);
          return match ? { ...w, ...match } : w;
        })
      : currentState.weeklyPlan;

  return {
    settings: nextSettings,
    subjects: nextSubjects,
    topics: nextTopics,
    weeklyPlan: nextWeeklyPlan,
  };
}

/**
 * Exports the entire current state (subjects, topics, 12-week plan, settings, dashboard)
 * to a multi-sheet .xlsx workbook matching the master workbook layout.
 */
export function buildExcelWorkbook(state, today = getTodayISO()) {
  const wb = XLSX.utils.book_new();
  const activeSubjects = [...state.subjects]
    .filter((s) => !s.archived)
    .sort((a, b) => a.order - b.order);

  const derivedById = new Map();
  for (const t of state.topics) {
    derivedById.set(t.id, computeTopicDerived(t, state.settings, today));
  }

  // 1. Dashboard sheet
  const dashRows = [
    [],
    ['', 'SDE Interview Master Dashboard'],
    ['', 'Dashboard'],
    [],
    ['x', 'Overall readiness'],
    ['', 'Topics', '', 'Assessed', '', 'Interview-ready', '', 'Pending', '', 'Overall readiness', '', 'As of'],
    [],
    [],
    ['', 'Ready = L4/L5 + theory and interview practice Done + practical Done or N/A.'],
    ['x', 'Subject readiness and revision queue'],
    [],
    [
      '',
      'Subject / sheet',
      'Default priority',
      'Total topics',
      'Assessed',
      'Ready',
      'Pending',
      'Unassessed',
      'Ready %',
      'Theory done',
      'Practice done / N/A',
      'Interview done',
      'Overdue / today',
      'Due next 7d',
      'Date issues',
      'Critical topics',
      'Critical ready',
      'Earliest revision',
    ],
  ];

  let totalTopics = 0;
  let totalAssessed = 0;
  let totalReady = 0;
  let totalPending = 0;
  let totalUnassessed = 0;
  let totalTheory = 0;
  let totalPractice = 0;
  let totalInterview = 0;
  let totalDue = 0;
  let totalUpcoming = 0;
  let totalIssues = 0;
  let totalCrit = 0;
  let totalCritReady = 0;

  for (const s of activeSubjects) {
    const sTopics = state.topics
      .filter((t) => t.subjectId === s.id && !t.archived)
      .map((t) => derivedById.get(t.id));
    const count = sTopics.length;
    const assessed = sTopics.filter((t) => t.isAssessed).length;
    const ready = sTopics.filter((t) => t.isReady).length;
    const pending = count - ready;
    const unassessed = sTopics.filter((t) => t.isUnassessed).length;
    const readyPct = count > 0 ? Math.round((ready / count) * 1000) / 10 : 0;
    const theoryDone = sTopics.filter((t) => t.theoryStatus === 'Done').length;
    const pracDone = sTopics.filter((t) => t.practicalStatus === 'Done' || t.practicalStatus === 'N/A').length;
    const intDone = sTopics.filter((t) => t.interviewStatus === 'Done').length;
    const due = sTopics.filter((t) => t.isDueOrOverdue).length;
    const up = sTopics.filter((t) => t.isDueNext7Days).length;
    const issues = sTopics.filter((t) => t.hasDateIssue).length;
    const crit = sTopics.filter((t) => t.priority === 'Critical').length;
    const critReady = sTopics.filter((t) => t.priority === 'Critical' && t.isReady).length;
    const dates = sTopics.map((t) => t.nextRevisionDate).filter(Boolean).sort();
    const earliest = dates[0] || '';

    totalTopics += count;
    totalAssessed += assessed;
    totalReady += ready;
    totalPending += pending;
    totalUnassessed += unassessed;
    totalTheory += theoryDone;
    totalPractice += pracDone;
    totalInterview += intDone;
    totalDue += due;
    totalUpcoming += up;
    totalIssues += issues;
    totalCrit += crit;
    totalCritReady += critReady;

    dashRows.push([
      '',
      s.sheetName,
      s.defaultPriority,
      count,
      assessed,
      ready,
      pending,
      unassessed,
      readyPct,
      theoryDone,
      pracDone,
      intDone,
      due,
      up,
      issues,
      crit,
      critReady,
      earliest,
    ]);
  }

  const totalPct = totalTopics > 0 ? Math.round((totalReady / totalTopics) * 1000) / 10 : 0;
  dashRows[6] = ['', totalTopics, '', totalAssessed, '', totalReady, '', totalPending, '', totalPct, '', today];
  dashRows.push([
    '',
    'TOTAL',
    '',
    totalTopics,
    totalAssessed,
    totalReady,
    totalPending,
    totalUnassessed,
    totalPct,
    totalTheory,
    totalPractice,
    totalInterview,
    totalDue,
    totalUpcoming,
    totalIssues,
    totalCrit,
    totalCritReady,
    '',
  ]);

  const wsDash = XLSX.utils.aoa_to_sheet(dashRows);
  XLSX.utils.book_append_sheet(wb, wsDash, 'Dashboard');

  // 2. 12 Week Plan sheet
  const planRows = [
    [],
    ['', '12-week preparation plan'],
    ['', '12 Week Plan'],
    [],
    ['', 'Calendar starts in Settings. Planned weeks are editable on each topic.'],
    [],
    [
      '',
      'Week',
      'Start date',
      'End date',
      'Suggested focus',
      'Planned topics',
      'Ready in plan',
      'Pending in plan',
      'First studied in week',
      'Plan ready %',
      'Planned tasks',
      'Completed tasks',
      'Task completion %',
      'DSA new',
      'DSA revised',
      'SQL solved',
      'Mocks',
      'Notes',
    ],
  ];

  const activeTopicList = state.topics
    .filter((t) => !t.archived && activeSubjects.some((s) => s.id === t.subjectId))
    .map((t) => derivedById.get(t.id));
  const dailyTasks = state.dailyTasks || [];

  for (const w of state.weeklyPlan) {
    const startOffset = (w.weekNumber - 1) * 7;
    const start = isValidISODate(state.settings.planStartDate)
      ? addDaysISO(state.settings.planStartDate, startOffset) || ''
      : '';
    const end = start ? addDaysISO(start, 6) || '' : '';
    const wTopics = activeTopicList.filter((t) => Number(t.plannedWeek) === w.weekNumber);
    const wReady = wTopics.filter((t) => t.isReady).length;
    const wFirst = start && end
      ? activeTopicList.filter((t) => t.firstStudyDate && t.firstStudyDate >= start && t.firstStudyDate <= end).length
      : 0;
    const wPct = wTopics.length > 0 ? Math.round((wReady / wTopics.length) * 1000) / 10 : 0;
    const wTasks = dailyTasks.filter((dt) => (start && end && dt.date >= start && dt.date <= end) || Number(dt.weekNumber) === w.weekNumber);
    const wDoneTasks = wTasks.filter((dt) => dt.status === 'completed').length;
    const wTaskPct = wTasks.length > 0 ? Math.round((wDoneTasks / wTasks.length) * 1000) / 10 : 0;
    planRows.push([
      '',
      w.weekNumber,
      start,
      end,
      w.suggestedFocus,
      wTopics.length,
      wReady,
      wTopics.length - wReady,
      wFirst,
      wPct,
      wTasks.length,
      wDoneTasks,
      wTaskPct,
      w.dsaNew === '' ? '' : Number(w.dsaNew),
      w.dsaRevised === '' ? '' : Number(w.dsaRevised),
      w.sqlSolved === '' ? '' : Number(w.sqlSolved),
      w.mocks === '' ? '' : Number(w.mocks),
      w.notes || '',
    ]);
  }

  const wsPlan = XLSX.utils.aoa_to_sheet(planRows);
  XLSX.utils.book_append_sheet(wb, wsPlan, '12 Week Plan');

  // 3. Settings sheet
  const settingsRows = [
    [],
    ['', 'Preparation settings'],
    ['', 'Settings'],
    [],
    ['x', 'Preparation calendar'],
    ['', 'Plan start (editable)', state.settings.planStartDate, 'Default: next Monday. Change to your actual study start.'],
    ['', 'As-of date (automatic)', today],
    [],
    ['x', 'Learning levels and revision intervals'],
    ['', 'Learning level', 'Revision interval (days)', 'Meaning'],
    ...state.settings.learningLevels.map((l) => ['', l.level, l.intervalDays, l.meaning]),
  ];
  const wsSettings = XLSX.utils.aoa_to_sheet(settingsRows);
  XLSX.utils.book_append_sheet(wb, wsSettings, 'Settings');

  // 4. Subject sheets (Excel sheet names max 31 chars, unique)
  const usedSheetNames = new Set(['Dashboard', '12 Week Plan', 'Settings']);
  for (const s of activeSubjects) {
    let tabName = (s.sheetName || s.name || 'Subject').replace(/[\\/?*[\]:]/g, '').slice(0, 31);
    let suffix = 1;
    while (usedSheetNames.has(tabName)) {
      const tag = `_${suffix++}`;
      tabName = `${tabName.slice(0, 31 - tag.length)}${tag}`;
    }
    usedSheetNames.add(tabName);

    const sTopics = state.topics
      .filter((t) => t.subjectId === s.id && !t.archived)
      .sort((a, b) => a.order - b.order);

    const rows = [
      [],
      ['', s.fullTitle || s.name],
      ['', tabName],
      [],
      ['', s.description ? `Source status: ${s.description}` : ''],
      ['', 'Exported from SDE Prep Tracker'],
      [
        '',
        'Topic ID',
        'Module',
        'Topic name',
        'Revision description',
        'Priority',
        'Learning level',
        'Theory completion',
        'Practical implementation',
        'Interview question practice',
        'First study date',
        'Last revision date',
        'Next revision date',
        'Confidence',
        'Notes',
        'Planned week',
        'Readiness',
        'Revision status',
      ],
    ];

    for (const t of sTopics) {
      const d = derivedById.get(t.id);
      rows.push([
        '',
        d.id,
        d.module,
        d.name,
        d.description,
        d.priority,
        d.learningLevel,
        d.theoryStatus,
        d.practicalStatus,
        d.interviewStatus,
        d.firstStudyDate || '',
        d.lastRevisionDate || '',
        d.nextRevisionDate || '',
        d.confidence,
        d.notes || '',
        d.plannedWeek ?? '',
        d.readiness,
        d.revisionStatus,
      ]);
    }

    const wsSubj = XLSX.utils.aoa_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, wsSubj, tabName);
  }

  return wb;
}

export function triggerExcelDownload(wb, filename = `SDE_Prep_Tracker_${getTodayISO()}.xlsx`) {
  XLSX.writeFile(wb, filename);
}

/**
 * Serializes full application state into JSON backup format.
 */
export function buildJsonBackup(state) {
  return JSON.stringify(
    {
      app: 'SDE Prep Tracker',
      version: 2,
      exportedAt: new Date().toISOString(),
      data: {
        settings: state.settings,
        subjects: state.subjects,
        topics: state.topics,
        weeklyPlan: state.weeklyPlan,
        consistency: state.consistency,
        dailyTasks: state.dailyTasks || [],
        dailyGoals: state.dailyGoals || [],
        studySessions: state.studySessions || [],
      },
    },
    null,
    2
  );
}

/**
 * Validates and parses a JSON backup file.
 */
export function parseJsonBackup(rawText) {
  const parsed = JSON.parse(rawText);
  const payload = parsed?.data || parsed;
  if (
    !payload ||
    !Array.isArray(payload.subjects) ||
    !Array.isArray(payload.topics) ||
    !Array.isArray(payload.weeklyPlan) ||
    !payload.settings
  ) {
    throw new Error('Invalid JSON backup structure. Expected subjects, topics, weeklyPlan, and settings.');
  }
  return {
    settings: payload.settings,
    subjects: payload.subjects,
    topics: payload.topics,
    weeklyPlan: payload.weeklyPlan,
    consistency: payload.consistency || {},
    dailyTasks: Array.isArray(payload.dailyTasks) ? payload.dailyTasks : [],
    dailyGoals: Array.isArray(payload.dailyGoals) ? payload.dailyGoals : [],
    studySessions: Array.isArray(payload.studySessions) ? payload.studySessions : [],
    exportedAt: parsed?.exportedAt || null,
  };
}
