import { useState, useEffect, useRef } from "react";
import DataTable from "datatables.net-react";
import DT from "datatables.net-dt";
import "../../Style/JobTableComponent.css";
import JobAddViewEditComponent from "./JobAddViewEditComponent";
import { useGetJobs, useJobs } from "../../Hooks/jobHooks/useJobs";
import DeleteModalComponent from "./JobDeleteModelComponent";
import { useDeleteJob } from "../../Hooks/jobHooks/deleteJobHook";


DataTable.use(DT);

export default function JobTableComponent() {
    const [showModal, setShowModal] = useState(false);
    const [selectedJobId, setSelectedJobId] = useState(null);
    const [selectedJob, setSelectedJob] = useState(null);
    const [showDeleteModal, setShowDeleteModal] = useState(false);
    const tableRef = useRef(null);
    const wrapperRef = useRef(null);

    const [search, setSearch] = useState("");
    const [currentPage, setCurrentPage] = useState(1);
    
    const deleteJobMutation = useDeleteJob();
    const {
        data: jobsData,
        isLoading,
        isError,
        error,
        isFetching
    } = useGetJobs(currentPage);
    //Delete Job call
    const handleConfirmDelete = async (jobId) => {
        try {
            await deleteJobMutation.mutateAsync(jobId);

            setShowDeleteModal(false);
            setSelectedJob(null);

        } catch (error) {
            console.error("Failed to delete job:", error);
        }
    };
    // Transform API data
    
    const data = (jobsData?.jobs ?? []).map(job => ({
        
        id: job.id,
        title: job.title,
        level: job.level,
        experience: job.experienceRequired,
        location: job.location,
        openings: job.numOpenings,
        department: job.department,
        dateCreated: job.createdAt
            ? new Date(job.createdAt).toLocaleDateString()
            : "N/A"
    }));
    console.log(data);

    const totalJobs = jobsData?.totalJobs ?? 0;
    const totalPages = jobsData?.totalPages ?? 0;

    // View/Edit handler
    const handleViewEdit = (jobId) => {
        console.log("View/Edit Job:", jobId);
        setSelectedJobId(jobId);
        setShowModal(true)
    };

    // Delete handler
    const handleDelete = (jobId, jobTitle) => {
        setSelectedJob({
            id: jobId,
            title: jobTitle
        });
        setShowDeleteModal(true);
    };

    // DataTable columns
    const columns = [
        {
            title: "Job Title",
            data: "title"
        },
        {
            title: "Level",
            data: "level"
        },
        {
            title: "Experience",
            data: "experience",
            render: (data) => `${data} years`
        },
        {
            title: "Location",
            data: "location"
        },
        {
            title: "Openings",
            data: "openings"
        },
        {
            title: "Department",
            data: "department"
        },
        {
            title: "Date Created",
            data: "dateCreated"
        },
        {
            title: "Actions",
            data: null,
            orderable: false,
            searchable: false,
            render: (data, type, row) => `
                <div class="job-table-actions">
                    <button
                        type="button"
                        class="btn btn-sm btn-outline-primary view-edit-btn"
                        data-id="${row.id}">
                        View/Edit
                    </button>

                    <button
                        type="button"
                        class="btn btn-sm btn-outline-danger delete-btn"
                        data-id="${row.id}">
                        Delete
                    </button>
                </div>
            `
        }
    ];

    // Event delegation for DataTable buttons
    useEffect(() => {

        const handleClick = (e) => {
            // View/Edit button
            const viewButton = e.target.closest(".view-edit-btn");
            if (viewButton) {
                const jobId = Number(viewButton.getAttribute("data-id"));
                handleViewEdit(jobId);
                return;
            }

            // Delete button
            const deleteButton = e.target.closest(".delete-btn");
            if (deleteButton) {
                const jobId = Number(deleteButton.getAttribute("data-id"));
                const jobRow = data.find(job=> job.id == jobId);
                if (jobRow) {
                    handleDelete(jobId, jobRow.title);
                }
            }
        };

        // Capture clicks before other handlers
        document.addEventListener("click", handleClick, true);
        return () => {
            document.removeEventListener("click", handleClick, true);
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

    }, [jobsData]);

    // Loading state
    if (isLoading) {
        return (
            <div className="p-4 text-center">
                Loading jobs...
            </div>
        );
    }

    // Error state
    if (isError) {
        return (
            <div className="alert alert-danger">
                {error?.message || "Failed to load jobs"}
            </div>
        );
    }

    return (
        <div className="job-container">

            {/* Header */}
            <div className="job-table-header">

                <div>
                    <h5>Jobs Management</h5>

                    <p>
                        Manage and monitor your created job listings.
                    </p>

                    <small>
                        {totalJobs} total jobs
                        {isFetching && " · Updating..."}
                    </small>
                </div>

                {/* Search */}
                <div className="job-search">

                    <i className="bi bi-search"></i>

                    <input
                        type="text"
                        placeholder="Search jobs..."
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
                            <i className="bi bi-x-lg"></i>
                        </button>
                    )}

                </div>

            </div>

            {/* Table */}
            <div
                className="job-table-wrapper"
                ref={wrapperRef}
            >

                <DataTable
                    ref={tableRef}
                    data={data}
                    columns={columns}
                    className="display job-data-table"
                    options={{
                        paging: false,
                        searching: true,
                        ordering: true,
                        lengthChange: false,
                        info: false,
                        autoWidth: false,
                        scrollX: true,

                        language: {
                            emptyTable: "No jobs available",
                            zeroRecords: "No matching jobs found"
                        },

                        dom: "rt"
                    }}
                />

            </div>

            {/* Server-side pagination */}
            <div className="d-flex justify-content-between align-items-center mt-3">

                <small>
                    Page {currentPage} of {totalPages || 1}
                </small>

                <div className="d-flex gap-2">

                    {/* Previous */}
                    <button
                        type="button"
                        className="btn btn-outline-secondary btn-sm"
                        disabled={currentPage === 1 || isFetching}
                        onClick={() => setCurrentPage(p => p - 1)}
                    >
                        Previous
                    </button>

                    {/* Next */}
                    <button
                        type="button"
                        className="btn btn-outline-secondary btn-sm"
                        disabled={currentPage >= totalPages || isFetching}
                        onClick={() => setCurrentPage(p => p + 1)}
                    >
                        Next
                    </button>

                </div>

            </div>
            <JobAddViewEditComponent
                show={showModal}
                handleClose={() => {
                    setShowModal(false);
                    setSelectedJobId(null);}
                }
                isEditView={true}
                jobId={selectedJobId}
            />
            <DeleteModalComponent
                jobId={selectedJob?.id}
                jobTitle={selectedJob?.title}
                show={showDeleteModal}
                onHide={() => setShowDeleteModal(false)}
                onDelete={handleConfirmDelete}
                isDeleting={deleteJobMutation.isPending}
            />
        </div>
    );
}