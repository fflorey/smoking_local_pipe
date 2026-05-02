import { FormEvent, MouseEvent, useEffect, useRef, useState } from "react";
import {
  addActivityChecklistItem,
  applyOpportunityImport,
  createActivity,
  createOpportunity,
  deleteActivity,
  deleteActivityChecklistItem,
  deleteOpportunity,
  getActivities,
  getOpportunitiesExportUrl,
  getStages,
  getState,
  moveOpportunity,
  previewOpportunityImport,
  saveState,
  updateActivity,
  updateActivityChecklistItem,
  updateOpportunity,
} from "./api";
import type { Activity, AppUser, Opportunity, OpportunityImportPreview, Stage } from "./types";

type OpportunityForm = {
  title: string;
  customerCompany: string;
  ownerUserId: string;
  value: string;
  estimatedCloseDate: string;
  currency: "EUR";
  probability: "20" | "40" | "60" | "80" | "99";
};

type ActivityForm = {
  title: string;
  type: string;
  assigneeUserId: string;
  dueDate: string;
  description: string;
};

type ViewMode = "opportunities" | "activities";
type OpportunityOverlayMode = "new" | "edit";
type ActivityOverlayMode = "new" | "edit";
type ThemeMode = "blue-light" | "warm-light" | "warm-dark";

function getPreferredSelectableUserId(users: AppUser[]): string {
  return users[0]?.id ?? "";
}

const initialOpportunityForm: OpportunityForm = {
  title: "",
  customerCompany: "",
  ownerUserId: "",
  value: "",
  estimatedCloseDate: "",
  currency: "EUR",
  probability: "20",
};

const initialActivityForm: ActivityForm = {
  title: "",
  type: "call",
  assigneeUserId: "",
  dueDate: "",
  description: "",
};

const heroMarkUrl = `${import.meta.env.BASE_URL}icon_smoking_local_pipe_round.png?v=20260405-3`;
const opportunitiesExportUrl = getOpportunitiesExportUrl();
const themeStorageKey = "smoking-local-pipe-theme";
const defaultThemeMode: ThemeMode = "blue-light";
const themes: { id: ThemeMode; label: string }[] = [
  { id: "blue-light", label: "Blue Light" },
  { id: "warm-light", label: "Warm Light" },
  { id: "warm-dark", label: "Warm Dark" },
];

function normalizeThemeMode(value: string | null): ThemeMode {
  if (value === "light") {
    return "warm-light";
  }
  if (value === "dark") {
    return "warm-dark";
  }
  if (value === "blue-light" || value === "warm-light" || value === "warm-dark") {
    return value;
  }
  return defaultThemeMode;
}

function getInitialThemeMode(): ThemeMode {
  if (typeof window === "undefined") {
    return defaultThemeMode;
  }
  return normalizeThemeMode(window.localStorage.getItem(themeStorageKey));
}

