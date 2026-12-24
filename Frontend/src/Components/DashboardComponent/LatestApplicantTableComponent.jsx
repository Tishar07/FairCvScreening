import { useEffect, useMemo, useRef, useState } from "react";
import DataTable from "datatables.net-react";
import DT from "datatables.net-dt";
import { toast } from "react-toastify";
import { Link } from "react-router-dom";

import "datatables.net-dt/css/dataTables.dataTables.css";
import "../../Style/LatestApplicantTableComponent.css";

import ApplicationAddViewEditComponent from "../ApplicationComponents/ApplicationAddViewEditComponent";
import ApplicationDeleteModalComponent from "../ApplicationComponents/ApplicationDeleteModalComponent";
import { useDeleteApplicant } from "../../Hooks/applicantHooks/deleteApplicantHook";

// oxlint-disable-next-line react-hooks/rules-of-hooks
DataTable.use(DT);

const escapeHtml = (str) =>
    String(str ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");

const statusClassMap = {
    shortlisted: "applicant-status-badge--shortlisted",
    rejected: "applicant-status-badge--rejected",
    pending: "applicant-status-badge--pending"
};

export default function LatestApplicantTableComponent({
    latestApplicants = [],
    isLoading = false
}) {
    const tableRef = useRef(null);
    const wrapperRef = useRef(null);

    const [showModal, setShowModal] = useState(false);
    const [selectedApplicationId, setSelectedApplicationId] = useState(null);
    const [showDeleteModal, setShowDeleteModal] = useState(false);
    const [selectedApplicant, setSelectedApplicant] = useState(null);

    const deleteApplicantMutation = useDeleteApplicant();

    const data = useMemo(
        () =>
            latestApplicants.map((item) => ({
                applicationId: item.applicationId,
                applicantId: item.applicantId,
                name: item.name || `Applicant #${item.applicantId}`,
                jobTitle: item.jobTitle || `Job #${item.jobId}`,
                score: item.score ?? 0,
                status: item.status || "Pending"
            })),
        [latestApplicants]
    );

    const handleConfirmDelete = async (applicantId) => {
        try {
            await deleteApplicantMutation.mutateAsync(applicantId);
            toast.success("Application deleted successfully!");
            setShowDeleteModal(false);
            setSelectedApplicant(null);
        } catch (err) {
            toast.error(err?.message || "Failed to delete application.");
        }
    };

    useEffect(() => {
        const container = wrapperRef.current;
        if (!container) return;

        const handleClick = (event) => {
            const viewButton = event.target.closest(".view-btn");
            if (viewButton) {
                const applicationId = Number(viewButton.dataset.applicationId);
                setSelectedApplicationId(applicationId);
                setShowModal(true);
                return;
            }

            const deleteButton = event.target.closest(".delete-btn");
            if (deleteButton) {
                const applicantId = Number(deleteButton.dataset.applicantId);
                const row = data.find((item) => item.applicantId === applicantId);
                if (row) {
                    setSelectedApplicant({
                        applicantId,
                        name: row.name
                    });
                    setShowDeleteModal(true);
                }
            }
        };

        container.addEventListener("click", handleClick, true);
        return () => {
            container.removeEventListener("click", handleClick, true);
        };
    }, [data]);

    useEffect(() => {
        const table = tableRef.current?.dt();
        if (table) {
            table.clear();
            table.rows.add(data);
            table.draw();
        }
    }, [data]);

    const columns = [
        {
            data: "name",
            width: "28%",
            className: "text-start",
            render: (value, type) => (type === "display" ? escapeHtml(value) : value)
        },
        {
            data: "jobTitle",
            width: "25%",
            className: "text-start",
            render: (value, type) => (type === "display" ? escapeHtml(value) : value)
        },
        {
            data: "score",
            width: "14%",
            className: "text-start",
            render: (value, type) => {
                if (type !== "display") return value;
                return `<span class="applicant-score-badge">${escapeHtml(value)}%</span>`;
            }
        },
        {
            data: "status",
            width: "15%",
            className: "text-start",
            render: (value, type) => {
                if (type !== "display") return value;
                const key = String(value || "").toLowerCase();
                const statusClass = statusClassMap[key] || "applicant-status-badge--default";
                return `<span class="applicant-status-badge ${statusClass}">${escapeHtml(value)}</span>`;
            }
        },
        {
            data: "applicationId",
            width: "18%",
            className: "text-start",
            orderable: false,
            searchable: false,
            render: (_id, type, row) => {
                if (type !== "display") return row.applicationId;
                return `
                    <div class="applicant-actions-group">
                        <button
                            type="button"
                            class="view-btn applicant-action-btn applicant-action-btn--view"
                            data-application-id="${escapeHtml(row.applicationId)}"
                        >
                            View
                        </button>

                        <button
                            type="button"
                            class="delete-btn applicant-action-btn applicant-action-btn--delete"
                            data-applicant-id="${escapeHtml(row.applicantId)}"
                        >
                            Delete
                        </button>
                    </div>
                `;
            }
        }
    ];

    return (
        <div
            className="themis-card"
            style={{
                boxSizing: "border-box",
                padding: "20px",
                width: "100%",
                overflow: "hidden"
            }}
        >
            <div
                style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: "20px"
                }}
            >
                <div>
                    <h5
                        style={{
                            color: "var(--text-strong)",
                            margin: 0,
                            fontWeight: 600
                        }}
                    >
                        Latest Applicants
                    </h5>

                    <small style={{ color: "var(--text-muted)" }}>
                        Recently screened candidates
                    </small>
                </div>

                <Link
                    to="/ManageApplications"
                    className="btn btn-sm btn-outline-primary"
                >
                    View All Applications
                </Link>
            </div>

            {isLoading ? (
                <div className="py-4 text-center" style={{ color: "var(--text-muted)" }}>
                    Loading latest applicants...
                </div>
            ) : (
                <div ref={wrapperRef} style={{ width: "100%", overflowX: "auto" }}>
                    <DataTable
                        ref={tableRef}
                        data={data}
                        columns={columns}
                        options={{
                            paging: false,
                            searching: false,
                            ordering: true,
                            info: false,
                            autoWidth: false,
                            scrollX: false,
                            order: [],
                            language: {
                                emptyTable: "No screened applicants yet."
                            }
                        }}
                        className="display faircv-table"
                    >
                        <thead>
                            <tr>
                                <th>Applicant</th>
                                <th>Job Applied</th>
                                <th>Match Score</th>
                                <th>Status</th>
                                <th>Actions</th>
                            </tr>
                        </thead>
                    </DataTable>
                </div>
            )}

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
                applicantId={selectedApplicant?.applicantId}
                applicantName={selectedApplicant?.name}
                show={showDeleteModal}
                onHide={() => {
                    setShowDeleteModal(false);
                    setSelectedApplicant(null);
                }}
                onDelete={handleConfirmDelete}
                isDeleting={deleteApplicantMutation.isPending}
            />
        </div>
    );
}
