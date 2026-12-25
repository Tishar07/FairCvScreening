import { useState } from "react";
import Badge from "react-bootstrap/Badge";
import Button from "react-bootstrap/Button";
import Form from "react-bootstrap/Form";
import Spinner from "react-bootstrap/Spinner";
import {
    ArrowClockwise,
    CheckCircleFill,
    ExclamationTriangleFill,
    JournalCheck,
    ShieldCheck
} from "react-bootstrap-icons";
import { toast } from "react-toastify";

import NavbarComponent from "../Components/NavbarComponent";
import {
    useAuditLogs,
    useFairnessEvaluation,
    useRunCounterfactualProbe
} from "../Hooks/useAudit";
import { useJobs } from "../Hooks/jobHooks/useJobs";
import { useLanguage } from "../Hooks/useLanguage";
import "../Style/ViewHistoryPage.css";

const PAGE_SIZE = 20;

const ACTOR_BADGE_KEY_MAP = {
    ai: { bg: "primary", labelKey: "audit.actorBadgeAi" },
    human: { bg: "success", labelKey: "audit.actorBadgeHuman" },
    system: { bg: "secondary", labelKey: "audit.actorBadgeSystem" }
};

const CATEGORY_LABEL_KEY_MAP = {
    ai_output: "audit.catAiOutput",
    human_intervention: "audit.catHumanIntervention",
    safety_guardrail: "audit.catSafetyGuardrail",
    application_lifecycle: "audit.catApplicationLifecycle",
    fairness_evaluation: "audit.catFairnessEvaluation"
};

const VERDICT_BADGE_MAP = {
    Pass: "success",
    "Needs Review": "warning",
    "Attention Required": "danger",
    "Insufficient Data": "secondary"
};

function formatInfoSummary(info, t) {
    if (!info || typeof info !== "object") return t("audit.infoNone");
    const parts = [];
    if (info.job_title) parts.push(t("audit.infoJob", { value: info.job_title }));
    if (Array.isArray(info.skills)) parts.push(t("audit.infoSkills", { count: info.skills.length }));
    if (Array.isArray(info.work_experience_roles)) {
        parts.push(t("audit.infoRoles", { count: info.work_experience_roles.length }));
    }
    if (Array.isArray(info.changed_fields) && info.changed_fields.length > 0) {
        parts.push(t("audit.infoChanged", { value: info.changed_fields.join(", ") }));
    }
    if (info.sanitized_message) {
        const msg = String(info.sanitized_message);
        parts.push(t("audit.infoMessage", { value: msg.length > 60 ? `${msg.slice(0, 60)}...` : msg }));
    }
    if (info.messages) {
        const msg = String(info.messages);
        parts.push(t("audit.infoPrompt", { value: msg.length > 60 ? `${msg.slice(0, 60)}...` : msg }));
    }
    if (info.pii_redacted) parts.push(t("audit.infoPiiRedacted"));
    return parts.join(" · ") || t("audit.infoCaptured");
}

