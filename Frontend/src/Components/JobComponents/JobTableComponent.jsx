import { useState, useEffect, useRef } from "react";
import DataTable from "datatables.net-react";
import DT from "datatables.net-dt";
import "../../Style/JobTableComponent.css";
import JobAddViewEditComponent from "./JobAddViewEditComponent";
import { useGetJobs, useJobs } from "../../Hooks/jobHooks/useJobs";
import { useDebouncedValue } from "../../Hooks/useDebouncedValue";
import DeleteModalComponent from "./JobDeleteModelComponent";
import { useDeleteJob } from "../../Hooks/jobHooks/deleteJobHook";
import { useLanguage } from "../../Hooks/useLanguage";
import { getDataTableLanguage } from "../../i18n/dataTableLocale";


DataTable.use(DT);

const formatDateMMDDYYYY = (value, fallback) => {
    if (!value) return fallback;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return fallback;
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    const year = date.getFullYear();
    return `${month}/${day}/${year}`;
};

export default function JobTableComponent() {
    const { language, t } = useLanguage();
    const [showModal, setShowModal] = useState(false);
    const [selectedJobId, setSelectedJobId] = useState(null);
    const [selectedJob, setSelectedJob] = useState(null);
    const [showDeleteModal, setShowDeleteModal] = useState(false);
    const tableRef = useRef(null);
    const wrapperRef = useRef(null);

    const [search, setSearch] = useState("");
    const [currentPage, setCurrentPage] = useState(1);
    const debouncedSearch = useDebouncedValue(search, 300, () => setCurrentPage(1));
    
    const deleteJobMutation = useDeleteJob();
    const {
        data: jobsData,
        isLoading,
        isError,
        error,
        isFetching
    } = useGetJobs(currentPage, debouncedSearch);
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
        dateCreated: formatDateMMDDYYYY(job.createdAt, t("common.na"))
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
            title: t("jobs.colTitle"),
            data: "title"
        },
        {
            title: t("jobs.colLevel"),
            data: "level",
            render: (val, type) => {
                if (type !== "display") return val;
                const key = `jobs.level.${val}`;
                const translated = t(key);
                return translated === key ? val : translated;
            }
        },
        {
            title: t("jobs.colExperience"),
            data: "experience",
            render: (data) => t("jobs.yearsSuffix", { count: data })
        },
        {
            title: t("jobs.colLocation"),
            data: "location"
        },
        {
            title: t("jobs.colOpenings"),
            data: "openings"
        },
        {
            title: t("jobs.colDepartment"),
            data: "department"
        },
        {
            title: t("jobs.colDateCreated"),
            data: "dateCreated"
        },
        {
            title: t("jobs.colActions"),
            data: null,
            orderable: false,
            searchable: false,
            render: (data, type, row) => `
                <div class="job-table-actions">
                    <button
                        type="button"
                        class="btn btn-sm btn-outline-primary view-edit-btn"
                        data-id="${row.id}">
                        ${t("jobs.viewEdit")}
                    </button>

                    <button
                        type="button"
                        class="btn btn-sm btn-outline-danger delete-btn"
                        data-id="${row.id}">
                        ${t("common.delete")}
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
                {t("jobs.loading")}
            </div>
        );
    }

    // Error state
    if (isError) {
        return (
            <div className="alert alert-danger">
                {error?.message || t("jobs.loadError")}
            </div>
        );
    }

    return (
        <div className="job-container">

            {/* Header */}
            <div className="job-table-header">

                <div>
                    <h5>{t("jobs.tableTitle")}</h5>

                    <p>
                        {t("jobs.tableSubtitle")}
                    </p>

                    <small>
                        {t("jobs.totalCount", { count: totalJobs })}
                        {isFetching && t("jobs.updating")}
                    </small>
                </div>

                {/* Search */}
                <div className="job-search">

                    <i className="bi bi-search"></i>

                    <input
                        type="text"
                        placeholder={t("jobs.searchPlaceholder")}
                        aria-label={t("jobs.searchAria")}
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                    />

                    {search && (
                        <button
                            type="button"
                            onClick={() => setSearch("")}
                            className="clear-search"
                            aria-label={t("jobs.clearSearchAria")}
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
                    key={language}
                    ref={tableRef}
                    data={data}
                    columns={columns}
                    className="display job-data-table"
                    options={{
                        paging: false,
                        searching: false,
                        ordering: true,
                        lengthChange: false,
                        info: false,
                        autoWidth: false,
                        scrollX: true,

                        language: getDataTableLanguage(t, {
                            emptyTable: t("jobs.emptyTable"),
                            zeroRecords: t("jobs.zeroRecords")
                        }),

                        dom: "rt"
                    }}
                />

            </div>

            {/* Server-side pagination */}
            <div className="d-flex justify-content-between align-items-center mt-3">

                <small>
                    {t("common.pageOf", { page: currentPage, total: totalPages || 1 })}
                </small>

                <div className="d-flex gap-2">

                    {/* Previous */}
                    <button
                        type="button"
                        className="btn btn-outline-secondary btn-sm"
                        disabled={currentPage === 1 || isFetching}
                        onClick={() => setCurrentPage(p => p - 1)}
                    >
                        {t("common.previous")}
                    </button>

                    {/* Next */}
                    <button
                        type="button"
                        className="btn btn-outline-secondary btn-sm"
                        disabled={currentPage >= totalPages || isFetching}
                        onClick={() => setCurrentPage(p => p + 1)}
                    >
                        {t("common.next")}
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