export function App() {
  const [activeView, setActiveView] = useState<ViewMode>("opportunities");
  const [themeMode, setThemeMode] = useState<ThemeMode>(getInitialThemeMode);
  const [opportunityOverlayMode, setOpportunityOverlayMode] = useState<OpportunityOverlayMode | null>(null);
  const [activityOverlayMode, setActivityOverlayMode] = useState<ActivityOverlayMode | null>(null);
  const [editingOpportunityId, setEditingOpportunityId] = useState<string | null>(null);
  const [editingActivityId, setEditingActivityId] = useState<string | null>(null);
  const [isOverviewOpen, setIsOverviewOpen] = useState(false);
  const [importPreview, setImportPreview] = useState<OpportunityImportPreview | null>(null);
  const [importFileName, setImportFileName] = useState<string | null>(null);
  const [selectedOverviewOwner, setSelectedOverviewOwner] = useState<string>("all");
  const [weightedCutoffDays, setWeightedCutoffDays] = useState<number>(365);
  const [pipelineStages, setPipelineStages] = useState<Stage[]>([]);
  const [activityStages, setActivityStages] = useState<Stage[]>([]);
  const [users, setUsers] = useState<AppUser[]>([]);
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [selectedOpportunityId, setSelectedOpportunityId] = useState<string | null>(null);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [checklistDrafts, setChecklistDrafts] = useState<Record<string, string>>({});
  const [expandedOpportunityIds, setExpandedOpportunityIds] = useState<string[]>([]);
  const [opportunityForm, setOpportunityForm] = useState<OpportunityForm>(initialOpportunityForm);
  const [activityForm, setActivityForm] = useState<ActivityForm>(initialActivityForm);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const importFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    void refreshAll();
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = themeMode;
    window.localStorage.setItem(themeStorageKey, themeMode);
  }, [themeMode]);

  useEffect(() => {
    if (!selectedOpportunityId) {
      setActivities([]);
      return;
    }

    void refreshActivities(selectedOpportunityId);
  }, [selectedOpportunityId]);

  useEffect(() => {
    if (users.length === 0) {
      return;
    }

    const preferredUserId = getPreferredSelectableUserId(users);

    setOpportunityForm((current) => ({
      ...current,
      ownerUserId: users.some((user) => user.id === current.ownerUserId) ? current.ownerUserId : preferredUserId,
    }));

    setActivityForm((current) => ({
      ...current,
      assigneeUserId: users.some((user) => user.id === current.assigneeUserId) ? current.assigneeUserId : preferredUserId,
    }));
  }, [users]);

  useEffect(() => {
    if (!opportunityOverlayMode && !isOverviewOpen && !activityOverlayMode && !importPreview) {
      return;
    }

    function handleWindowKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape" && !busy) {
        closeOpportunityOverlay();
        setIsOverviewOpen(false);
        closeActivityOverlay();
        closeImportPreview();
      }
    }

    window.addEventListener("keydown", handleWindowKeyDown);
    return () => window.removeEventListener("keydown", handleWindowKeyDown);
  }, [opportunityOverlayMode, isOverviewOpen, activityOverlayMode, importPreview, busy]);

  function handleRequestError(requestError: unknown) {
    setError(getErrorMessage(requestError));
  }

  async function refreshAll() {
    setLoading(true);
    setError(null);

    try {
      const [pipeline, activity, state] = await Promise.all([
        getStages("pipeline"),
        getStages("activity"),
        getState(),
      ]);

      const nextSelectedOpportunityId = selectedOpportunityId ?? state.opportunities[0]?.id ?? null;

      setPipelineStages(pipeline);
      setActivityStages(activity);
      setUsers(state.users);
      setOpportunities(state.opportunities);
      setLastSavedAt(state.meta.lastSavedAt);
      setSelectedOpportunityId(nextSelectedOpportunityId);

      if (nextSelectedOpportunityId) {
        const nextActivities = await getActivities(nextSelectedOpportunityId);
        setActivities(nextActivities);
      } else {
        setActivities([]);
      }
    } catch (requestError) {
      handleRequestError(requestError);
    } finally {
      setLoading(false);
    }
  }

  async function refreshActivities(opportunityId: string) {
    try {
      const nextActivities = await getActivities(opportunityId);
      setActivities(nextActivities);
    } catch (requestError) {
      handleRequestError(requestError);
    }
  }

  async function persistState() {
    const result = await saveState();
    setLastSavedAt(result.savedAt);
  }

  async function handleImportFileChange(event: FormEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    if (!file) {
      return;
    }

    setBusy(true);
    setError(null);

    try {
      const csv = await file.text();
      const preview = await previewOpportunityImport(csv);
      setImportPreview(preview);
      setImportFileName(file.name);
    } catch (requestError) {
      handleRequestError(requestError);
    } finally {
      setBusy(false);
      event.currentTarget.value = "";
    }
  }

  async function handleApplyImport() {
    if (!importPreview || importPreview.newRows.length === 0 || busy) {
      return;
    }

    setBusy(true);
    setError(null);

    try {
      const result = await applyOpportunityImport(importPreview.newRows.map((row) => row.input));
      setOpportunities((current) => [...current, ...result.created]);
      if (!selectedOpportunityId && result.created[0]) {
        setSelectedOpportunityId(result.created[0].id);
      }
      await persistState();
      closeImportPreview(true);
    } catch (requestError) {
      handleRequestError(requestError);
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmitOpportunity(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);

    try {
      if (opportunityOverlayMode === "edit" && editingOpportunityId) {
        const updated = await updateOpportunity(editingOpportunityId, {
          ownerUserId: opportunityForm.ownerUserId,
          value: Number(opportunityForm.value),
          estimatedCloseDate: opportunityForm.estimatedCloseDate,
          currency: opportunityForm.currency,
          probability: Number(opportunityForm.probability) as 20 | 40 | 60 | 80 | 99,
        });

        setOpportunities((current) => current.map((item) => (item.id === updated.id ? updated : item)));
        await persistState();
        closeOpportunityOverlay(true);
      } else {
        const created = await createOpportunity({
          title: opportunityForm.title,
          customerCompany: opportunityForm.customerCompany,
          ownerUserId: opportunityForm.ownerUserId,
          value: Number(opportunityForm.value),
          estimatedCloseDate: opportunityForm.estimatedCloseDate,
          currency: opportunityForm.currency,
          probability: Number(opportunityForm.probability) as 20 | 40 | 60 | 80 | 99,
        });

        setOpportunities((current) => [...current, created]);
        setSelectedOpportunityId(created.id);
        await persistState();
        setActiveView("activities");
        closeOpportunityOverlay(true);
        resetOpportunityForm();
      }
    } catch (requestError) {
      handleRequestError(requestError);
    } finally {
      setBusy(false);
    }
  }

  async function handleMoveOpportunity(opportunityId: string, stageId: string) {
    setBusy(true);
    setError(null);

    try {
      const updated = await moveOpportunity(opportunityId, stageId);
      setOpportunities((current) => current.map((item) => (item.id === updated.id ? updated : item)));
      await persistState();
    } catch (requestError) {
      handleRequestError(requestError);
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateActivity(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedOpportunityId) {
      return;
    }

    setBusy(true);
    setError(null);

    try {
      if (activityOverlayMode === "edit" && editingActivityId) {
        const updated = await updateActivity(selectedOpportunityId, editingActivityId, {
          title: activityForm.title,
          type: activityForm.type,
          assigneeUserId: activityForm.assigneeUserId,
          dueDate: toOptionalDateTime(activityForm.dueDate),
          description: activityForm.description,
        });
        setActivities((current) => current.map((item) => (item.id === updated.id ? updated : item)));
        await persistState();
        closeActivityOverlay(true);
      } else {
        const created = await createActivity(selectedOpportunityId, {
          ...activityForm,
          dueDate: toOptionalDateTime(activityForm.dueDate),
        });
        setActivities((current) => [...current, created]);
        await persistState();
        resetActivityForm();
        closeActivityOverlay(true);
      }
    } catch (requestError) {
      handleRequestError(requestError);
    } finally {
      setBusy(false);
    }
  }

  async function handleMoveActivity(activityId: string, status: string) {
    if (!selectedOpportunityId) {
      return;
    }

    setBusy(true);
    setError(null);

    try {
      const updated = await updateActivity(selectedOpportunityId, activityId, { status });
      setActivities((current) => current.map((item) => (item.id === updated.id ? updated : item)));
      await persistState();
    } catch (requestError) {
      handleRequestError(requestError);
    } finally {
      setBusy(false);
    }
  }

  async function handleAddChecklistItem(activityId: string) {
    if (!selectedOpportunityId || busy) {
      return;
    }

    const label = checklistDrafts[activityId]?.trim() ?? "";
    if (!label) {
      return;
    }

    setBusy(true);
    setError(null);

    try {
      const updated = await addActivityChecklistItem(selectedOpportunityId, activityId, { label });
      setActivities((current) => current.map((item) => (item.id === updated.id ? updated : item)));
      setChecklistDrafts((current) => ({ ...current, [activityId]: "" }));
      await persistState();
    } catch (requestError) {
      handleRequestError(requestError);
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleChecklistItem(activityId: string, itemId: string, done: boolean) {
    if (!selectedOpportunityId || busy) {
      return;
    }

    setBusy(true);
    setError(null);

    try {
      const updated = await updateActivityChecklistItem(selectedOpportunityId, activityId, itemId, { done });
      setActivities((current) => current.map((item) => (item.id === updated.id ? updated : item)));
      await persistState();
    } catch (requestError) {
      handleRequestError(requestError);
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteChecklistItem(activityId: string, itemId: string) {
    if (!selectedOpportunityId || busy) {
      return;
    }

    setBusy(true);
    setError(null);

    try {
      const updated = await deleteActivityChecklistItem(selectedOpportunityId, activityId, itemId);
      setActivities((current) => current.map((item) => (item.id === updated.id ? updated : item)));
      await persistState();
    } catch (requestError) {
      handleRequestError(requestError);
    } finally {
      setBusy(false);
    }
  }

  async function handleChangeView(nextView: ViewMode) {
    if (activeView === nextView) {
      return;
    }

    setBusy(true);
    setError(null);

    try {
      await persistState();
      setActiveView(nextView);
    } catch (requestError) {
      handleRequestError(requestError);
    } finally {
      setBusy(false);
    }
  }

  const selectedOpportunity =
    opportunities.find((opportunity) => opportunity.id === selectedOpportunityId) ?? null;
  const weightedStageIds = new Set(["plan-bid", "propose", "client-decides", "negotiate-sign"]);
  const weightedCutoffDate = addDays(startOfToday(), weightedCutoffDays);
  const ownerFilteredOpportunities =
    selectedOverviewOwner === "all"
      ? opportunities
      : opportunities.filter((opportunity) => opportunity.ownerUserId === selectedOverviewOwner);
  const overviewOpportunities = ownerFilteredOpportunities.filter((opportunity) =>
    isOnOrBeforeDay(opportunity.estimatedCloseDate, weightedCutoffDate),
  );
  const weightedOverviewOpportunities = overviewOpportunities.filter((opportunity) =>
    weightedStageIds.has(opportunity.stage),
  );
  const unweightedPipelineValue = overviewOpportunities.reduce((sum, opportunity) => sum + opportunity.value, 0);
  const weightedPipelineValue = weightedOverviewOpportunities.reduce(
    (sum, opportunity) => sum + opportunity.value * (opportunity.probability / 100),
    0,
  );
  const pipelineStageTotals = pipelineStages.map((stage) => ({
    stage,
    unweighted: overviewOpportunities
      .filter((opportunity) => opportunity.stage === stage.id)
      .reduce((sum, opportunity) => sum + opportunity.value, 0),
    weighted: weightedOverviewOpportunities
      .filter((opportunity) => opportunity.stage === stage.id)
      .reduce((sum, opportunity) => sum + opportunity.value * (opportunity.probability / 100), 0),
  }));

  function resetOpportunityForm() {
    setOpportunityForm({
      ...initialOpportunityForm,
      ownerUserId: getPreferredSelectableUserId(users),
    });
  }

  function openNewOpportunityOverlay() {
    resetOpportunityForm();
    setEditingOpportunityId(null);
    setOpportunityOverlayMode("new");
  }

  function openEditOpportunityOverlay(opportunity: Opportunity) {
    setOpportunityForm({
      title: opportunity.title,
      customerCompany: opportunity.customerCompany,
      ownerUserId: opportunity.ownerUserId,
      value: String(opportunity.value),
      estimatedCloseDate: opportunity.estimatedCloseDate,
      currency: opportunity.currency,
      probability: String(opportunity.probability) as OpportunityForm["probability"],
    });
    setEditingOpportunityId(opportunity.id);
    setOpportunityOverlayMode("edit");
  }

  function closeOpportunityOverlay(force = false) {
    if (busy && !force) {
      return;
    }

    setOpportunityOverlayMode(null);
    setEditingOpportunityId(null);
  }

  function handleOverlayBackdropClick(event: MouseEvent<HTMLDivElement>) {
    if (event.target === event.currentTarget) {
      closeOpportunityOverlay();
    }
  }

  async function handleDeleteOpportunity() {
    if (!editingOpportunityId || busy) {
      return;
    }

    const currentId = editingOpportunityId;
    const confirmed = window.confirm("Delete this opportunity and all related activities?");
    if (!confirmed) {
      return;
    }

    setBusy(true);
    setError(null);

    try {
      await deleteOpportunity(currentId);
      const remaining = opportunities.filter((item) => item.id !== currentId);
      setOpportunities(remaining);
      if (selectedOpportunityId === currentId) {
        setSelectedOpportunityId(remaining[0]?.id ?? null);
      }
      await persistState();
      closeOpportunityOverlay(true);
    } catch (requestError) {
      handleRequestError(requestError);
    } finally {
      setBusy(false);
    }
  }

  function closeOverviewOverlay(force = false) {
    if (busy && !force) {
      return;
    }

    setIsOverviewOpen(false);
  }

  function closeImportPreview(force = false) {
    if (busy && !force) {
      return;
    }

    setImportPreview(null);
    setImportFileName(null);
  }

  function handleImportPreviewBackdropClick(event: MouseEvent<HTMLDivElement>) {
    if (event.target === event.currentTarget) {
      closeImportPreview();
    }
  }

  function handleOverviewBackdropClick(event: MouseEvent<HTMLDivElement>) {
    if (event.target === event.currentTarget) {
      closeOverviewOverlay();
    }
  }

  function resetActivityForm() {
    setActivityForm({
      ...initialActivityForm,
      assigneeUserId: getPreferredSelectableUserId(users),
    });
  }

  function openNewActivityOverlay() {
    resetActivityForm();
    setEditingActivityId(null);
    setActivityOverlayMode("new");
  }

  function openEditActivityOverlay(activity: Activity) {
    setActivityForm({
      title: activity.title,
      type: activity.type,
      assigneeUserId: activity.assigneeUserId,
      dueDate: toDateInputValue(activity.dueDate),
      description: activity.description,
    });
    setEditingActivityId(activity.id);
    setActivityOverlayMode("edit");
  }

  function closeActivityOverlay(force = false) {
    if (busy && !force) {
      return;
    }

    setActivityOverlayMode(null);
    setEditingActivityId(null);
  }

  function handleActivityOverlayBackdropClick(event: MouseEvent<HTMLDivElement>) {
    if (event.target === event.currentTarget) {
      closeActivityOverlay();
    }
  }

  async function handleDeleteActivity() {
    if (!selectedOpportunityId || !editingActivityId || busy) {
      return;
    }

    const currentId = editingActivityId;
    const confirmed = window.confirm("Delete this activity?");
    if (!confirmed) {
      return;
    }

    setBusy(true);
    setError(null);

    try {
      await deleteActivity(selectedOpportunityId, currentId);
      setActivities((current) => current.filter((item) => item.id !== currentId));
      await persistState();
      closeActivityOverlay(true);
    } catch (requestError) {
      handleRequestError(requestError);
    } finally {
      setBusy(false);
    }
  }

  function toggleOpportunityDetails(opportunityId: string) {
    setExpandedOpportunityIds((current) =>
      current.includes(opportunityId)
        ? current.filter((id) => id !== opportunityId)
        : [...current, opportunityId],
    );
  }

  return (
    <div className="shell">
      <header className="hero">
        <div className="hero-main">
          <div>
            <p className="eyebrow">Extraodinary tools for a brilliant MM</p>
            <h1>Smoking Local Pipe</h1>
            <p className="hero-meta-line">
              {loading
                ? "Loading"
                : `API Connected · View: ${activeView === "opportunities" ? "Opportunity Board" : "Activity Board"} · Selected: ${selectedOpportunity?.title ?? "None"} · Last saved: ${formatDate(lastSavedAt)}`}
            </p>
            {error ? <p className="hero-error-line">{error}</p> : null}
          </div>
          <div className="hero-mark-button" aria-hidden="true">
            <img className="hero-mark" src={heroMarkUrl} alt="Smoking Local Pipe mark" />
          </div>
        </div>

      </header>

      <nav className="view-nav" aria-label="Board views">
        <div className="view-nav-group">
          <button
            type="button"
            className={`view-tab ${activeView === "opportunities" ? "view-tab-active" : ""}`}
            onClick={() => void handleChangeView("opportunities")}
          >
            Opportunity Board
          </button>
          <button
            type="button"
            className={`view-tab ${activeView === "activities" ? "view-tab-active" : ""}`}
            onClick={() => void handleChangeView("activities")}
          >
            Activity Board
          </button>
        </div>
        <div className="theme-toggle" aria-label="Global controls">
          <label className="theme-select-label" htmlFor="theme-select">
            Theme
          </label>
          <select
            id="theme-select"
            className="theme-select"
            value={themeMode}
            onChange={(event) => setThemeMode(normalizeThemeMode(event.target.value))}
          >
            {themes.map((theme) => (
              <option key={theme.id} value={theme.id}>
                {theme.label}
              </option>
            ))}
          </select>
        </div>
      </nav>

      {activeView === "opportunities" ? (
        <main className="layout layout-opportunities">
          <section className="panel panel-full">
            <div className="panel-header">
              <div className="panel-header-title">
                <div>
                  <p className="panel-kicker">Pipeline</p>
                  <h2>Opportunity board</h2>
                </div>
                <button
                  type="button"
                  className="secondary-action secondary-action-inline"
                  onClick={openNewOpportunityOverlay}
                  aria-label="Create new opportunity"
                >
                  New Opportunity
                </button>
                <button
                  type="button"
                  className="secondary-action secondary-action-inline"
                  onClick={() => setIsOverviewOpen(true)}
                >
                  Pipeline View
                </button>
                <button
                  type="button"
                  className="secondary-action secondary-action-inline"
                  onClick={() => importFileInputRef.current?.click()}
                  disabled={busy}
                >
                  Import CSV
                </button>
                <input
                  ref={importFileInputRef}
                  type="file"
                  accept=".csv,text/csv"
                  className="visually-hidden"
                  onChange={(event) => void handleImportFileChange(event)}
                />
                <a
                  className="secondary-action secondary-action-inline secondary-action-link"
                  href={opportunitiesExportUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  Export CSV
                </a>
              </div>
            </div>

            <div className="board-scroller">
              <div className="board board-pipeline">
                {pipelineStages.map((stage) => (
                  <article key={stage.id} className="column column-pipeline">
                    <div className="column-header">
                      <h3>{stage.name}</h3>
                      <span>{opportunities.filter((item) => item.stage === stage.id).length}</span>
                    </div>

                    <div className="column-body">
                      {opportunities
                        .filter((item) => item.stage === stage.id)
                        .map((opportunity) => (
                          <div
                            key={opportunity.id}
                            className={`card-shell ${selectedOpportunityId === opportunity.id ? "card-shell-active" : ""}`}
                          >
                            <div
                              className="card"
                              onClick={() => setSelectedOpportunityId(opportunity.id)}
                              onKeyDown={(event) => {
                                if (event.key === "Enter" || event.key === " ") {
                                  event.preventDefault();
                                  setSelectedOpportunityId(opportunity.id);
                                }
                              }}
                              role="button"
                              tabIndex={0}
                            >
                              <button
                                type="button"
                                className="edit-icon-button edit-icon-button-opportunity"
                                aria-label={`Edit ${opportunity.title}`}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  openEditOpportunityOverlay(opportunity);
                                }}
                              >
                                ✎
                              </button>
                              <div className="card-title-row">
                                <strong className="card-title">{opportunity.title}</strong>
                              </div>
                              <strong className="card-client">{opportunity.customerCompany}</strong>
                              <button
                                type="button"
                                className="details-toggle"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  toggleOpportunityDetails(opportunity.id);
                                }}
                                aria-expanded={expandedOpportunityIds.includes(opportunity.id)}
                              >
                                {expandedOpportunityIds.includes(opportunity.id) ? "Hide details" : "Show details"}
                              </button>
                              {expandedOpportunityIds.includes(opportunity.id) ? (
                                <table className="card-meta-table" aria-label="Opportunity details">
                                  <tbody>
                                    <tr>
                                      <td>Value</td>
                                      <td>{currency(opportunity.value, opportunity.currency)}</td>
                                    </tr>
                                    <tr>
                                      <td>ECD</td>
                                      <td className="card-meta-date">{formatShortDate(opportunity.estimatedCloseDate)}</td>
                                    </tr>
                                    <tr>
                                      <td>Prob.</td>
                                      <td>{opportunity.probability}%</td>
                                    </tr>
                                    <tr>
                                      <td>Owner</td>
                                      <td>{opportunity.owner}</td>
                                    </tr>
                                  </tbody>
                                </table>
                              ) : null}
                            </div>

                            <label className="move-control">
                              <span>Move to</span>
                              <select
                                value={opportunity.stage}
                                onChange={(event) =>
                                  void handleMoveOpportunity(opportunity.id, event.target.value)
                                }
                              >
                                {pipelineStages.map((option) => (
                                  <option key={option.id} value={option.id}>
                                    {option.name}
                                  </option>
                                ))}
                              </select>
                            </label>

                            <button
                              type="button"
                              className="secondary-action"
                              onClick={() => void (async () => {
                                setSelectedOpportunityId(opportunity.id);
                                await handleChangeView("activities");
                              })()}
                            >
                              Open Activity Board
                            </button>
                          </div>
                        ))}
                    </div>
                  </article>
                ))}
              </div>
            </div>
          </section>

        </main>
      ) : (
        <main className="layout">
          <section className="panel panel-full">
            <div className="panel-header">
              <div>
                <p className="panel-kicker">Context</p>
                <h2>Selected opportunity</h2>
              </div>
            </div>

            <div className="stack">
              <select
                value={selectedOpportunityId ?? ""}
                onChange={(event) => setSelectedOpportunityId(event.target.value || null)}
              >
                <option value="" disabled>
                  Select opportunity
                </option>
                {opportunities.map((opportunity) => (
                  <option key={opportunity.id} value={opportunity.id}>
                    {opportunity.title} · {opportunity.customerCompany}
                  </option>
                ))}
              </select>

              {selectedOpportunity ? (
                <div className="summary-grid">
                  <span className="meta">Stage: {getStageName(pipelineStages, selectedOpportunity.stage)}</span>
                  <span className="meta">Owner: {selectedOpportunity.owner}</span>
                  <span className="meta">
                    Value: {currency(selectedOpportunity.value, selectedOpportunity.currency)}
                  </span>
                  <span className="meta">
                    ECD: {formatShortDate(selectedOpportunity.estimatedCloseDate)}
                  </span>
                  <span className="meta">Probability: {selectedOpportunity.probability}%</span>
                </div>
              ) : (
                <span className="meta">No opportunity selected</span>
              )}
            </div>
          </section>

          <section className="panel panel-full">
            <div className="panel-header">
              <div className="panel-header-title">
                <div>
                  <p className="panel-kicker">Activity Board</p>
                  <h2>{selectedOpportunity?.title ?? "Select an opportunity"}</h2>
                </div>
                <button
                  type="button"
                  className="secondary-action secondary-action-inline"
                  onClick={openNewActivityOverlay}
                  disabled={!selectedOpportunityId}
                >
                  New Activity
                </button>
              </div>
            </div>

            <div className="board-scroller">
              <div className="activity-grid">
                {activityStages.map((stage) => (
                  <article key={stage.id} className="column column-activity">
                    <div className="column-header">
                      <h3>{stage.name}</h3>
                      <span>{activities.filter((item) => item.status === stage.id).length}</span>
                    </div>

                    <div className="column-body">
                      {activities
                        .filter((item) => item.status === stage.id)
                        .map((activity) => (
                          <div key={activity.id} className="activity-card">
                          <div className="card-title-row">
                            <strong className="card-title">{activity.title}</strong>
                            <button
                              type="button"
                              className="edit-icon-button"
                              aria-label={`Edit ${activity.title}`}
                              onClick={() => openEditActivityOverlay(activity)}
                            >
                              ✎
                            </button>
                          </div>
                          <table className="card-meta-table activity-meta-table" aria-label="Activity details">
                            <tbody>
                              <tr>
                                <td>Type</td>
                                <td>{activity.type}</td>
                              </tr>
                              {activity.description ? (
                                <tr>
                                  <td>Description</td>
                                  <td className="activity-description">{activity.description}</td>
                                </tr>
                              ) : null}
                              <tr>
                                <td>Assignee</td>
                                <td>{activity.assignee}</td>
                              </tr>
                              {activity.dueDate ? (
                                <tr>
                                  <td>Due Date</td>
                                  <td>{formatShortDate(activity.dueDate)}</td>
                                </tr>
                              ) : null}
                            </tbody>
                          </table>
                          <div className="checklist-block">
                            <div className="checklist-header">
                              <span>Checklist</span>
                              <span>{activity.checklist.filter((item) => item.done).length}/{activity.checklist.length}</span>
                            </div>
                            {activity.checklist.length > 0 ? (
                              <ul className="checklist-list">
                                {activity.checklist.map((item) => (
                                  <li key={item.id} className="checklist-item">
                                    <label className={`checklist-toggle ${item.done ? "checklist-toggle-done" : ""}`}>
                                      <input
                                        type="checkbox"
                                        checked={item.done}
                                        onChange={(event) =>
                                          void handleToggleChecklistItem(activity.id, item.id, event.target.checked)
                                        }
                                        disabled={busy}
                                      />
                                      <span>{item.label}</span>
                                    </label>
                                    <button
                                      type="button"
                                      className="checklist-delete"
                                      onClick={() => void handleDeleteChecklistItem(activity.id, item.id)}
                                      disabled={busy}
                                      aria-label={`Delete ${item.label}`}
                                    >
                                      ×
                                    </button>
                                  </li>
                                ))}
                              </ul>
                            ) : (
                              <p className="checklist-empty">No checklist items yet</p>
                            )}
                            <form
                              className="checklist-form"
                              onSubmit={(event) => {
                                event.preventDefault();
                                void handleAddChecklistItem(activity.id);
                              }}
                            >
                              <input
                                value={checklistDrafts[activity.id] ?? ""}
                                onChange={(event) =>
                                  setChecklistDrafts((current) => ({ ...current, [activity.id]: event.target.value }))
                                }
                                placeholder="Add checklist item"
                                disabled={busy}
                              />
                              <button
                                type="submit"
                                className="checklist-add"
                                disabled={busy || !(checklistDrafts[activity.id]?.trim())}
                              >
                                Add
                              </button>
                            </form>
                          </div>
                          <label className="move-control move-control-activity">
                            <span>Move to</span>
                            <select
                              value={activity.status}
                              onChange={(event) =>
                                void handleMoveActivity(activity.id, event.target.value)
                              }
                            >
                              {activityStages.map((option) => (
                                <option key={option.id} value={option.id}>
                                  {option.name}
                                </option>
                              ))}
                            </select>
                          </label>
                          </div>
                        ))}
                    </div>
                  </article>
                ))}
              </div>
            </div>
          </section>

        </main>
      )}

      {opportunityOverlayMode ? (
        <div className="overlay-backdrop" onClick={handleOverlayBackdropClick}>
          <section
            className="overlay-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="opportunity-overlay-title"
          >
            <div className="overlay-header">
              <div>
                <p className="panel-kicker">{opportunityOverlayMode === "edit" ? "Edit" : "Create"}</p>
                <h2 id="opportunity-overlay-title">
                  {opportunityOverlayMode === "edit" ? "Edit opportunity" : "New opportunity"}
                </h2>
              </div>
              <button
                type="button"
                className="overlay-close"
                onClick={() => closeOpportunityOverlay()}
                aria-label="Close opportunity overlay"
                disabled={busy}
              >
                ×
              </button>
            </div>

            <form className="stack" onSubmit={handleSubmitOpportunity}>
              <input
                placeholder="Opportunity title"
                value={opportunityForm.title}
                onChange={(event) =>
                  setOpportunityForm((current) => ({ ...current, title: event.target.value }))
                }
                disabled={opportunityOverlayMode === "edit"}
              />
              <input
                placeholder="Customer company"
                value={opportunityForm.customerCompany}
                onChange={(event) =>
                  setOpportunityForm((current) => ({
                    ...current,
                    customerCompany: event.target.value,
                  }))
                }
                disabled={opportunityOverlayMode === "edit"}
              />
              <table className="overlay-form-table" aria-label="New opportunity details">
                <tbody>
                  <tr>
                    <td>Owner</td>
                    <td>
                      <select
                        value={opportunityForm.ownerUserId}
                        onChange={(event) =>
                          setOpportunityForm((current) => ({ ...current, ownerUserId: event.target.value }))
                        }
                      >
                        <option value="" disabled>
                          Select owner
                        </option>
                        {users.map((user) => (
                          <option key={user.id} value={user.id}>
                            {user.displayName}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                  <tr>
                    <td>Value</td>
                    <td>
                      <input
                        type="number"
                        min="0"
                        value={opportunityForm.value}
                        onChange={(event) =>
                          setOpportunityForm((current) => ({ ...current, value: event.target.value }))
                        }
                      />
                    </td>
                  </tr>
                  <tr>
                    <td>Estimated Contract Date</td>
                    <td>
                      <input
                        type="date"
                        value={opportunityForm.estimatedCloseDate}
                        onChange={(event) =>
                          setOpportunityForm((current) => ({
                            ...current,
                            estimatedCloseDate: event.target.value,
                          }))
                        }
                      />
                    </td>
                  </tr>
                  <tr>
                    <td>Currency</td>
                    <td>
                      <select
                        value={opportunityForm.currency}
                        onChange={(event) =>
                          setOpportunityForm((current) => ({
                            ...current,
                            currency: event.target.value as "EUR",
                          }))
                        }
                      >
                        <option value="EUR">EUR</option>
                      </select>
                    </td>
                  </tr>
                  <tr>
                    <td>Probability</td>
                    <td>
                      <select
                        value={opportunityForm.probability}
                        onChange={(event) =>
                          setOpportunityForm((current) => ({
                            ...current,
                            probability: event.target.value as OpportunityForm["probability"],
                          }))
                        }
                      >
                        <option value="20">20%</option>
                        <option value="40">40%</option>
                        <option value="60">60%</option>
                        <option value="80">80%</option>
                        <option value="99">99%</option>
                      </select>
                    </td>
                  </tr>
                </tbody>
              </table>
              <div className="overlay-actions">
                {opportunityOverlayMode === "edit" ? (
                  <button
                    type="button"
                    className="danger-action"
                    onClick={() => void handleDeleteOpportunity()}
                    disabled={busy}
                  >
                    Delete
                  </button>
                ) : null}
                <button type="submit" disabled={busy}>
                  {opportunityOverlayMode === "edit" ? "Save changes" : "Create opportunity"}
                </button>
              </div>
            </form>
          </section>
        </div>
      ) : null}

      {isOverviewOpen ? (
        <div className="overlay-backdrop" onClick={handleOverviewBackdropClick}>
          <section
            className="overlay-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pipeline-overview-title"
          >
            <div className="overlay-header">
              <div>
                <p className="panel-kicker">Pipeline</p>
                <h2 id="pipeline-overview-title">Overview</h2>
              </div>
              <button
                type="button"
                className="overlay-close"
                onClick={() => closeOverviewOverlay()}
                aria-label="Close pipeline overview"
              >
                ×
              </button>
            </div>

            <div className="overview-grid">
              <div className="overview-filter">
                <label htmlFor="overview-owner-select" className="overview-label">
                  Show pipeline for
                </label>
                <select
                  id="overview-owner-select"
                  value={selectedOverviewOwner}
                  onChange={(event) => setSelectedOverviewOwner(event.target.value)}
                >
                  <option value="all">All</option>
                  {users.map((user) => (
                    <option key={user.id} value={user.id}>
                      {user.displayName}
                    </option>
                  ))}
                </select>
              </div>
              <div className="overview-filter overview-filter-slider">
                <label htmlFor="overview-cutoff-range" className="overview-label">
                  Weighted until: {formatShortDate(weightedCutoffDate.toISOString())}
                </label>
                <input
                  id="overview-cutoff-range"
                  type="range"
                  min="0"
                  max="730"
                  step="1"
                  value={weightedCutoffDays}
                  onChange={(event) => setWeightedCutoffDays(Number(event.target.value))}
                />
              </div>
              <div className="overview-stat">
                <span className="overview-label">Pipeline unweighted</span>
                <strong>{currency(unweightedPipelineValue, "EUR")}</strong>
              </div>
              <div className="overview-stat">
                <span className="overview-label">Pipeline weighted</span>
                <strong>{currency(weightedPipelineValue, "EUR")}</strong>
              </div>
            </div>

            <table className="overlay-form-table overview-table" aria-label="Pipeline totals by stage">
              <thead>
                <tr>
                  <th>State</th>
                  <th>Unweighted</th>
                  <th>Weighted</th>
                </tr>
              </thead>
              <tbody>
                {pipelineStageTotals.map(({ stage, weighted, unweighted }) => (
                  <tr key={stage.id}>
                    <td>{stage.name}</td>
                    <td>{currency(unweighted, "EUR")}</td>
                    <td>{currency(weighted, "EUR")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      ) : null}

      {importPreview ? (
        <div className="overlay-backdrop" onClick={handleImportPreviewBackdropClick}>
          <section
            className="overlay-dialog overlay-dialog-wide"
            role="dialog"
            aria-modal="true"
            aria-labelledby="import-preview-title"
          >
            <div className="overlay-header">
              <div>
                <p className="panel-kicker">CSV Import</p>
                <h2 id="import-preview-title">Import preview</h2>
                <p className="meta import-file-name">{importFileName ?? "Selected CSV"}</p>
              </div>
              <button
                type="button"
                className="overlay-close"
                onClick={() => closeImportPreview()}
                aria-label="Close import preview"
                disabled={busy}
              >
                ×
              </button>
            </div>

            <div className="import-summary">
              <span className="meta">New: {importPreview.newRows.length}</span>
              <span className="meta">Duplicates: {importPreview.duplicateRows.length}</span>
              <span className="meta">Invalid: {importPreview.invalidRows.length}</span>
            </div>

            {importPreview.newRows.length > 0 ? (
              <>
                <h3 className="import-section-title">New opportunities</h3>
                <table className="overlay-form-table import-table" aria-label="New opportunity import rows">
                  <thead>
                    <tr>
                      <th>Row</th>
                      <th>Title</th>
                      <th>Customer</th>
                      <th>Owner</th>
                      <th>Value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {importPreview.newRows.map((row) => (
                      <tr key={row.rowId}>
                        <td>{row.rowNumber}</td>
                        <td>{row.input.title}</td>
                        <td>{row.input.customerCompany}</td>
                        <td>{getUserName(users, row.input.ownerUserId)}</td>
                        <td>{currency(row.input.value, row.input.currency)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            ) : null}

            {importPreview.duplicateRows.length > 0 ? (
              <>
                <h3 className="import-section-title">Duplicates skipped for manual review</h3>
                <table className="overlay-form-table import-table" aria-label="Duplicate opportunity import rows">
                  <thead>
                    <tr>
                      <th>Row</th>
                      <th>Imported row</th>
                      <th>Existing opportunity</th>
                    </tr>
                  </thead>
                  <tbody>
                    {importPreview.duplicateRows.map((row) => (
                      <tr key={row.rowId}>
                        <td>{row.rowNumber}</td>
                        <td>{row.input.title} · {row.input.customerCompany}</td>
                        <td>{row.existingOpportunityTitle} · {row.existingCustomerCompany}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            ) : null}

            {importPreview.invalidRows.length > 0 ? (
              <>
                <h3 className="import-section-title">Invalid rows</h3>
                <table className="overlay-form-table import-table" aria-label="Invalid opportunity import rows">
                  <thead>
                    <tr>
                      <th>Row</th>
                      <th>Problem</th>
                    </tr>
                  </thead>
                  <tbody>
                    {importPreview.invalidRows.map((row) => (
                      <tr key={row.rowId}>
                        <td>{row.rowNumber}</td>
                        <td>{row.errors.join("; ")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            ) : null}

            <div className="overlay-actions">
              <button
                type="button"
                className="secondary-action"
                onClick={() => closeImportPreview()}
                disabled={busy}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleApplyImport()}
                disabled={busy || importPreview.newRows.length === 0}
              >
                Import New
              </button>
            </div>
          </section>
        </div>
      ) : null}

      {activityOverlayMode ? (
        <div className="overlay-backdrop" onClick={handleActivityOverlayBackdropClick}>
          <section
            className="overlay-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="activity-overlay-title"
          >
            <div className="overlay-header">
              <div>
                <p className="panel-kicker">{activityOverlayMode === "edit" ? "Edit" : "Create"}</p>
                <h2 id="activity-overlay-title">
                  {activityOverlayMode === "edit" ? "Edit activity" : "New activity"}
                </h2>
              </div>
              <button
                type="button"
                className="overlay-close"
                onClick={() => closeActivityOverlay()}
                aria-label="Close activity overlay"
                disabled={busy}
              >
                ×
              </button>
            </div>

            <form className="stack" onSubmit={handleCreateActivity}>
              <input
                placeholder="Activity title"
                value={activityForm.title}
                onChange={(event) =>
                  setActivityForm((current) => ({ ...current, title: event.target.value }))
                }
              />
              <table className="overlay-form-table" aria-label="New activity details">
                <tbody>
                  <tr>
                    <td>Type</td>
                    <td>
                      <input
                        value={activityForm.type}
                        onChange={(event) =>
                          setActivityForm((current) => ({ ...current, type: event.target.value }))
                        }
                      />
                    </td>
                  </tr>
                  <tr>
                    <td>Assignee</td>
                    <td>
                      <select
                        value={activityForm.assigneeUserId}
                        onChange={(event) =>
                          setActivityForm((current) => ({ ...current, assigneeUserId: event.target.value }))
                        }
                      >
                        <option value="" disabled>
                          Select assignee
                        </option>
                        {users.map((user) => (
                          <option key={user.id} value={user.id}>
                            {user.displayName}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                  <tr>
                    <td>Due Date</td>
                    <td>
                      <input
                        type="date"
                        value={activityForm.dueDate}
                        onChange={(event) =>
                          setActivityForm((current) => ({ ...current, dueDate: event.target.value }))
                        }
                      />
                    </td>
                  </tr>
                  <tr>
                    <td>Description</td>
                    <td>
                      <textarea
                        value={activityForm.description}
                        onChange={(event) =>
                          setActivityForm((current) => ({ ...current, description: event.target.value }))
                        }
                        rows={4}
                      />
                    </td>
                  </tr>
                </tbody>
              </table>
              <div className="overlay-actions">
                {activityOverlayMode === "edit" ? (
                  <button
                    type="button"
                    className="danger-action"
                    onClick={() => void handleDeleteActivity()}
                    disabled={busy}
                  >
                    Delete
                  </button>
                ) : null}
                <button type="submit" disabled={busy || !selectedOpportunityId}>
                  {activityOverlayMode === "edit" ? "Save changes" : "Create activity"}
                </button>
              </div>
            </form>
          </section>
        </div>
      ) : null}
    </div>
  );
}

function currency(value: number, currencyCode: "EUR"): string {
  return new Intl.NumberFormat("de-DE", {
    style: "currency",
    currency: currencyCode,
    maximumFractionDigits: 0,
  }).format(value);
}

function formatShortDate(value: string): string {
  return new Intl.DateTimeFormat("de-DE", {
    dateStyle: "medium",
  }).format(new Date(value));
}

function formatDate(value: string | null): string {
  if (!value) {
    return "Not saved yet";
  }

  return new Intl.DateTimeFormat("de-DE", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function toDateInputValue(value: string | null): string {
  if (!value) {
    return "";
  }

  return value.slice(0, 10);
}

function toOptionalDateTime(value: string): string | null {
  if (!value) {
    return null;
  }

  return new Date(`${value}T00:00:00.000Z`).toISOString();
}

function startOfToday(): Date {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return today;
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function isOnOrBeforeDay(value: string, cutoff: Date): boolean {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  return date.getTime() <= cutoff.getTime();
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Unknown error";
}

function getStageName(stages: Stage[], stageId: string): string {
  return stages.find((stage) => stage.id === stageId)?.name ?? stageId;
}

function getUserName(users: AppUser[], userId: string): string {
  return users.find((user) => user.id === userId)?.displayName ?? userId;
}