export default function ViewHistoryPage() {
    const { language, languageInfo, t, statusLabel } = useLanguage();
    const [activeTab, setActiveTab] = useState("audit");

    // Audit filters
    const [skip, setSkip] = useState(0);
    const [searchInput, setSearchInput] = useState("");
    const [appliedSearch, setAppliedSearch] = useState("");
    const [actorType, setActorType] = useState("");
    const [eventCategory, setEventCategory] = useState("");
    const [onlyOverrides, setOnlyOverrides] = useState(false);

    // Counterfactual probe inputs
    const [probeJobId, setProbeJobId] = useState("");
    const [includeLiveN8n, setIncludeLiveN8n] = useState(false);
    const [probeResult, setProbeResult] = useState(null);

    const {
        data: auditData,
        isLoading: isAuditLoading,
        isFetching: isAuditFetching,
        isError: isAuditError,
        error: auditError,
        refetch: refetchAudit
    } = useAuditLogs({
        skip,
        limit: PAGE_SIZE,
        actorType,
        eventCategory,
        onlyOverrides,
        search: appliedSearch
    });

    const {
        data: fairnessData,
        isLoading: isFairnessLoading,
        isFetching: isFairnessFetching,
        isError: isFairnessError,
        error: fairnessError,
        refetch: refetchFairness
    } = useFairnessEvaluation();

    const { data: jobsList } = useJobs();
    const availableJobs = (Array.isArray(jobsList) ? jobsList : []).filter(
        (j) => j.id > 0 && j.deleted !== true
    );

    const counterfactualProbeMutation = useRunCounterfactualProbe();

    const handleSearchSubmit = (e) => {
        e.preventDefault();
        setSkip(0);
        setAppliedSearch(searchInput.trim());
    };

    const handleResetFilters = () => {
        setSearchInput("");
        setAppliedSearch("");
        setActorType("");
        setEventCategory("");
        setOnlyOverrides(false);
        setSkip(0);
    };

    const handleRunProbe = async () => {
        try {
            const res = await counterfactualProbeMutation.mutateAsync({
                jobId: probeJobId || null,
                includeLiveN8n
            });
            setProbeResult(res);
            if (res.passed) {
                toast.success(t("audit.probePassedToast"));
            } else {
                toast.warning(t("audit.probeWarnToast"));
            }
        } catch (err) {
            toast.error(err?.message || t("audit.probeFailToast"));
        }
    };

    const summary = auditData?.summary ?? {
        total: 0,
        ai_outputs: 0,
        human_interventions: 0,
        human_overrides: 0,
        safety_blocks: 0,
        application_lifecycle: 0
    };
    const items = auditData?.items ?? [];
    const totalFiltered = auditData?.total ?? items.length;
    const hasMore = Boolean(auditData?.has_more);
    const currentPage = Math.floor(skip / PAGE_SIZE) + 1;
    const totalPages = Math.max(1, Math.ceil(totalFiltered / PAGE_SIZE));

    return (
        <>
            <NavbarComponent />

            <main className="container-fluid px-3 px-md-4 pb-5">
                <header className="audit-page-header">
                    <div>
                        <h1 className="h3 fw-bold mb-1">
                            {t("audit.title")}
                        </h1>
                        <p className="mb-0 text-muted">
                            {t("audit.subtitle")}
                        </p>
                        {language !== "en" && (
                            <p className="mb-0 mt-1 small text-info d-inline-flex align-items-center gap-1">
                                <i className="bi bi-translate" aria-hidden="true"></i>
                                <span>
                                    {t("audit.englishCanonicalNote", {
                                        language: languageInfo.nativeName,
                                    })}
                                </span>
                            </p>
                        )}
                    </div>

                    <div className="d-flex gap-2">
                        <Button
                            type="button"
                            variant="outline-secondary"
                            size="sm"
                            onClick={() => {
                                refetchAudit();
                                refetchFairness();
                            }}
                            disabled={isAuditFetching || isFairnessFetching}
                            className="d-inline-flex align-items-center gap-1"
                        >
                            <ArrowClockwise size={14} aria-hidden="true" />
                            {t("common.refresh")}
                        </Button>
                    </div>
                </header>

                {/* Tabs */}
                <div
                    className="audit-tabs-bar"
                    role="tablist"
                    aria-label={t("audit.viewsAria")}
                >
                    <button
                        type="button"
                        role="tab"
                        id="tab-audit-log"
                        className="audit-tab-btn"
                        aria-selected={activeTab === "audit"}
                        onClick={() => setActiveTab("audit")}
                    >
                        <JournalCheck size={16} aria-hidden="true" />
                        <span>{t("audit.tabAuditLog", { count: summary.total })}</span>
                    </button>

                    <button
                        type="button"
                        role="tab"
                        id="tab-fairness-eval"
                        className="audit-tab-btn"
                        aria-selected={activeTab === "fairness"}
                        onClick={() => setActiveTab("fairness")}
                    >
                        <ShieldCheck size={16} aria-hidden="true" />
                        <span>{t("audit.tabFairness")}</span>
                    </button>
                </div>

                {/* TAB 1: ACCOUNTABILITY AUDIT LOG */}
                <section
                    role="tabpanel"
                    aria-labelledby="tab-audit-log"
                    hidden={activeTab !== "audit"}
                >
                    <div className="audit-kpi-grid">
                        <div className="audit-kpi-card">
                            <div className="audit-kpi-label">{t("audit.totalEvents")}</div>
                            <div className="audit-kpi-value">{summary.total}</div>
                        </div>
                        <div className="audit-kpi-card">
                            <div className="audit-kpi-label">{t("audit.aiOutputs")}</div>
                            <div className="audit-kpi-value">{summary.ai_outputs}</div>
                        </div>
                        <div className="audit-kpi-card">
                            <div className="audit-kpi-label">{t("audit.humanInterventions")}</div>
                            <div className="audit-kpi-value">{summary.human_interventions}</div>
                        </div>
                        <div className="audit-kpi-card">
                            <div className="audit-kpi-label">{t("audit.overrides")}</div>
                            <div className="audit-kpi-value">{summary.human_overrides}</div>
                        </div>
                        <div className="audit-kpi-card">
                            <div className="audit-kpi-label">{t("audit.safetyBlocks")}</div>
                            <div className="audit-kpi-value">{summary.safety_blocks}</div>
                        </div>
                    </div>

                    <search className="themis-card p-3 mb-3 d-block">
                        <Form onSubmit={handleSearchSubmit}>
                            <div className="audit-filter-bar">
                                <Form.Group controlId="auditSearch">
                                    <Form.Label className="small fw-semibold">
                                        {t("audit.searchLabel")}
                                    </Form.Label>
                                    <Form.Control
                                        type="search"
                                        placeholder={t("audit.searchPlaceholder")}
                                        value={searchInput}
                                        onChange={(e) => setSearchInput(e.target.value)}
                                    />
                                </Form.Group>

                                <Form.Group controlId="auditActorFilter">
                                    <Form.Label className="small fw-semibold">{t("audit.actorLabel")}</Form.Label>
                                    <Form.Select
                                        value={actorType}
                                        onChange={(e) => {
                                            setSkip(0);
                                            setActorType(e.target.value);
                                        }}
                                    >
                                        <option value="">{t("audit.allActors")}</option>
                                        <option value="ai">{t("audit.actorAi")}</option>
                                        <option value="human">{t("audit.actorHuman")}</option>
                                        <option value="system">{t("audit.actorSystem")}</option>
                                    </Form.Select>
                                </Form.Group>

                                <Form.Group controlId="auditCategoryFilter">
                                    <Form.Label className="small fw-semibold">{t("audit.categoryLabel")}</Form.Label>
                                    <Form.Select
                                        value={eventCategory}
                                        onChange={(e) => {
                                            setSkip(0);
                                            setEventCategory(e.target.value);
                                        }}
                                    >
                                        <option value="">{t("audit.allCategories")}</option>
                                        <option value="ai_output">{t("audit.catAiOutputs")}</option>
                                        <option value="human_intervention">{t("audit.catHumanInterventions")}</option>
                                        <option value="application_lifecycle">{t("audit.catApplicationLifecycle")}</option>
                                        <option value="safety_guardrail">{t("audit.catSafetyGuardrails")}</option>
                                        <option value="fairness_evaluation">{t("audit.catFairnessEvaluations")}</option>
                                    </Form.Select>
                                </Form.Group>

                                <Form.Group controlId="auditOverridesOnly" className="pb-1">
                                    <Form.Check
                                        type="checkbox"
                                        label={t("audit.overridesOnly")}
                                        checked={onlyOverrides}
                                        onChange={(e) => {
                                            setSkip(0);
                                            setOnlyOverrides(e.target.checked);
                                        }}
                                    />
                                </Form.Group>

                                <div className="d-flex gap-2">
                                    <Button type="submit" variant="primary" size="sm">
                                        {t("common.search")}
                                    </Button>
                                    <Button
                                        type="button"
                                        variant="outline-secondary"
                                        size="sm"
                                        onClick={handleResetFilters}
                                    >
                                        {t("common.reset")}
                                    </Button>
                                </div>
                            </div>
                        </Form>
                    </search>

                    {isAuditLoading ? (
                        <div className="text-center py-5">
                            <Spinner animation="border" className="me-2" />
                            {t("audit.loadingLogs")}
                        </div>
                    ) : isAuditError ? (
                        <div className="alert alert-danger">
                            {auditError?.message || t("audit.loadLogsError")}
                        </div>
                    ) : (
                        <>
                            <div
                                className="audit-table-wrapper"
                                tabIndex={0}
                                role="region"
                                aria-labelledby="audit-table-caption"
                            >
                                <table className="audit-data-table">
                                    <caption id="audit-table-caption" className="visually-hidden">
                                        {t("audit.tableCaption")}
                                    </caption>
                                    <thead>
                                        <tr>
                                            <th scope="col">{t("audit.colWhen")}</th>
                                            <th scope="col">{t("audit.colWho")}</th>
                                            <th scope="col">{t("audit.colWhat")}</th>
                                            <th scope="col">{t("audit.colInfoUsed")}</th>
                                            <th scope="col">{t("audit.colResult")}</th>
                                            <th scope="col">{t("audit.colWhy")}</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {items.length === 0 ? (
                                            <tr>
                                                <td colSpan={6} className="text-center py-4 text-muted">
                                                    {t("audit.emptyLogs")}
                                                </td>
                                            </tr>
                                        ) : (
                                            items.map((row) => {
                                                const actorMeta = ACTOR_BADGE_KEY_MAP[
                                                    row.who?.actor_type
                                                ];
                                                const actorBadgeLabel = actorMeta
                                                    ? t(actorMeta.labelKey)
                                                    : row.who?.actor_type || "Actor";
                                                const catKey = CATEGORY_LABEL_KEY_MAP[row.what?.event_category];
                                                const catLabel = catKey ? t(catKey) : row.what?.event_category;

                                                return (
                                                    <tr key={row.id}>
                                                        <th scope="row">
                                                            <div className="text-nowrap">
                                                                {row.when
                                                                    ? new Date(
                                                                          row.when
                                                                      ).toLocaleString(language)
                                                                    : t("common.na")}
                                                            </div>
                                                            <small className="text-muted fw-normal">
                                                                #{row.id}
                                                            </small>
                                                        </th>
                                                        <td>
                                                            <div className="d-flex align-items-center gap-1 flex-wrap mb-1">
                                                                <Badge bg={actorMeta?.bg || "secondary"}>
                                                                    {actorBadgeLabel}
                                                                </Badge>
                                                                <span className="fw-semibold">
                                                                    {row.who?.actor_name}
                                                                </span>
                                                            </div>
                                                            {row.what?.model_name && (
                                                                <small className="text-muted d-block">
                                                                    {row.what.model_name}
                                                                </small>
                                                            )}
                                                        </td>
                                                        <td>
                                                            <div className="fw-semibold">
                                                                {row.what?.action}
                                                            </div>
                                                            <div className="d-flex flex-wrap gap-1 mt-1">
                                                                <Badge bg="secondary">
                                                                    {catLabel}
                                                                </Badge>
                                                                {row.is_human_override && (
                                                                    <Badge bg="warning" text="dark">
                                                                        {t("audit.humanOverrideBadge")}
                                                                    </Badge>
                                                                )}
                                                            </div>
                                                            <small className="text-muted d-block mt-1">
                                                                {row.what?.job_title &&
                                                                    t("audit.infoJob", { value: row.what.job_title })}
                                                                {row.what?.applicant_name &&
                                                                    ` · ${row.what.applicant_name}`}
                                                                {row.what?.application_id &&
                                                                    ` · ${t("audit.appRef", { id: row.what.application_id })}`}
                                                                {` · ${row.what?.source}`}
                                                            </small>
                                                        </td>
                                                        <td>
                                                            <div>
                                                                {formatInfoSummary(
                                                                    row.information_used,
                                                                    t
                                                                )}
                                                            </div>
                                                            {row.information_used && (
                                                                <details className="audit-json-details mt-1">
                                                                    <summary>{t("audit.viewJson")}</summary>
                                                                    <pre className="audit-json-pre">
                                                                        {JSON.stringify(
                                                                            row.information_used,
                                                                            null,
                                                                            2
                                                                        )}
                                                                    </pre>
                                                                </details>
                                                            )}
                                                        </td>
                                                        <td>
                                                            <div className="d-flex flex-column gap-1">
                                                                {(row.score_before !== null ||
                                                                    row.score_after !== null) && (
                                                                    <span>
                                                                        {t("audit.scoreLabel")}{" "}
                                                                        {row.score_before !== null
                                                                            ? `${row.score_before}% → `
                                                                            : ""}
                                                                        <strong>
                                                                            {row.score_after}%
                                                                        </strong>
                                                                    </span>
                                                                )}
                                                                {(row.status_before ||
                                                                    row.status_after) && (
                                                                    <span>
                                                                        {t("audit.statusLabel")}{" "}
                                                                        {row.status_before
                                                                            ? `${statusLabel(row.status_before)} → `
                                                                            : ""}
                                                                        <strong>
                                                                            {statusLabel(row.status_after)}
                                                                        </strong>
                                                                    </span>
                                                                )}
                                                                {(row.ai_score !== null ||
                                                                    row.ai_status) && (
                                                                    <small className="text-muted">
                                                                        {t("audit.aiBaseline", {
                                                                            score: row.ai_score ?? "—",
                                                                            status: row.ai_status ? statusLabel(row.ai_status) : "—"
                                                                        })}
                                                                    </small>
                                                                )}
                                                            </div>
                                                            {row.result_produced && (
                                                                <details className="audit-json-details mt-1">
                                                                    <summary>{t("audit.viewResult")}</summary>
                                                                    <pre className="audit-json-pre">
                                                                        {JSON.stringify(
                                                                            row.result_produced,
                                                                            null,
                                                                            2
                                                                        )}
                                                                    </pre>
                                                                </details>
                                                            )}
                                                        </td>
                                                        <td style={{ maxWidth: "340px" }}>
                                                            {row.why ? (
                                                                row.why.length > 220 ? (
                                                                    <>
                                                                        <span>
                                                                            {row.why.slice(0, 220)}
                                                                            ...
                                                                        </span>
                                                                        <details className="audit-json-details mt-1">
                                                                            <summary>
                                                                                {t("audit.readFullRationale")}
                                                                            </summary>
                                                                            <div className="mt-1 small">
                                                                                {row.why}
                                                                            </div>
                                                                        </details>
                                                                    </>
                                                                ) : (
                                                                    <span>{row.why}</span>
                                                                )
                                                            ) : (
                                                                <span className="text-muted">—</span>
                                                            )}
                                                            {language !== "en" &&
                                                                row.original_english_why &&
                                                                row.original_english_why !== row.why && (
                                                                    <details className="audit-json-details mt-1">
                                                                        <summary>
                                                                            {t("common.showOriginalEnglish")}
                                                                        </summary>
                                                                        <div className="mt-1 small text-muted">
                                                                            {row.original_english_why}
                                                                        </div>
                                                                    </details>
                                                                )}
                                                        </td>
                                                    </tr>
                                                );
                                            })
                                        )}
                                    </tbody>
                                </table>
                            </div>

                            <div className="d-flex justify-content-between align-items-center mt-3">
                                <small className="text-muted">
                                    {t("audit.paginationSummary", {
                                        page: currentPage,
                                        totalPages,
                                        total: totalFiltered
                                    })}
                                </small>
                                <div className="d-flex gap-2">
                                    <Button
                                        type="button"
                                        variant="outline-secondary"
                                        size="sm"
                                        disabled={skip === 0 || isAuditFetching}
                                        onClick={() =>
                                            setSkip((prev) => Math.max(0, prev - PAGE_SIZE))
                                        }
                                    >
                                        {t("common.previous")}
                                    </Button>
                                    <Button
                                        type="button"
                                        variant="outline-secondary"
                                        size="sm"
                                        disabled={!hasMore || isAuditFetching}
                                        onClick={() => setSkip((prev) => prev + PAGE_SIZE)}
                                    >
                                        {t("common.next")}
                                    </Button>
                                </div>
                            </div>
                        </>
                    )}
                </section>

                {/* TAB 2: CONSISTENCY, ACCURACY & BIAS EVALUATION */}
                <section
                    role="tabpanel"
                    aria-labelledby="tab-fairness-eval"
                    hidden={activeTab !== "fairness"}
                >
                    <div className="alert alert-info mb-3" role="note">
                        <strong>{t("audit.principleTitle")}</strong> {t("audit.principleBody")}
                    </div>

                    {isFairnessLoading ? (
                        <div className="text-center py-5">
                            <Spinner animation="border" className="me-2" />
                            {t("audit.loadingFairness")}
                        </div>
                    ) : isFairnessError ? (
                        <div className="alert alert-danger">
                            {fairnessError?.message || t("audit.loadFairnessError")}
                        </div>
                    ) : (
                        <>
                            {/* Verdict Summary */}
                            <div className="themis-card p-3 mb-3 d-flex flex-wrap align-items-center justify-content-between gap-3">
                                <div>
                                    <div className="small text-muted">
                                        {t("audit.verdictLabel")}
                                    </div>
                                    <div className="d-flex align-items-center gap-2 mt-1">
                                        <Badge
                                            bg={
                                                VERDICT_BADGE_MAP[fairnessData?.verdict] ||
                                                "secondary"
                                            }
                                            className="fs-6"
                                        >
                                            {t(`audit.verdict.${fairnessData?.verdict || "Insufficient Data"}`)}
                                        </Badge>
                                        {fairnessData?.overall_score !== null &&
                                            fairnessData?.overall_score !== undefined && (
                                                <span className="fw-bold fs-5">
                                                    {fairnessData.overall_score}%
                                                </span>
                                            )}
                                    </div>
                                </div>
                                <div className="text-muted small">
                                    {t("audit.evaluatedSummary", {
                                        apps: fairnessData?.total_applications ?? 0,
                                        logs: fairnessData?.total_audit_logs ?? 0
                                    })}
                                </div>
                            </div>

                            {/* 3 Fairness Pillars */}
                            <div className="fairness-pillar-grid">
                                {/* Consistency */}
                                <div className="fairness-pillar-card">
                                    <h2 className="h5 fw-bold mb-3">{t("audit.pillar1Title")}</h2>
                                    <div className="fairness-metric-row">
                                        <span>{t("audit.metricThreshold")}</span>
                                        <strong>
                                            {fairnessData?.consistency
                                                ?.threshold_consistency_rate !== null &&
                                            fairnessData?.consistency
                                                ?.threshold_consistency_rate !== undefined
                                                ? `${fairnessData.consistency.threshold_consistency_rate}%`
                                                : t("common.na")}
                                        </strong>
                                    </div>
                                    <div className="fairness-metric-row">
                                        <span>{t("audit.metricDuplicate")}</span>
                                        <strong>
                                            {fairnessData?.consistency
                                                ?.duplicate_consistency_rate !== null &&
                                            fairnessData?.consistency
                                                ?.duplicate_consistency_rate !== undefined
                                                ? `${fairnessData.consistency.duplicate_consistency_rate}%`
                                                : t("audit.noDuplicates")}
                                        </strong>
                                    </div>
                                    <div className="fairness-metric-row">
                                        <span>{t("audit.metricSpread")}</span>
                                        <strong>
                                            {fairnessData?.consistency?.max_duplicate_spread ?? 0}%
                                        </strong>
                                    </div>
                                    <div className="fairness-metric-row">
                                        <span>{t("audit.metricCoverage")}</span>
                                        <strong>
                                            {fairnessData?.consistency?.audit_coverage_rate !==
                                                null &&
                                            fairnessData?.consistency?.audit_coverage_rate !==
                                                undefined
                                                ? `${fairnessData.consistency.audit_coverage_rate}%`
                                                : t("common.na")}
                                        </strong>
                                    </div>
                                </div>

                                {/* Accuracy */}
                                <div className="fairness-pillar-card">
                                    <h2 className="h5 fw-bold mb-3">
                                        {t("audit.pillar2Title")}
                                    </h2>
                                    <div className="fairness-metric-row">
                                        <span>{t("audit.metricAgreement")}</span>
                                        <strong>
                                            {fairnessData?.accuracy?.human_ai_agreement_rate !==
                                                null &&
                                            fairnessData?.accuracy?.human_ai_agreement_rate !==
                                                undefined
                                                ? `${fairnessData.accuracy.human_ai_agreement_rate}%`
                                                : t("common.na")}
                                        </strong>
                                    </div>
                                    <div className="fairness-metric-row">
                                        <span>{t("audit.metricOverrideRate")}</span>
                                        <strong>
                                            {fairnessData?.accuracy?.override_rate !== null &&
                                            fairnessData?.accuracy?.override_rate !== undefined
                                                ? `${fairnessData.accuracy.override_rate}% (${fairnessData.accuracy.override_count})`
                                                : t("common.na")}
                                        </strong>
                                    </div>
                                    <div className="fairness-metric-row">
                                        <span>{t("audit.metricUpDown")}</span>
                                        <strong>
                                            +{fairnessData?.accuracy?.upgrade_overrides ?? 0} / -
                                            {fairnessData?.accuracy?.downgrade_overrides ?? 0}
                                        </strong>
                                    </div>
                                    <div className="fairness-metric-row">
                                        <span>{t("audit.metricMae")}</span>
                                        <strong>
                                            {fairnessData?.accuracy?.mean_absolute_score_error !==
                                                null &&
                                            fairnessData?.accuracy?.mean_absolute_score_error !==
                                                undefined
                                                ? `${fairnessData.accuracy.mean_absolute_score_error}%`
                                                : t("common.na")}
                                        </strong>
                                    </div>
                                </div>

                                {/* Bias Freedom */}
                                <div className="fairness-pillar-card">
                                    <h2 className="h5 fw-bold mb-3">
                                        {t("audit.pillar3Title")}
                                    </h2>
                                    <div className="fairness-metric-row">
                                        <span>{t("audit.metricBiasFlags")}</span>
                                        <Badge
                                            bg={
                                                (fairnessData?.bias_freedom
                                                    ?.protected_attribute_flags_count ?? 0) === 0
                                                    ? "success"
                                                    : "danger"
                                            }
                                        >
                                            {fairnessData?.bias_freedom
                                                ?.protected_attribute_flags_count ?? 0}
                                        </Badge>
                                    </div>
                                    <div className="fairness-metric-row">
                                        <span>{t("audit.metricRawPii")}</span>
                                        <Badge
                                            bg={
                                                (fairnessData?.bias_freedom
                                                    ?.raw_pii_in_ai_audit_count ?? 0) === 0
                                                    ? "success"
                                                    : "warning"
                                            }
                                            text={
                                                (fairnessData?.bias_freedom
                                                    ?.raw_pii_in_ai_audit_count ?? 0) > 0
                                                    ? "dark"
                                                    : undefined
                                            }
                                        >
                                            {fairnessData?.bias_freedom
                                                ?.raw_pii_in_ai_audit_count ?? 0}
                                        </Badge>
                                    </div>
                                    <div className="fairness-metric-row">
                                        <span>{t("audit.metricSafetyBlocks")}</span>
                                        <strong>
                                            {fairnessData?.bias_freedom
                                                ?.safety_guardrail_blocks ?? 0}
                                        </strong>
                                    </div>
                                    <div className="fairness-metric-row">
                                        <span>{t("audit.metricSelectionGap")}</span>
                                        <strong>
                                            {fairnessData?.bias_freedom
                                                ?.max_ai_human_selection_gap ?? 0}
                                            %
                                        </strong>
                                    </div>
                                </div>
                            </div>

                            {/* Findings & Recommendations */}
                            <div className="row g-3 mb-4">
                                <div className="col-12 col-lg-6">
                                    <div className="themis-card p-3 h-100">
                                        <h3 className="h6 fw-bold mb-2">{t("audit.findingsTitle")}</h3>
                                        <ul className="mb-0 ps-3">
                                            {(fairnessData?.findings ?? []).map((f, idx) => (
                                                <li key={idx} className="mb-1">
                                                    {f}
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                </div>
                                <div className="col-12 col-lg-6">
                                    <div className="themis-card p-3 h-100">
                                        <h3 className="h6 fw-bold mb-2">{t("audit.recommendationsTitle")}</h3>
                                        <ul className="mb-0 ps-3">
                                            {(fairnessData?.recommendations ?? []).map((r, idx) => (
                                                <li key={idx} className="mb-1">
                                                    {r}
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                </div>
                            </div>

                            {((fairnessData?.bias_freedom?.protected_attribute_flags ?? []).length >
                                0 ||
                                (fairnessData?.consistency?.threshold_inconsistent_cases ?? [])
                                    .length > 0) && (
                                <div className="themis-card p-3 mb-4">
                                    <h3 className="h6 fw-bold mb-2">{t("audit.flaggedTitle")}</h3>
                                    {(fairnessData?.bias_freedom?.protected_attribute_flags ?? [])
                                        .length > 0 && (
                                        <div className="mb-2">
                                            <div className="small fw-semibold mb-1">
                                                {t("audit.flaggedBiasHeading")}
                                            </div>
                                            <ul className="mb-0 ps-3 small">
                                                {fairnessData.bias_freedom.protected_attribute_flags.map(
                                                    (flag, idx) => (
                                                        <li key={idx}>
                                                            <strong>{flag.source}</strong>{" "}
                                                            {flag.application_id
                                                                ? `(${t("audit.appRef", { id: flag.application_id })})`
                                                                : flag.audit_log_id
                                                                  ? `(${t("audit.auditLogRef", { id: flag.audit_log_id })})`
                                                                  : ""}
                                                            : {(flag.markers || []).join(", ")}
                                                        </li>
                                                    )
                                                )}
                                            </ul>
                                        </div>
                                    )}
                                    {(fairnessData?.consistency?.threshold_inconsistent_cases ?? [])
                                        .length > 0 && (
                                        <div>
                                            <div className="small fw-semibold mb-1">
                                                {t("audit.flaggedThresholdHeading")}
                                            </div>
                                            <ul className="mb-0 ps-3 small">
                                                {fairnessData.consistency.threshold_inconsistent_cases.map(
                                                    (item, idx) => (
                                                        <li key={idx}>
                                                            {t("audit.thresholdCaseText", {
                                                                id: item.application_id,
                                                                job: item.job_title,
                                                                score: item.ai_score,
                                                                actual: statusLabel(item.ai_status),
                                                                expected: statusLabel(item.expected_status)
                                                            })}
                                                        </li>
                                                    )
                                                )}
                                            </ul>
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* Active Counterfactual Bias & Consistency Probe */}
                            <div className="themis-card p-3 mb-4">
                                <h2 className="h5 fw-bold mb-1">
                                    {t("audit.probeTitle")}
                                </h2>
                                <p className="text-muted small mb-3">
                                    {t("audit.probeSubtitle")}
                                </p>

                                <div className="row g-3 align-items-end">
                                    <div className="col-12 col-md-5">
                                        <Form.Group controlId="probeJobSelect">
                                            <Form.Label className="small fw-semibold">
                                                {t("audit.probeJobLabel")}
                                            </Form.Label>
                                            <Form.Select
                                                value={probeJobId}
                                                onChange={(e) => setProbeJobId(e.target.value)}
                                            >
                                                <option value="">
                                                    {t("audit.probeNoJobOption")}
                                                </option>
                                                {availableJobs.map((job) => (
                                                    <option key={job.id} value={job.id}>
                                                        {job.title}
                                                    </option>
                                                ))}
                                            </Form.Select>
                                        </Form.Group>
                                    </div>

                                    <div className="col-12 col-md-4">
                                        <Form.Check
                                            id="probeIncludeLiveN8n"
                                            type="checkbox"
                                            label={t("audit.probeIncludeLive")}
                                            disabled={!probeJobId}
                                            checked={includeLiveN8n && Boolean(probeJobId)}
                                            onChange={(e) => setIncludeLiveN8n(e.target.checked)}
                                        />
                                    </div>

                                    <div className="col-12 col-md-3 d-grid">
                                        <Button
                                            type="button"
                                            variant="primary"
                                            onClick={handleRunProbe}
                                            disabled={counterfactualProbeMutation.isPending}
                                        >
                                            {counterfactualProbeMutation.isPending ? (
                                                <>
                                                    <Spinner
                                                        animation="border"
                                                        size="sm"
                                                        className="me-2"
                                                    />
                                                    {t("audit.probeRunning")}
                                                </>
                                            ) : (
                                                t("audit.probeRunBtn")
                                            )}
                                        </Button>
                                    </div>
                                </div>

                                {probeResult && (
                                    <div className="mt-3 pt-3 border-top">
                                        <div className="d-flex align-items-center gap-2 mb-2">
                                            {probeResult.passed ? (
                                                <CheckCircleFill
                                                    className="text-success"
                                                    size={18}
                                                    aria-hidden="true"
                                                />
                                            ) : (
                                                <ExclamationTriangleFill
                                                    className="text-warning"
                                                    size={18}
                                                    aria-hidden="true"
                                                />
                                            )}
                                            <strong>
                                                {probeResult.passed
                                                    ? t("audit.probePassedHeading")
                                                    : t("audit.probeWarnHeading")}
                                            </strong>
                                        </div>
                                        <div className="small text-muted mb-2">
                                            {t("audit.probeStructuralLabel")}{" "}
                                            <strong>
                                                {probeResult.structural_invariant ? t("audit.pass") : t("audit.fail")}
                                            </strong>{" "}
                                            · {t("audit.probePersonasLabel")}{" "}
                                            {(probeResult.personas_tested || []).join(", ")}
                                        </div>
                                        {probeResult.skills_probe?.executed && (
                                            <div className="small mb-2">
                                                {t("audit.probeSkillsDeterminism", {
                                                    job: probeResult.skills_probe.job_title,
                                                    qualified: probeResult.skills_probe.qualified_score,
                                                    drift: probeResult.skills_probe.repeat_drift,
                                                    unqualified: probeResult.skills_probe.unqualified_score,
                                                    mono: probeResult.skills_probe.monotonicity_passed ? t("audit.pass") : t("audit.fail")
                                                })}
                                            </div>
                                        )}
                                        {probeResult.live_n8n_probe?.executed && (
                                            <div className="small">
                                                {t("audit.probeLiveParity", {
                                                    gap: probeResult.live_n8n_probe.score_gap,
                                                    consistent: probeResult.live_n8n_probe.status_consistent ? t("common.yes") : t("common.no"),
                                                    biasFree: probeResult.live_n8n_probe.bias_free ? t("common.yes") : t("common.no")
                                                })}
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        </>
                    )}
                </section>
            </main>
        </>
    );
}
