import DataTable from "datatables.net-react";
import DT from "datatables.net-dt";

import "datatables.net-dt/css/dataTables.dataTables.css";
import "../../Style/LatestApplicantTableComponent.css";

import { useEffect } from "react";

DataTable.use(DT);

const data = [
    { id: 1, name: "John Doe", score: 85, status: "Pending" },
    { id: 2, name: "Jane Smith", score: 72, status: "Pending" },
    { id: 3, name: "Alex Brown", score: 91, status: "Pending" },
    { id: 4, name: "Sebra Loni", score: 76, status: "Shortlisted" }
];

const statusClassMap = {
    Shortlisted: "applicant-status-badge--shortlisted",
    Rejected: "applicant-status-badge--rejected",
    Pending: "applicant-status-badge--pending"
};

export default function LatestApplicantTableComponent() {

    useEffect(() => {

        const handleClick = (event) => {
            const viewButton = event.target.closest(".view-btn");
            const deleteButton = event.target.closest(".delete-btn");

            if (viewButton) {
                const applicantId = viewButton.dataset.id;
                console.log("View applicant:", applicantId);
            }

            if (deleteButton) {
                const applicantId = deleteButton.dataset.id;

                if (window.confirm("Are you sure you want to delete this applicant?")) {
                    console.log("Delete applicant:", applicantId);
                }
            }
        };

        document.addEventListener("click", handleClick);

        return () => {
            document.removeEventListener("click", handleClick);
        };

    }, []);

    const columns = [
        {
            data: "name",
            width: "40%",
            className: "text-start"
        },
        {
            data: "score",
            width: "15%",
            className: "text-start",
            render: (value, type) => {

                if (type !== "display") return value;

                return `
                    <span class="applicant-score-badge">
                        ${value}%
                    </span>
                `;
            }
        },
        {
            data: "status",
            width: "20%",
            className: "text-start",
            render: (value, type) => {

                if (type !== "display") return value;

                const statusClass = statusClassMap[value] || "applicant-status-badge--default";

                return `
                    <span class="applicant-status-badge ${statusClass}">
                        ${value}
                    </span>
                `;
            }
        },
        {
            data: "id",
            width: "25%",
            className: "text-start",
            orderable: false,
            searchable: false,
            render: (id, type) => {

                if (type !== "display") return id;

                return `
                    <div class="applicant-actions-group">
                        <button
                            type="button"
                            class="view-btn applicant-action-btn applicant-action-btn--view"
                            data-id="${id}"
                        >
                            View
                        </button>

                        <button
                            type="button"
                            class="delete-btn applicant-action-btn applicant-action-btn--delete"
                            data-id="${id}"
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

            {/* Header */}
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
            </div>

            {/* DataTable */}
            <div style={{ width: "100%", overflowX: "auto" }}>

                <DataTable
                    data={data}
                    columns={columns}
                    options={{
                        paging: false,
                        searching: false,
                        ordering: true,
                        info: false,
                        autoWidth: false,
                        scrollX: false,
                        order: [[1, "desc"]]
                    }}
                    className="display faircv-table"
                >
                    <thead>
                        <tr>
                            <th>Applicant</th>
                            <th>Match Score</th>
                            <th>Status</th>
                            <th>Actions</th>
                        </tr>
                    </thead>
                </DataTable>

            </div>

        </div>
    );
}
