import { useMemo, useState } from "react";
import Form from "react-bootstrap/Form";
import Spinner from "react-bootstrap/Spinner";
import { useLanguage } from "../../Hooks/useLanguage";

const PAGE_SIZE = 8;

const STATUS_CLASS_MAP = {
    pending: "job-applicants-status-pill--pending",
    shortlisted: "job-applicants-status-pill--shortlisted",
    rejected: "job-applicants-status-pill--rejected"
};

function formatDate(isoDate, locale, naLabel) {
    if (!isoDate) return naLabel;
    const parsed = new Date(isoDate);
    if (Number.isNaN(parsed.getTime())) return naLabel;
    return parsed.toLocaleDateString(locale);
}

export default function JobApplicantsTablePanel({
    applications = [],
    isLoading = false,
    isError = false,
    error = null
}) {
    const { language, t, statusLabel } = useLanguage();
    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState("ALL");
    const [sortField, setSortField] = useState("created_at");
    const [sortDir, setSortDir] = useState("desc");
    const [page, setPage] = useState(1);

    const rows = useMemo(
        () =>
            applications.map((item) => {
                const fullName =
                    [item.firstName, item.lastName].filter(Boolean).join(" ").trim() ||
                    `Applicant #${item.applicant_id}`;

                return {
                    id: item.id,
                    applicantId: item.applicant_id,
                    name: fullName,
                    email: item.email || "N/A",
                    phone: item.phone || "N/A",
                    score: Number(item.score ?? 0),
                    status: item.status || "Pending",
                    createdAtRaw: item.created_at || "",
                    createdAtMs: item.created_at ? new Date(item.created_at).getTime() : 0,
                    dateApplied: formatDate(item.created_at, language, t("common.na"))
                };
            }),
        [applications, language, t]
    );

    const filteredAndSortedRows = useMemo(() => {
        const q = search.trim().toLowerCase();

        const filtered = rows.filter((row) => {
            if (
                statusFilter !== "ALL" &&
                row.status.toLowerCase() !== statusFilter.toLowerCase()
            ) {
                return false;
            }
            if (!q) return true;
            return (
                row.name.toLowerCase().includes(q) ||
                row.email.toLowerCase().includes(q) ||
                row.phone.toLowerCase().includes(q) ||
                row.status.toLowerCase().includes(q)
            );
        });

        const dir = sortDir === "asc" ? 1 : -1;
        return [...filtered].sort((a, b) => {
            if (sortField === "score") {
                return (a.score - b.score) * dir;
            }
            if (sortField === "created_at") {
                return (a.createdAtMs - b.createdAtMs) * dir;
            }
            if (sortField === "status") {
                return a.status.localeCompare(b.status) * dir;
            }
            return a.name.localeCompare(b.name) * dir;
        });
    }, [rows, search, statusFilter, sortField, sortDir]);

    const totalPages = Math.max(1, Math.ceil(filteredAndSortedRows.length / PAGE_SIZE));
    const safePage = Math.min(page, totalPages);
    const pagedRows = filteredAndSortedRows.slice(
        (safePage - 1) * PAGE_SIZE,
        safePage * PAGE_SIZE
    );

    const handleSort = (field) => {
        setPage(1);
        if (sortField === field) {
            setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
        } else {
            setSortField(field);
            setSortDir(field === "created_at" || field === "score" ? "desc" : "asc");
        }
    };

    const getAriaSort = (field) => {
        if (sortField !== field) return "none";
        return sortDir === "asc" ? "ascending" : "descending";
    };

    const getSortIcon = (field) => {
        if (sortField !== field) return "bi-arrow-down-up";
        return sortDir === "asc" ? "bi-sort-up" : "bi-sort-down";
    };

    if (isLoading) {
        return (
            <div className="py-5 text-center text-muted">
                <Spinner animation="border" size="sm" className="me-2" />
                {t("jobs.applicantsLoading")}
            </div>
        );
    }

    if (isError) {
        return (
            <div className="alert alert-danger mb-0">
                {error?.message || t("jobs.applicantsError")}
            </div>
        );
    }

    return (
        <div>
            <div className="job-applicants-controls">
                <div>
                    <h6 id="job-applicants-table-heading" className="mb-0 fw-semibold">
                        {t("jobs.applicantsHeading", { count: rows.length })}
                    </h6>
                    <small className="text-muted">
                        {t("jobs.applicantsMatching", { count: filteredAndSortedRows.length })}
                    </small>
                </div>

                <div className="d-flex flex-wrap align-items-center gap-2">
                    <div className="job-applicants-search">
                        <i className="bi bi-search" aria-hidden="true"></i>
                        <input
                            type="text"
                            placeholder={t("jobs.applicantsSearchPh")}
                            aria-label={t("jobs.applicantsSearchAria")}
                            value={search}
                            onChange={(e) => {
                                setSearch(e.target.value);
                                setPage(1);
                            }}
                        />
                        {search && (
                            <button
                                type="button"
                                className="job-applicants-clear-btn"
                                aria-label={t("jobs.clearApplicantSearchAria")}
                                onClick={() => {
                                    setSearch("");
                                    setPage(1);
                                }}
                            >
                                <i className="bi bi-x-lg" aria-hidden="true"></i>
                            </button>
                        )}
                    </div>

                    <Form.Select
                        aria-label={t("jobs.filterStatusAria")}
                        className="job-applicants-filter-select"
                        value={statusFilter}
                        onChange={(e) => {
                            setStatusFilter(e.target.value);
                            setPage(1);
                        }}
                    >
                        <option value="ALL">{t("jobs.allStatuses")}</option>
                        <option value="Pending">{t("status.Pending")}</option>
                        <option value="Shortlisted">{t("status.Shortlisted")}</option>
                        <option value="Rejected">{t("status.Rejected")}</option>
                    </Form.Select>
                </div>
            </div>

            <div
                className="job-applicants-table-wrapper"
                tabIndex={0}
                role="region"
                aria-labelledby="job-applicants-table-heading"
            >
                <table className="job-applicants-table">
                    <caption className="visually-hidden">
                        {t("jobs.applicantsCaption")}
                    </caption>
                    <thead>
                        <tr>
                            <th scope="col" aria-sort={getAriaSort("name")}>
                                <button
                                    type="button"
                                    className="job-applicants-sort-btn"
                                    onClick={() => handleSort("name")}
                                >
                                    {t("jobs.colApplicant")}
                                    <i
                                        className={`bi ${getSortIcon("name")}`}
                                        aria-hidden="true"
                                    ></i>
                                </button>
                            </th>
                            <th scope="col">{t("apps.colEmail")}</th>
                            <th scope="col">{t("apps.colPhone")}</th>
                            <th scope="col" aria-sort={getAriaSort("score")}>
                                <button
                                    type="button"
                                    className="job-applicants-sort-btn"
                                    onClick={() => handleSort("score")}
                                >
                                    {t("apps.colScore")}
                                    <i
                                        className={`bi ${getSortIcon("score")}`}
                                        aria-hidden="true"
                                    ></i>
                                </button>
                            </th>
                            <th scope="col" aria-sort={getAriaSort("status")}>
                                <button
                                    type="button"
                                    className="job-applicants-sort-btn"
                                    onClick={() => handleSort("status")}
                                >
                                    {t("common.status")}
                                    <i
                                        className={`bi ${getSortIcon("status")}`}
                                        aria-hidden="true"
                                    ></i>
                                </button>
                            </th>
                            <th scope="col" aria-sort={getAriaSort("created_at")}>
                                <button
                                    type="button"
                                    className="job-applicants-sort-btn"
                                    onClick={() => handleSort("created_at")}
                                >
                                    {t("apps.colDate")}
                                    <i
                                        className={`bi ${getSortIcon("created_at")}`}
                                        aria-hidden="true"
                                    ></i>
                                </button>
                            </th>
                        </tr>
                    </thead>

                    <tbody>
                        {pagedRows.length === 0 ? (
                            <tr>
                                <td colSpan={6} className="text-center text-muted py-4">
                                    {rows.length === 0
                                        ? t("jobs.emptyApplicants")
                                        : t("jobs.noMatchingApplicants")}
                                </td>
                            </tr>
                        ) : (
                            pagedRows.map((row) => {
                                const statusKey = row.status.toLowerCase();
                                const statusClass =
                                    STATUS_CLASS_MAP[statusKey] ||
                                    "job-applicants-status-pill--default";

                                return (
                                    <tr key={row.id}>
                                        <th scope="row">{row.name}</th>
                                        <td data-label={t("apps.colEmail")}>{row.email}</td>
                                        <td data-label={t("apps.colPhone")}>{row.phone}</td>
                                        <td data-label={t("apps.colScore")}>
                                            <span className="job-applicants-score-pill">
                                                {row.score}%
                                            </span>
                                        </td>
                                        <td data-label={t("common.status")}>
                                            <span
                                                className={`job-applicants-status-pill ${statusClass}`}
                                            >
                                                {statusLabel(row.status)}
                                            </span>
                                        </td>
                                        <td data-label={t("apps.colDate")}>{row.dateApplied}</td>
                                    </tr>
                                );
                            })
                        )}
                    </tbody>
                </table>
            </div>

            {totalPages > 1 && (
                <div className="d-flex justify-content-between align-items-center mt-3">
                    <small className="text-muted">
                        {t("common.pageOf", { page: safePage, total: totalPages })}
                    </small>
                    <div className="d-flex gap-2">
                        <button
                            type="button"
                            className="btn btn-outline-secondary btn-sm"
                            disabled={safePage <= 1}
                            onClick={() => setPage((p) => Math.max(1, p - 1))}
                        >
                            {t("common.previous")}
                        </button>
                        <button
                            type="button"
                            className="btn btn-outline-secondary btn-sm"
                            disabled={safePage >= totalPages}
                            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                        >
                            {t("common.next")}
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
