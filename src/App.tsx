import { useEffect, useMemo, useState } from 'react';
import type {
  CapabilityAnswer,
  ExtractedItem,
  FavoriteEntry,
  GradeReport,
  Job,
  PersistedState,
  Phase,
  PracticeRecord,
  Profile,
  QuestionId,
  SelfLevel,
} from './types';
import { createDemoJob, DEMO_RESUME_TEXT } from './data/samples';
import { QUESTIONS } from './data/questions';
import { practiceKey, uid } from './utils';
import { createJobDraft, hasDraftContent, isDraftForJob, type JobDraft } from './job-draft';
import { LandingView } from './components/LandingView';
import { InputView } from './components/InputView';
import { JobView } from './components/JobView';
import { FavoritesView } from './components/FavoritesView';
import { ResumeDialog } from './components/ResumeDialog';
import { Modal } from './components/Modal';
import { readSavedResume, saveResume, type ConfirmedResume } from '../mode/resume-import';
import { loadSessionSupplements, matchInputKey, saveSessionSupplement } from '../mode/match-session';
import { analyzeJob, practiceForSelection, prepareAnalysisJob, type JobAnalysis } from '../mode/job-analysis';
import type { PracticeRef } from '../mode/practice-basis';
import { validateSupplement, type ResumeSupplement, type SupplementKind, type SupplementMap } from '../mode/resume-supplement';
import { Inspector } from './components/Inspector';
import { PracticeView } from './components/PracticeView';
import { ScenarioView } from './components/ScenarioView';
import { AdminWorkbench } from './components/AdminWorkbench';
import { BrandMark, IconFlag, IconLock } from './components/Icons';

const STORAGE_KEY = 'jd-sql-assistant:state:v2';
const IS_DEV = import.meta.env.DEV;

const DEFAULT_PROFILE: Profile = {
  graduation: '',
  days: '',
  duration: '',
  sql: { basic: '', dedupe: '', join: '' },
};

function defaultState(): PersistedState {
  return {
    version: 3,
    jobs: [],
    currentJobId: null,
    favorites: {},
    practice: {},
    profile: { ...DEFAULT_PROFILE, sql: { ...DEFAULT_PROFILE.sql } },
    capabilityAnswers: {},
  };
}

function isSelfLevel(value: unknown): value is SelfLevel {
  return value === '' || value === 'none' || value === 'aware' || value === 'independent';
}

function normalizeProfile(value: unknown): Profile {
  const input = value && typeof value === 'object' ? (value as Partial<Profile>) : {};
  const sql =
    input.sql && typeof input.sql === 'object'
      ? (input.sql as Record<string, unknown>)
      : ({} as Record<string, unknown>);
  return {
    graduation: typeof input.graduation === 'string' ? input.graduation : '',
    days: typeof input.days === 'string' ? input.days : '',
    duration: typeof input.duration === 'string' ? input.duration : '',
    sql: {
      basic: isSelfLevel(sql.basic) ? sql.basic : '',
      dedupe: isSelfLevel(sql.dedupe) ? sql.dedupe : '',
      join: isSelfLevel(sql.join) ? sql.join : '',
    },
  };
}

