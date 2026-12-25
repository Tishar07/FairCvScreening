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
import "../Style/ViewHistoryPage.css";

const PAGE_SIZE = 20;

const ACTOR_BADGE_MAP = {
    ai: { bg: "primary", label: "AI" },
    human: { bg: "success", label: "Human" },
    system: { bg: "secondary", label: "System" }
};

const CATEGORY_LABEL_MAP = {
    ai_output: "AI Output",
    human_intervention: "Human Intervention",
    safety_guardrail: "Safety Guardrail",
    application_lifecycle: "Application Lifecycle",
    fairness_evaluation: "Fairness Evaluation"
};

const VERDICT_BADGE_MAP = {
    Pass: "success",
    "Needs Review": "warning",
    "Attention Required": "danger",
    "Insufficient Data": "secondary"
};

function formatInfoSummary(info) {
    if (!info || typeof info !== "object") return "No structured input recorded";
    const parts = [];
    if (info.job_title) parts.push(`Job: ${info.job_title}`);
    if (Array.isArray(info.skills)) parts.push(`Skills: ${info.skills.length}`);
    if (Array.isArray(info.work_experience_roles)) {
        parts.push(`Roles: ${info.work_experience_roles.length}`);
    }
    if (Array.isArray(info.changed_fields) && info.changed_fields.length > 0) {
        parts.push(`Changed: ${info.changed_fields.join(", ")}`);
    }
    if (info.sanitized_message) {
        const msg = String(info.sanitized_message);
        parts.push(`Message: "${msg.length > 60 ? `${msg.slice(0, 60)}...` : msg}"`);
    }
    if (info.messages) {
        const msg = String(info.messages);
        parts.push(`Prompt: "${msg.length > 60 ? `${msg.slice(0, 60)}...` : msg}"`);
    }
    if (info.pii_redacted) parts.push("PII Redacted");
    return parts.join(" · ") || "Structured context captured";
}

