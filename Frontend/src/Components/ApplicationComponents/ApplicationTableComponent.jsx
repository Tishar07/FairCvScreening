import { useState, useEffect, useRef, useMemo } from "react";
import DataTable from "datatables.net-react";
import DT from "datatables.net-dt";
import "../../Style/ApplicationTableComponent.css";
import ApplicationAddViewEditComponent from "./ApplicationAddViewEditComponent";
import ApplicationDeleteModalComponent from "./ApplicationDeleteModalComponent";
import { useGetApplications } from "../../Hooks/applicantHooks/useApplicants";
import { useDeleteApplicant } from "../../Hooks/applicantHooks/deleteApplicantHook";
import { toast } from "react-toastify";

// oxlint-disable-next-line react-hooks/rules-of-hooks
DataTable.use(DT);

const PAGE_SIZE = 10;

const escapeHtml = (str) =>
    String(str ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");

const statusClassMap = {
    shortlisted: "application-status-pill--shortlisted",
    rejected: "application-status-pill--rejected",
    pending: "application-status-pill--pending"
};

export default function ApplicationTableComponent() {
    const [showModal, setShowModal] = useState(false);
    const [selectedApplicationId, setSelectedApplicationId] = useState(null);
    const [selectedApplication, setSelectedApplication] = useState(null);
    const [showDeleteModal, setShowDeleteModal] = useState(false);
    const tableRef = useRef(null);
    const wrapperRef = useRef(null);

    const [search, setSearch] = useState("");
    const [skip, setSkip] = useState(0);

    const deleteApplicantMutation = useDeleteApplicant();
    const {
        data: applicationsData,
        isLoading,
        isError,
        error,
        isFetching
    } = useGetApplications(skip, PAGE_SIZE);

    const handleConfirmDelete = async (applicantId) => {
        try {
            await deleteApplicantMutation.mutateAsync(applicantId);
            toast.success("Application deleted successfully!");
            setShowDeleteModal(false);
            setSelectedApplication(null);
        } catch (err) {
            toast.error(err?.message || "Failed to delete application.");
        }
    };

    const data = useMemo(
        () =>
            (applicationsData?.items ?? []).map((item) => {
                const fullName =
                    [item.firstName, item.lastName].filter(Boolean).join(" ").trim() ||
                    `Applicant #${item.applicant_id}`;

                return {
                    id: item.id,
                    applicantId: item.applicant_id,
                    name: fullName,
                    email: item.email || "N/A",
                    phone: item.phone || "N/A",
                    jobTitle: item.jobTitle || `Job #${item.job_id}`,
                    score: item.score ?? 0,
                    status: item.status || "Pending",
                    dateApplied: item.created_at
                        ? new Date(item.created_at).toLocaleDateString()
                        : "N/A"
                };
            }),
        [applicationsData]
    );

    const totalApplications = applicationsData?.total ?? data.length;
    const hasMore = Boolean(applicationsData?.has_more);
    const currentPage = Math.floor(skip / PAGE_SIZE) + 1;
    const totalPages = applicationsData?.total
        ? Math.max(1, Math.ceil(applicationsData.total / PAGE_SIZE))
        : hasMore
          ? currentPage + 1
          : currentPage;

    const handleViewEdit = (applicationId) => {
        setSelectedApplicationId(applicationId);
        setShowModal(true);
    };

    const handleDelete = (applicantId, applicantName) => {
        setSelectedApplication({
            applicantId,
            name: applicantName
        });
        setShowDeleteModal(true);
    };

    const columns = [
        {
            title: "Applicant Name",
            data: "name"
        },
        {
            title: "Email",
            data: "email"
        },
        {
            title: "Phone",
            data: "phone"
        },
        {
            title: "Job Applied",
            data: "jobTitle"
        },
        {
            title: "Match Score",
            data: "score",
            render: (value, type) => {
                if (type !== "display") return value;
                return `<span class="application-score-pill">${escapeHtml(value)}%</span>`;
            }
        },
        {
            title: "Status",
            data: "status",
            render: (value, type) => {
                if (type !== "display") return value;
                const key = String(value || "").toLowerCase();
                const statusClass = statusClassMap[key] || "application-status-pill--default";
                return `<span class="application-status-pill ${statusClass}">${escapeHtml(value)}</span>`;
            }
        },
        {
            title: "Date Applied",
            data: "dateApplied"
        },
        {
            title: "Actions",
            data: null,
            orderable: false,
            searchable: false,
            render: (_data, _type, row) => `
                <div class="application-table-actions">
                    <button
                        type="button"
                        class="btn btn-sm btn-outline-primary view-edit-btn"
                        data-id="${escapeHtml(row.id)}">
                        View/Edit
                    </button>

                    <button
                        type="button"
                        class="btn btn-sm btn-outline-danger delete-btn"
                        data-applicant-id="${escapeHtml(row.applicantId)}">
                        Delete
                    </button>
                </div>
            `
        }
    ];

    // Event delegation scoped to the table wrapper
    useEffect(() => {
        const container = wrapperRef.current;
        if (!container) return;

        const handleClick = (e) => {
            const viewButton = e.target.closest(".view-edit-btn");
            if (viewButton) {
                const applicationId = Number(viewButton.getAttribute("data-id"));
                handleViewEdit(applicationId);
                return;
            }

            const deleteButton = e.target.closest(".delete-btn");
            if (deleteButton) {
                const applicantId = Number(deleteButton.getAttribute("data-applicant-id"));
                const row = data.find((item) => item.applicantId === applicantId);
                if (row) {
                    handleDelete(applicantId, row.name);
                }
            }
        };

        container.addEventListener("click", handleClick, true);
        return () => {
            container.removeEventListener("click", handleClick, true);
        };
    }, [data]);

    // Custom search
    useEffect(() => {
        const table = tableRef.current?.dt();
        if (table) {
            table.search(search).draw();
        }
    }, [search]);

    // Update DataTable when API data changes
    useEffect(() => {
        const table = tableRef.current?.dt();
        if (table) {
            table.clear();
            table.rows.add(data);
            table.draw();
        }
    }, [data]);

    if (isLoading) {
        return <div className="p-4 text-center">Loading applications...</div>;
    }

    if (isError) {
        return (
            <div className="alert alert-danger">
                {error?.message || "Failed to load applications"}
            </div>
        );
    }

    return (
        <div className="application-container">
            {/* Header */}
            <div className="application-table-header">
                <div>
                    <h5 id="applications-table-heading">Applications Management</h5>

                    <p>Manage and review submitted candidate applications.</p>

                    <small>
                        {totalApplications} total applications
                        {isFetching && " · Updating..."}
                    </small>
                </div>

                {/* Search */}
                <div className="application-search">
                    <i className="bi bi-search" aria-hidden="true"></i>

                    <input
                        type="text"
                        placeholder="Search applications..."
                        aria-label="Search applications"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                    />

                    {search && (
                        <button
                            type="button"
                            onClick={() => setSearch("")}
                            className="clear-search"
                            aria-label="Clear search"
                        >
                            <i className="bi bi-x-lg" aria-hidden="true"></i>
                        </button>
                    )}
                </div>
            </div>

            {/* Table */}
            <div
                className="application-table-wrapper"
                ref={wrapperRef}
                tabIndex={0}
                role="region"
                aria-labelledby="applications-table-heading"
            >
                <DataTable
                    ref={tableRef}
                    data={data}
                    columns={columns}
                    className="display application-data-table"
                    options={{
                        paging: false,
                        searching: true,
                        ordering: true,
                        lengthChange: false,
                        info: false,
                        autoWidth: false,
                        scrollX: true,
                        language: {
                            emptyTable: "No applications available",
                            zeroRecords: "No matching applications found"
                        },
                        dom: "rt"
                    }}
                />
            </div>

            {/* Server-side pagination */}
            <div className="d-flex justify-content-between align-items-center mt-3">
                <small>
                    Page {currentPage} of {totalPages}
                </small>

                <div className="d-flex gap-2">
                    <button
                        type="button"
                        className="btn btn-outline-secondary btn-sm"
                        disabled={skip === 0 || isFetching}
                        onClick={() => setSkip((prev) => Math.max(0, prev - PAGE_SIZE))}
                    >
                        Previous
                    </button>

                    <button
                        type="button"
                        className="btn btn-outline-secondary btn-sm"
                        disabled={!hasMore || isFetching}
                        onClick={() => setSkip((prev) => prev + PAGE_SIZE)}
                    >
                        Next
                    </button>
                </div>
            </div>

            <ApplicationAddViewEditComponent
                show={showModal}
                handleClose={() => {
                    setShowModal(false);
                    setSelectedApplicationId(null);
                }}
                isEditView={true}
                applicationId={selectedApplicationId}
            />

            <ApplicationDeleteModalComponent
                applicantId={selectedApplication?.applicantId}
                applicantName={selectedApplication?.name}
                show={showDeleteModal}
                onHide={() => setShowDeleteModal(false)}
                onDelete={handleConfirmDelete}
                isDeleting={deleteApplicantMutation.isPending}
            />
        </div>
    );
}