function loadPersisted(): PersistedState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    const version = (parsed as { version?: number }).version;
    if ((version !== 2 && version !== 3) || !Array.isArray(parsed.jobs)) {
      return defaultState();
    }
    const jobs: Job[] = parsed.jobs
      .filter((job): job is Job => Boolean(job && typeof job.id === 'string' && typeof job.rawText === 'string'))
      .map((job) => ({
        ...job,
        name: job.name || '未命名岗位',
        link: typeof job.link === 'string' ? job.link : undefined,
        items: Array.isArray(job.items) ? job.items : [],
        extraction: job.extraction === 'failed' ? 'failed' : job.extraction === 'ok' ? 'ok' : 'pending',
        needsReverify: false,
      }));
    const jobIds = new Set(jobs.map((job) => job.id));
    const favorites: Record<string, FavoriteEntry> = {};
    if (parsed.favorites && typeof parsed.favorites === 'object') {
      for (const [jobId, value] of Object.entries(parsed.favorites)) {
        if (!jobIds.has(jobId) || !value || typeof value !== 'object') continue;
        favorites[jobId] = {
          note: typeof value.note === 'string' ? value.note : '',
          savedAt: typeof value.savedAt === 'string' ? value.savedAt : new Date().toISOString(),
        };
      }
    }
    const practice: Record<string, PracticeRecord> = {};
    if (parsed.practice && typeof parsed.practice === 'object') {
      for (const [key, value] of Object.entries(parsed.practice)) {
        if (value && typeof value === 'object' && jobIds.has(value.jobId)) {
          practice[key] = value;
        }
      }
    }
    const capabilityAnswers: Record<string, CapabilityAnswer> = {};
    if (parsed.capabilityAnswers && typeof parsed.capabilityAnswers === 'object') {
      for (const [key, value] of Object.entries(parsed.capabilityAnswers)) {
        if (!value || typeof value !== 'object' || !isSelfLevel(value.level)) continue;
        capabilityAnswers[key] = {
          level: value.level,
          updatedAt:
            typeof value.updatedAt === 'string' ? value.updatedAt : new Date().toISOString(),
        };
      }
    }
    return {
      version: 3,
      jobs,
      currentJobId:
        typeof parsed.currentJobId === 'string' && jobIds.has(parsed.currentJobId)
          ? parsed.currentJobId
          : null,
      favorites,
      practice,
      profile: normalizeProfile(parsed.profile),
      capabilityAnswers,
    };
  } catch {
    return defaultState();
  }
}

interface ToastState {
  id: number;
  message: string;
}

interface DemoSession {
  job: Job;
  resume: ConfirmedResume | null;
  supplements: SupplementMap;
  favorite?: FavoriteEntry;
  practice: Record<string, PracticeRecord>;
}

interface InspectorState {
  jobId: string;
  itemId: string | null;
  mode: 'view' | 'edit';
  add?: boolean;
}

interface PracticeContext {
  jobId: string;
  resultId: string;
  practice: PracticeRef;
}