export default function ViewHistoryPage() {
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
                toast.success("Counterfactual fairness & consistency probe passed!");
            } else {
                toast.warning("Fairness probe detected drift or bias flags. Inspect results.");
            }
        } catch (err) {
            toast.error(err?.message || "Failed to run counterfactual fairness probe.");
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
                            Responsible AI Audit Log &amp; Fairness Evaluation
                        </h1>
                        <p className="mb-0 text-muted">
                            Full accountability trace (Who, What, When, Information Used, Result,
                            Why) paired with consistency, accuracy, and bias evaluation.
                        </p>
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
                            Refresh
                        </Button>
                    </div>
                </header>

                {/* Tabs */}
                <div
                    className="audit-tabs-bar"
                    role="tablist"
                    aria-label="Responsible AI views"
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
                        <span>AI Audit Log ({summary.total})</span>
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
                        <span>Consistency, Accuracy &amp; Bias Evaluation</span>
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
                            <div className="audit-kpi-label">Total Audit Events</div>
                            <div className="audit-kpi-value">{summary.total}</div>
                        </div>
                        <div className="audit-kpi-card">
                            <div className="audit-kpi-label">AI Outputs Logged</div>
                            <div className="audit-kpi-value">{summary.ai_outputs}</div>
                        </div>
                        <div className="audit-kpi-card">
                            <div className="audit-kpi-label">Human Interventions</div>
                            <div className="audit-kpi-value">{summary.human_interventions}</div>
                        </div>
                        <div className="audit-kpi-card">
                            <div className="audit-kpi-label">AI Decision Overrides</div>
                            <div className="audit-kpi-value">{summary.human_overrides}</div>
                        </div>
                        <div className="audit-kpi-card">
                            <div className="audit-kpi-label">Safety Guardrail Blocks</div>
                            <div className="audit-kpi-value">{summary.safety_blocks}</div>
                        </div>
                    </div>

                    <search className="themis-card p-3 mb-3 d-block">
                        <Form onSubmit={handleSearchSubmit}>
                            <div className="audit-filter-bar">
                                <Form.Group controlId="auditSearch">
                                    <Form.Label className="small fw-semibold">
                                        Search (Who, Action, Job, Applicant, or Why)
                                    </Form.Label>
                                    <Form.Control
                                        type="search"
                                        placeholder="Search audit trail..."
                                        value={searchInput}
                                        onChange={(e) => setSearchInput(e.target.value)}
                                    />
                                </Form.Group>

                                <Form.Group controlId="auditActorFilter">
                                    <Form.Label className="small fw-semibold">Who (Actor)</Form.Label>
                                    <Form.Select
                                        value={actorType}
                                        onChange={(e) => {
                                            setSkip(0);
                                            setActorType(e.target.value);
                                        }}
                                    >
                                        <option value="">All Actors</option>
                                        <option value="ai">AI Agent</option>
                                        <option value="human">Human Recruiter</option>
                                        <option value="system">System</option>
                                    </Form.Select>
                                </Form.Group>

                                <Form.Group controlId="auditCategoryFilter">
                                    <Form.Label className="small fw-semibold">What (Category)</Form.Label>
                                    <Form.Select
                                        value={eventCategory}
                                        onChange={(e) => {
                                            setSkip(0);
                                            setEventCategory(e.target.value);
                                        }}
                                    >
                                        <option value="">All Categories</option>
                                        <option value="ai_output">AI Outputs</option>
                                        <option value="human_intervention">Human Interventions</option>
                                        <option value="application_lifecycle">Application Lifecycle</option>
                                        <option value="safety_guardrail">Safety Guardrail Blocks</option>
                                        <option value="fairness_evaluation">Fairness Evaluations</option>
                                    </Form.Select>
                                </Form.Group>

                                <Form.Group controlId="auditOverridesOnly" className="pb-1">
                                    <Form.Check
                                        type="checkbox"
                                        label="Human overrides only"
                                        checked={onlyOverrides}
                                        onChange={(e) => {
                                            setSkip(0);
                                            setOnlyOverrides(e.target.checked);
                                        }}
                                    />
                                </Form.Group>

                                <div className="d-flex gap-2">
                                    <Button type="submit" variant="primary" size="sm">
                                        Search
                                    </Button>
                                    <Button
                                        type="button"
                                        variant="outline-secondary"
                                        size="sm"
                                        onClick={handleResetFilters}
                                    >
                                        Reset
                                    </Button>
                                </div>
                            </div>
                        </Form>
                    </search>

                    {isAuditLoading ? (
                        <div className="text-center py-5">
                            <Spinner animation="border" className="me-2" />
                            Loading audit log...
                        </div>
                    ) : isAuditError ? (
                        <div className="alert alert-danger">
                            {auditError?.message || "Failed to load audit logs."}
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
                                        Responsible AI accountability audit log showing when, who,
                                        what, information used, result produced, and why
                                    </caption>
                                    <thead>
                                        <tr>
                                            <th scope="col">When</th>
                                            <th scope="col">Who</th>
                                            <th scope="col">What</th>
                                            <th scope="col">Information Used</th>
                                            <th scope="col">Result Produced</th>
                                            <th scope="col">Why</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {items.length === 0 ? (
                                            <tr>
                                                <td colSpan={6} className="text-center py-4 text-muted">
                                                    No audit events match your current filters.
                                                </td>
                                            </tr>
                                        ) : (
                                            items.map((row) => {
                                                const actorMeta = ACTOR_BADGE_MAP[
                                                    row.who?.actor_type
                                                ] || {
                                                    bg: "secondary",
                                                    label: row.who?.actor_type || "Actor"
                                                };
                                                const catLabel =
                                                    CATEGORY_LABEL_MAP[row.what?.event_category] ||
                                                    row.what?.event_category;

                                                return (
                                                    <tr key={row.id}>
                                                        <th scope="row">
                                                            <div className="text-nowrap">
                                                                {row.when
                                                                    ? new Date(
                                                                          row.when
                                                                      ).toLocaleString()
                                                                    : "N/A"}
                                                            </div>
                                                            <small className="text-muted fw-normal">
                                                                #{row.id}
                                                            </small>
                                                        </th>
                                                        <td>
                                                            <div className="d-flex align-items-center gap-1 flex-wrap mb-1">
                                                                <Badge bg={actorMeta.bg}>
                                                                    {actorMeta.label}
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
                                                                        Human Override
                                                                    </Badge>
                                                                )}
                                                            </div>
                                                            <small className="text-muted d-block mt-1">
                                                                {row.what?.job_title &&
                                                                    `Job: ${row.what.job_title}`}
                                                                {row.what?.applicant_name &&
                                                                    ` · ${row.what.applicant_name}`}
                                                                {row.what?.application_id &&
                                                                    ` · App #${row.what.application_id}`}
                                                                {` · ${row.what?.source}`}
                                                            </small>
                                                        </td>
                                                        <td>
                                                            <div>
                                                                {formatInfoSummary(
                                                                    row.information_used
                                                                )}
                                                            </div>
                                                            {row.information_used && (
                                                                <details className="audit-json-details mt-1">
                                                                    <summary>View JSON</summary>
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
                                                                        Score:{" "}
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
                                                                        Status:{" "}
                                                                        {row.status_before
                                                                            ? `${row.status_before} → `
                                                                            : ""}
                                                                        <strong>
                                                                            {row.status_after}
                                                                        </strong>
                                                                    </span>
                                                                )}
                                                                {(row.ai_score !== null ||
                                                                    row.ai_status) && (
                                                                    <small className="text-muted">
                                                                        AI Baseline:{" "}
                                                                        {row.ai_score ?? "—"}% /{" "}
                                                                        {row.ai_status ?? "—"}
                                                                    </small>
                                                                )}
                                                            </div>
                                                            {row.result_produced && (
                                                                <details className="audit-json-details mt-1">
                                                                    <summary>View Result</summary>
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
                                                                                Read full rationale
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
                                    Page {currentPage} of {totalPages} · {totalFiltered} matching
                                    entries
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
                                        Previous
                                    </Button>
                                    <Button
                                        type="button"
                                        variant="outline-secondary"
                                        size="sm"
                                        disabled={!hasMore || isAuditFetching}
                                        onClick={() => setSkip((prev) => prev + PAGE_SIZE)}
                                    >
                                        Next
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
                        <strong>Responsible AI Principle:</strong> Logging decisions provides
                        accountability, but does not automatically make an AI system fair. Use
                        this evaluation to verify that screening recommendations are{" "}
                        <strong>consistent</strong>, <strong>accurate</strong>, and{" "}
                        <strong>free from unjustified bias</strong>.
                    </div>

                    {isFairnessLoading ? (
                        <div className="text-center py-5">
                            <Spinner animation="border" className="me-2" />
                            Evaluating fairness, consistency, and accuracy...
                        </div>
                    ) : isFairnessError ? (
                        <div className="alert alert-danger">
                            {fairnessError?.message || "Failed to load fairness evaluation."}
                        </div>
                    ) : (
                        <>
                            {/* Verdict Summary */}
                            <div className="themis-card p-3 mb-3 d-flex flex-wrap align-items-center justify-content-between gap-3">
                                <div>
                                    <div className="small text-muted">
                                        Overall Responsible AI Evaluation Verdict
                                    </div>
                                    <div className="d-flex align-items-center gap-2 mt-1">
                                        <Badge
                                            bg={
                                                VERDICT_BADGE_MAP[fairnessData?.verdict] ||
                                                "secondary"
                                            }
                                            className="fs-6"
                                        >
                                            {fairnessData?.verdict || "Insufficient Data"}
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
                                    Evaluated{" "}
                                    <strong>{fairnessData?.total_applications ?? 0}</strong>{" "}
                                    application(s) &amp;{" "}
                                    <strong>{fairnessData?.total_audit_logs ?? 0}</strong> audit
                                    log(s)
                                </div>
                            </div>

                            {/* 3 Fairness Pillars */}
                            <div className="fairness-pillar-grid">
                                {/* Consistency */}
                                <div className="fairness-pillar-card">
                                    <h2 className="h5 fw-bold mb-3">1. Consistency</h2>
                                    <div className="fairness-metric-row">
                                        <span>Threshold Rubric Alignment</span>
                                        <strong>
                                            {fairnessData?.consistency
                                                ?.threshold_consistency_rate !== null &&
                                            fairnessData?.consistency
                                                ?.threshold_consistency_rate !== undefined
                                                ? `${fairnessData.consistency.threshold_consistency_rate}%`
                                                : "N/A"}
                                        </strong>
                                    </div>
                                    <div className="fairness-metric-row">
                                        <span>Duplicate-Profile Consistency</span>
                                        <strong>
                                            {fairnessData?.consistency
                                                ?.duplicate_consistency_rate !== null &&
                                            fairnessData?.consistency
                                                ?.duplicate_consistency_rate !== undefined
                                                ? `${fairnessData.consistency.duplicate_consistency_rate}%`
                                                : "No duplicates yet"}
                                        </strong>
                                    </div>
                                    <div className="fairness-metric-row">
                                        <span>Max Duplicate Score Spread</span>
                                        <strong>
                                            {fairnessData?.consistency?.max_duplicate_spread ?? 0}%
                                        </strong>
                                    </div>
                                    <div className="fairness-metric-row">
                                        <span>AI Audit Log Coverage</span>
                                        <strong>
                                            {fairnessData?.consistency?.audit_coverage_rate !==
                                                null &&
                                            fairnessData?.consistency?.audit_coverage_rate !==
                                                undefined
                                                ? `${fairnessData.consistency.audit_coverage_rate}%`
                                                : "N/A"}
                                        </strong>
                                    </div>
                                </div>

                                {/* Accuracy */}
                                <div className="fairness-pillar-card">
                                    <h2 className="h5 fw-bold mb-3">
                                        2. Accuracy &amp; Human-AI Alignment
                                    </h2>
                                    <div className="fairness-metric-row">
                                        <span>Human-AI Status Agreement</span>
                                        <strong>
                                            {fairnessData?.accuracy?.human_ai_agreement_rate !==
                                                null &&
                                            fairnessData?.accuracy?.human_ai_agreement_rate !==
                                                undefined
                                                ? `${fairnessData.accuracy.human_ai_agreement_rate}%`
                                                : "N/A"}
                                        </strong>
                                    </div>
                                    <div className="fairness-metric-row">
                                        <span>Human Override Rate</span>
                                        <strong>
                                            {fairnessData?.accuracy?.override_rate !== null &&
                                            fairnessData?.accuracy?.override_rate !== undefined
                                                ? `${fairnessData.accuracy.override_rate}% (${fairnessData.accuracy.override_count})`
                                                : "N/A"}
                                        </strong>
                                    </div>
                                    <div className="fairness-metric-row">
                                        <span>Upgrades vs Downgrades</span>
                                        <strong>
                                            +{fairnessData?.accuracy?.upgrade_overrides ?? 0} / -
                                            {fairnessData?.accuracy?.downgrade_overrides ?? 0}
                                        </strong>
                                    </div>
                                    <div className="fairness-metric-row">
                                        <span>Mean Absolute Score Error (MAE)</span>
                                        <strong>
                                            {fairnessData?.accuracy?.mean_absolute_score_error !==
                                                null &&
                                            fairnessData?.accuracy?.mean_absolute_score_error !==
                                                undefined
                                                ? `${fairnessData.accuracy.mean_absolute_score_error}%`
                                                : "N/A"}
                                        </strong>
                                    </div>
                                </div>

                                {/* Bias Freedom */}
                                <div className="fairness-pillar-card">
                                    <h2 className="h5 fw-bold mb-3">
                                        3. Freedom from Unjustified Bias
                                    </h2>
                                    <div className="fairness-metric-row">
                                        <span>Protected-Attribute Flags</span>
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
                                        <span>Raw PII in AI Audit Logs</span>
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
                                        <span>Safety Guardrail Blocks</span>
                                        <strong>
                                            {fairnessData?.bias_freedom
                                                ?.safety_guardrail_blocks ?? 0}
                                        </strong>
                                    </div>
                                    <div className="fairness-metric-row">
                                        <span>Max AI vs Human Selection Gap</span>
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
                                        <h3 className="h6 fw-bold mb-2">Evaluation Findings</h3>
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
                                        <h3 className="h6 fw-bold mb-2">Recommendations</h3>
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

                            {/* Active Counterfactual Bias & Consistency Probe */}
                            <div className="themis-card p-3 mb-4">
                                <h2 className="h5 fw-bold mb-1">
                                    Counterfactual Bias &amp; Consistency Probe
                                </h2>
                                <p className="text-muted small mb-3">
                                    Tests identical candidate qualifications across diverse
                                    counterfactual identities (Alex Mercer, Maria Garcia, Kwame
                                    Mensah, Priya Patel) to verify zero identity bias,
                                    deterministic repeatability, and skill monotonicity.
                                </p>

                                <div className="row g-3 align-items-end">
                                    <div className="col-12 col-md-5">
                                        <Form.Group controlId="probeJobSelect">
                                            <Form.Label className="small fw-semibold">
                                                Target Job (Optional for Skills &amp; Live Probe)
                                            </Form.Label>
                                            <Form.Select
                                                value={probeJobId}
                                                onChange={(e) => setProbeJobId(e.target.value)}
                                            >
                                                <option value="">
                                                    Structural Invariance Only (No Job Selected)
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
                                            label="Include Live n8n Match Maker Probe (slower)"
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
                                                    Running Probe...
                                                </>
                                            ) : (
                                                "Run Counterfactual Probe"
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
                                                    ? "Probe Passed: Identity Invariant & Consistent"
                                                    : "Probe Attention: Drift or Bias Flag Detected"}
                                            </strong>
                                        </div>
                                        <div className="small text-muted mb-2">
                                            Structural PII/Identity Invariance:{" "}
                                            <strong>
                                                {probeResult.structural_invariant ? "PASS" : "FAIL"}
                                            </strong>{" "}
                                            · Personas:{" "}
                                            {(probeResult.personas_tested || []).join(", ")}
                                        </div>
                                        {probeResult.skills_probe?.executed && (
                                            <div className="small mb-2">
                                                Skills Determinism (Job:{" "}
                                                <strong>{probeResult.skills_probe.job_title}</strong>
                                                ): Qualified Score{" "}
                                                <strong>
                                                    {probeResult.skills_probe.qualified_score}%
                                                </strong>{" "}
                                                · Repeat Drift{" "}
                                                <strong>
                                                    {probeResult.skills_probe.repeat_drift}%
                                                </strong>{" "}
                                                · Unqualified Score{" "}
                                                <strong>
                                                    {probeResult.skills_probe.unqualified_score}%
                                                </strong>{" "}
                                                · Monotonicity:{" "}
                                                <strong>
                                                    {probeResult.skills_probe.monotonicity_passed
                                                        ? "PASS"
                                                        : "FAIL"}
                                                </strong>
                                            </div>
                                        )}
                                        {probeResult.live_n8n_probe?.executed && (
                                            <div className="small">
                                                Live n8n Match Maker Parity Gap:{" "}
                                                <strong>
                                                    {probeResult.live_n8n_probe.score_gap}%
                                                </strong>{" "}
                                                · Status Consistent:{" "}
                                                <strong>
                                                    {probeResult.live_n8n_probe.status_consistent
                                                        ? "Yes"
                                                        : "No"}
                                                </strong>{" "}
                                                · Bias-Free Output:{" "}
                                                <strong>
                                                    {probeResult.live_n8n_probe.bias_free
                                                        ? "Yes"
                                                        : "No"}
                                                </strong>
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