export default function App() {
  const [state, setState] = useState<PersistedState>(loadPersisted);
  const [view, setView] = useState<Phase>('landing');
  const [resume, setResume] = useState<ConfirmedResume | null>(readSavedResume);
  const [demo, setDemo] = useState<DemoSession | null>(null);
  const [resumeOpen, setResumeOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [supplementRevision, setSupplementRevision] = useState(0);
  const openResume = () => setResumeOpen(true);
  const [draft, setDraft] = useState<JobDraft | null>(null);
  const [demoDraft, setDemoDraft] = useState<JobDraft | null>(null);
  const [newInputConfirm, setNewInputConfirm] = useState(false);
  const [inspector, setInspector] = useState<InspectorState | null>(null);
  const [practiceContext, setPracticeContext] = useState<PracticeContext | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const currentJob = useMemo(
    () => state.jobs.find((job) => job.id === state.currentJobId) ?? null,
    [state.currentJobId, state.jobs],
  );
  const activeJob = demo?.job ?? currentJob;
  const activeDraft = demo ? demoDraft : draft;
  const activeResume = demo ? demo.resume : resume;
  const activeResumeText = activeResume?.text ?? '';
  const activeSupplements = useMemo(
    () => demo ? demo.supplements : activeJob ? loadSessionSupplements(activeJob, activeResumeText) : {},
    [demo, activeJob, activeResumeText, supplementRevision],
  );
  const activeAnalysis = useMemo(
    () => activeJob ? analyzeJob({ job: activeJob, resumeText: activeResumeText, supplements: activeSupplements }) : null,
    [activeJob, activeResumeText, activeSupplements],
  );
  const activeJobs = demo ? [demo.job] : state.jobs;
  const activeFavorites = demo
    ? demo.favorite ? { [demo.job.id]: demo.favorite } : {}
    : state.favorites;
  const activePractice = demo?.practice ?? state.practice;
  const favoriteAnalyses = useMemo(() => {
    const analyses: Record<string, JobAnalysis> = {};
    for (const job of activeJobs) {
      if (!activeFavorites[job.id]) continue;
      analyses[job.id] = analyzeJob({ job, resumeText: activeResumeText, supplements: activeSupplements });
    }
    return analyses;
  }, [activeJobs, activeFavorites, activeResumeText, activeSupplements]);
  const favoritesCount = useMemo(
    () => Object.keys(activeFavorites).filter((jobId) => activeJobs.some((job) => job.id === jobId)).length,
    [activeFavorites, activeJobs],
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Local storage may be unavailable in private browsing; the app still works in memory.
    }
  }, [state]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3400);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const showToast = (message: string) => setToast({ id: Date.now(), message });

  const goHome = () => {
    setNewInputConfirm(false);
    if (demo) setDemoDraft(null);
    setDemo(null);
    setView('landing');
    setInspector(null);
    setPracticeContext(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const startNewInput = () => {
    setDemo(null);
    setDemoDraft(null);
    setDraft(createJobDraft({
      id: uid('job'),
      name: '',
      link: '',
      rawText: '',
      extraction: 'pending',
      items: [],
    }, false));
    setNewInputConfirm(false);
    setView('input');
    setInspector(null);
    setPracticeContext(null);
    window.scrollTo({ top: 0 });
  };

  const openNewInput = () => {
    if (draft && hasDraftContent(draft.job)) {
      setNewInputConfirm(true);
      return;
    }
    startNewInput();
  };

  const openDemo = () => {
    setNewInputConfirm(false);
    setDemo({
      job: createDemoJob(),
      resume: { name: '示例简历 · 林同学', text: DEMO_RESUME_TEXT },
      supplements: {},
      practice: {},
    });
    setDemoDraft(null);
    setView('analysis');
    setInspector(null);
    setPracticeContext(null);
    window.scrollTo({ top: 0 });
  };

  const openEditCurrent = () => {
    if (!activeJob) return;
    if (demo) {
      if (demoDraft?.job.id === activeJob.id) {
        setView('input');
        return;
      }
      setDemoDraft(createJobDraft(activeJob, true));
    } else {
      if (isDraftForJob(draft, activeJob.id)) {
        setView('input');
        return;
      }
      if (draft) {
        showToast('请先保存或放弃当前草稿，再编辑其他岗位。');
        return;
      }
      setDraft(createJobDraft(activeJob, true));
    }
    setView('input');
    setInspector(null);
    setPracticeContext(null);
    window.scrollTo({ top: 0 });
  };

  const continueDraft = () => {
    if (!draft) return;
    setNewInputConfirm(false);
    setDemo(null);
    setDemoDraft(null);
    setView('input');
    setInspector(null);
    setPracticeContext(null);
    window.scrollTo({ top: 0 });
  };

  const updateActiveDraft = (patch: Partial<Job>) => {
    const update = (prev: JobDraft | null) => prev ? {
      ...prev,
      job: { ...prev.job, ...patch },
    } : prev;
    if (demo) {
      setDemoDraft(update);
    } else {
      setDraft(update);
    }
  };

  const discardActiveDraft = () => {
    setNewInputConfirm(false);
    if (demo) {
      setDemoDraft(null);
      setDemo(null);
    } else {
      setDraft(null);
    }
    setView('landing');
    setInspector(null);
    setPracticeContext(null);
    window.scrollTo({ top: 0 });
  };

  const backFromInput = () => {
    setView(demo ? 'analysis' : 'landing');
    window.scrollTo({ top: 0 });
  };

  const openFavorites = () => {
    setView('favorites');
    setInspector(null);
    setPracticeContext(null);
    
    window.scrollTo({ top: 0 });
  };

  const openJob = (jobId: string) => {
    setDemo(null);
    setState((prev) => ({ ...prev, currentJobId: jobId }));
    setView('analysis');
    setInspector(null);
    setPracticeContext(null);
    
    window.scrollTo({ top: 0 });
  };

  const openCurrent = () => {
    if (!activeJob) return;
    setView('analysis');
    setInspector(null);
    setPracticeContext(null);
    
    window.scrollTo({ top: 0 });
  };

  const handleAnalyze = (draft: Job) => {
    if (demo) {
      const nextJob = { ...prepareAnalysisJob(draft), id: demo.job.id };
      const analysis = analyzeJob({ job: nextJob, resumeText: activeResumeText, supplements: demo.supplements });
      setDemo((prev) => prev ? { ...prev, job: nextJob } : prev);
      setDemoDraft(null);
      setView('analysis');
      setInspector(null);
      setPracticeContext(null);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      showToast(`示例已更新：${analysis.evaluation.headline}`);
      return;
    }
    const existing = state.jobs.find((job) => job.id === draft.id);
    const rawChanged = existing ? existing.rawText !== draft.rawText : true;
    const nextJob: Job =
      !existing || rawChanged
        ? { ...prepareAnalysisJob(draft), needsReverify: false }
        : {
            ...existing,
            name: draft.name,
            link: draft.link,
            rawText: draft.rawText,
            isSample: draft.isSample ?? existing.isSample,
            needsReverify: false,
          };
    const analysis = analyzeJob({
      job: nextJob,
      resumeText: activeResumeText,
      supplements: loadSessionSupplements(nextJob, activeResumeText),
    });
    const lostManual =
      existing && rawChanged ? existing.items.filter((item) => item.manual).length : 0;

    setState((prev) => {
      const exists = prev.jobs.some((job) => job.id === nextJob.id);
      return {
        ...prev,
        jobs: exists
          ? prev.jobs.map((job) => (job.id === nextJob.id ? nextJob : job))
          : [nextJob, ...prev.jobs],
        currentJobId: nextJob.id,
      };
    });
    setDraft((prev) => prev && prev.job.id === draft.id ? null : prev);
    setView('analysis');
    setInspector(null);
    setPracticeContext(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });

    if (nextJob.extraction === 'failed') {
      showToast('岗位已保存，但提取失败；可在分析页重试或手动补充。');
    } else if (lostManual > 0) {
      showToast(`JD 原文已更新并重新提取；${lostManual} 项旧的手动更正未保留。`);
    } else {
      showToast(`分析完成：${analysis.evaluation.headline}`);
    }
  };

  const updateActiveJob = (jobId: string, update: (job: Job) => Job) => {
    if (demo) {
      setDemo((prev) => prev && prev.job.id === jobId ? { ...prev, job: update(prev.job) } : prev);
      return;
    }
    setState((prev) => ({
      ...prev,
      jobs: prev.jobs.map((job) => job.id === jobId ? update(job) : job),
    }));
  };

  const handleUpdateItem = (jobId: string, itemId: string, patch: Partial<ExtractedItem>) => {
    updateActiveJob(jobId, (job) => ({
      ...job,
      items: job.items.map((item) => item.id === itemId ? { ...item, ...patch } : item),
    }));
  };

  const handleAddItem = (jobId: string, item: ExtractedItem) => {
    updateActiveJob(jobId, (job) => ({ ...job, items: [...job.items, item] }));
  };

  const handleDeleteItem = (jobId: string, itemId: string) => {
    updateActiveJob(jobId, (job) => ({ ...job, items: job.items.filter((item) => item.id !== itemId) }));
    showToast('已删除该项。');
  };

  const handleReextract = (jobId: string, mode: 'keep' | 'overwrite') => {
    const job = activeJobs.find((entry) => entry.id === jobId);
    if (!job) return;
    const prepared = prepareAnalysisJob(job);
    if (prepared.extraction !== 'ok') {
      updateActiveJob(jobId, (entry) => ({
        ...entry,
        extraction: 'failed',
        extractionError: prepared.extractionError,
        needsReverify: false,
      }));
      showToast('重新提取失败，原文和已有字段已保留。');
      return;
    }
    const manualItems = job.items.filter((item) => item.manual);
    const items = mode === 'keep' ? [...manualItems, ...prepared.items] : prepared.items;
    updateActiveJob(jobId, (entry) => ({
      ...entry,
      items,
      extraction: 'ok',
      extractionError: undefined,
      needsReverify: false,
    }));
    showToast(
      mode === 'keep' && manualItems.length > 0
        ? `已重新提取，保留 ${manualItems.length} 项手动修改。`
        : '已重新提取全部字段。',
    );
  };

  const handleFavorite = (jobId: string) => {
    if (demo) {
      setDemo((prev) => prev && prev.job.id === jobId && !prev.favorite
        ? { ...prev, favorite: { note: '', savedAt: new Date().toISOString() } }
        : prev);
      showToast('已收藏示例岗位；示例收藏不会影响你的真实收藏。');
      return;
    }
    setState((prev) => {
      if (prev.favorites[jobId]) return prev;
      return {
        ...prev,
        favorites: {
          ...prev.favorites,
          [jobId]: { note: '', savedAt: new Date().toISOString() },
        },
      };
    });
    showToast('已收藏岗位；现在可以查看练习推荐。');
  };

  const handleUnfavorite = (jobId: string) => {
    if (demo) {
      setDemo((prev) => {
        if (!prev || prev.job.id !== jobId) return prev;
        const next = { ...prev };
        delete next.favorite;
        return next;
      });
      showToast('已取消示例收藏。');
      return;
    }
    setState((prev) => {
      const next = { ...prev.favorites };
      delete next[jobId];
      return { ...prev, favorites: next };
    });
    showToast('已取消收藏，岗位已从收藏列表移除。');
  };

  const handleFavoriteNote = (jobId: string, note: string) => {
    if (demo) {
      setDemo((prev) => prev && prev.job.id === jobId && prev.favorite
        ? { ...prev, favorite: { ...prev.favorite, note } }
        : prev);
      return;
    }
    setState((prev) => {
      const favorite = prev.favorites[jobId];
      if (!favorite) return prev;
      return {
        ...prev,
        favorites: { ...prev.favorites, [jobId]: { ...favorite, note } },
      };
    });
  };

  const handleSupplementSave = (resultId: string, kind: SupplementKind, value: string) => {
    if (!activeJob) return;
    const supplement: ResumeSupplement = { kind, value: value.trim(), updatedAt: new Date().toISOString() };
    if (validateSupplement(kind, supplement.value)) {
      showToast('请检查补充信息格式。');
      return;
    }
    if (demo) {
      setDemo((prev) => prev ? { ...prev, supplements: { ...prev.supplements, [resultId]: supplement } } : prev);
      showToast('已保存示例补充，当前行和统计已重新计算。');
      return;
    }
    const ok = saveSessionSupplement(activeJob, activeResumeText, resultId, supplement);
    if (ok) {
      setSupplementRevision((version) => version + 1);
      showToast('已保存补充信息，当前行和统计已重新计算。');
    } else {
      showToast('浏览器未能保存补充信息，请稍后再试。');
    }
  };

  const handleSupplementDelete = (resultId: string) => {
    if (!activeJob) return;
    if (demo) {
      setDemo((prev) => {
        if (!prev) return prev;
        const supplements = { ...prev.supplements };
        delete supplements[resultId];
        return { ...prev, supplements };
      });
      showToast('已删除示例补充，判断已恢复为示例简历证据。');
      return;
    }
    const ok = saveSessionSupplement(activeJob, activeResumeText, resultId, null);
    if (ok) {
      setSupplementRevision((version) => version + 1);
      showToast('已删除补充信息，判断已恢复为简历证据。');
    } else {
      showToast('浏览器未能删除补充信息，请稍后再试。');
    }
  };

  const handleStartPractice = (resultId: string, practice: PracticeRef) => {
    if (!activeJob || !activeAnalysis) return;
    const selected = practiceForSelection(activeAnalysis, resultId, practice);
    if (!selected) {
      showToast('找不到这项练习，请回到岗位页重新选择。');
      return;
    }
    setPracticeContext({ jobId: activeJob.id, resultId, practice });
    setInspector(null);
    window.scrollTo({ top: 0 });
  };

  const handleGrade = (
    jobId: string,
    questionId: QuestionId,
    outcome: GradeReport['outcome'],
    sql: string,
  ) => {
    const key = practiceKey(jobId, questionId);
    const previous = activePractice[key];
    const status: PracticeRecord['status'] =
      outcome === 'passed' ? 'passed' : previous?.status === 'passed' ? 'passed' : 'attempted';
    const record: PracticeRecord = {
      jobId,
      questionId,
      status,
      attempts: (previous?.attempts ?? 0) + 1,
      lastSql: sql,
      lastOutcome:
        outcome === 'passed'
          ? 'passed'
          : outcome === 'mismatch'
            ? 'mismatch'
            : outcome === 'timeout'
              ? 'timeout'
              : 'error',
      updatedAt: new Date().toISOString(),
    };
    if (demo) {
      setDemo((prev) => prev ? { ...prev, practice: { ...prev.practice, [key]: record } } : prev);
      return;
    }
    setState((prev) => ({
      ...prev,
      practice: { ...prev.practice, [key]: record },
    }));
  };

  const inspectJob = inspector ? activeJobs.find((job) => job.id === inspector.jobId) ?? null : null;
  const practiceJob = practiceContext
    ? activeJobs.find((job) => job.id === practiceContext.jobId) ?? null
    : null;
  const practiceAnalysis =
    practiceContext && activeAnalysis && activeJob?.id === practiceContext.jobId
      ? activeAnalysis
      : null;
  const practiceBound =
    practiceContext && practiceAnalysis
      ? practiceForSelection(practiceAnalysis, practiceContext.resultId, practiceContext.practice)
      : null;
  const practiceQuestion =
    practiceBound?.basis.practice.kind === 'sql'
      ? QUESTIONS[practiceBound.basis.practice.id]
      : null;
  const practiceItem =
    practiceJob && practiceBound
      ? practiceJob.items.find((item) => item.id === practiceBound.basis.itemId)
      : undefined;
  const practiceRecord =
    practiceContext && practiceQuestion
      ? activePractice[practiceKey(practiceContext.jobId, practiceQuestion.id)]
      : undefined;

  if (IS_DEV && adminOpen) {
    return <AdminWorkbench onBack={() => setAdminOpen(false)} />;
  }

  return (
    <div className="app">
      <header className="app-header">
        <button className="brand brand-button" onClick={goHome} aria-label="回到首页">
          <BrandMark />
          <span className="brand-title">JD 匹配与 SQL 自测</span>
        </button>
        <nav className="header-nav" aria-label="主导航">
          {activeJob ? (
            <button className="header-nav-btn" onClick={openCurrent} aria-current={view === 'analysis' ? 'page' : undefined}>
              当前岗位
            </button>
          ) : null}
          <button
            className="header-nav-btn"
            onClick={openFavorites}
            aria-current={view === 'favorites' ? 'page' : undefined}
          >
            <IconFlag size={14} /> 收藏
            <span className="nav-count">{favoritesCount}</span>
          </button>
        </nav>
        <div className="header-right">
          <span className="header-chip">
            <IconLock size={12} /> 本地保存
          </span>
          <span className="header-chip subtle">StudyHack</span>
        </div>
      </header>

      {view === 'landing' ? (
        <LandingView
          savedJob={currentJob}
          draft={draft && hasDraftContent(draft.job) ? draft : null}
          favoritesCount={favoritesCount}
          onPaste={openNewInput}
          onOpenDemo={openDemo}
          onContinue={openCurrent}
          onContinueDraft={continueDraft}
          onOpenFavorites={openFavorites}
          onEditProfile={openResume}
          resumeName={activeResume?.name}
        />
      ) : null}

      {view === 'input' && activeDraft ? (
        <InputView
          key={activeDraft.key}
          draft={activeDraft}
          onBack={backFromInput}
          onDraftChange={updateActiveDraft}
          onDiscard={discardActiveDraft}
          onAnalyze={handleAnalyze}
          onEditResume={openResume}
          resumeName={activeResume?.name}
          showToast={showToast}
        />
      ) : null}

      {view === 'analysis' && activeJob && activeAnalysis && !practiceContext ? (
        <JobView
          key={matchInputKey(activeJob, activeResumeText)}
          analysis={activeAnalysis}
          jobs={activeJobs}
          isDemo={Boolean(demo)}
          favorite={activeFavorites[activeJob.id]}
          practice={activePractice}
          onBack={goHome}
          onSwitchJob={demo ? openCurrent : openJob}
          onNewJob={openNewInput}
          onEditJob={openEditCurrent}
          onEditProfile={openResume}
          resumeName={activeResume?.name}
          onOpenInspector={(itemId, mode) =>
            setInspector({ jobId: activeJob.id, itemId, mode })
          }
          onAddItem={() => setInspector({ jobId: activeJob.id, itemId: null, mode: 'edit', add: true })}
          onFavorite={() => handleFavorite(activeJob.id)}
          onUnfavorite={() => handleUnfavorite(activeJob.id)}
          onFavoriteNote={(note) => handleFavoriteNote(activeJob.id, note)}
          onStartPractice={handleStartPractice}
          onSupplementSave={handleSupplementSave}
          onSupplementDelete={handleSupplementDelete}
        />
      ) : null}

      {view === 'analysis' &&
      practiceContext &&
      practiceJob &&
      practiceAnalysis &&
      practiceBound &&
      practiceBound.basis.practice.kind === 'sql' &&
      practiceQuestion &&
      practiceItem ? (
        <PracticeView
          key={`${practiceJob.id}:${practiceQuestion.id}:${practiceContext.resultId}`}
          job={practiceJob}
          question={practiceQuestion}
          item={practiceItem}
          basis={practiceBound.basis}
          lastRecord={practiceRecord}
          onBack={() => {
            setPracticeContext(null);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onGrade={(questionId, outcome, sql) => handleGrade(practiceJob.id, questionId, outcome, sql)}
          showToast={showToast}
        />
      ) : null}

      {view === 'analysis' &&
      practiceContext &&
      practiceJob &&
      practiceAnalysis &&
      practiceBound &&
      practiceBound.basis.practice.kind === 'scenario' &&
      practiceBound.scenario ? (
        <ScenarioView
          key={`${practiceJob.id}:${practiceBound.scenario.id}:${practiceContext.resultId}`}
          job={practiceJob}
          scenario={practiceBound.scenario}
          basis={practiceBound.basis}
          onBack={() => {
            setPracticeContext(null);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
      ) : null}

      {view === 'favorites' ? (
        <FavoritesView
          jobs={activeJobs}
          favorites={activeFavorites}
          analyses={favoriteAnalyses}
          practice={activePractice}
          onBack={goHome}
          onOpenJob={demo ? openCurrent : openJob}
          onRemoveFavorite={handleUnfavorite}
          onNote={handleFavoriteNote}
          onPaste={openNewInput}
          onEditProfile={openResume}
        />
      ) : null}

      {newInputConfirm && draft ? (
        <Modal
          title="放弃当前草稿并新建？"
          onClose={() => setNewInputConfirm(false)}
          footer={
            <>
              <button className="btn btn-primary" onClick={continueDraft}>
                继续编辑草稿
              </button>
              <button className="btn btn-danger" onClick={startNewInput}>
                放弃草稿并新建
              </button>
            </>
          }
        >
          <p className="modal-text">
            继续新建会放弃当前未提交的「{draft.job.name.trim() || '未命名岗位'}」草稿。你也可以先继续编辑这份草稿。
          </p>
        </Modal>
      ) : null}

      {resumeOpen ? (
        <ResumeDialog current={activeResume} onClose={() => setResumeOpen(false)} onSave={(next) => {
          if (demo) {
            setDemo((prev) => prev ? { ...prev, resume: next } : prev);
            setResumeOpen(false);
            showToast(next ? '示例简历已更新。' : '已清除示例简历。');
            return;
          }
          const saved = saveResume(next);
          setResume(next);
          setResumeOpen(false);
          showToast(!saved ? '浏览器未能保存简历文字，刷新后请重新确认。' : next ? '已确认简历，岗位证据已更新。' : '已清除简历。');
        }} />
      ) : null}

      {inspector && inspectJob && view === 'analysis' && !practiceContext ? (
        <Inspector
          key={`${inspectJob.id}:${inspector.itemId ?? 'raw'}:${inspector.mode}:${inspector.add ? 'add' : 'view'}`}
          job={inspectJob}
          itemId={inspector.itemId}
          initialMode={inspector.mode}
          startAdding={inspector.add}
          onClose={() => setInspector(null)}
          onUpdateItem={handleUpdateItem}
          onAddItem={handleAddItem}
          onDeleteItem={handleDeleteItem}
          onReextract={handleReextract}
          onEditRaw={() => {
            setInspector(null);
            openEditCurrent();
          }}
          showToast={showToast}
        />
      ) : null}

      {IS_DEV ? (
        <button className="dev-admin-fab" onClick={() => setAdminOpen(true)} type="button">
          题库工作台
        </button>
      ) : null}

      {toast ? (
        <div className="toast" role="status" key={toast.id}>
          {toast.message}
        </div>
      ) : null}
    </div>
  );
}
