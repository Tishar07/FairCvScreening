import { useState, useEffect, useRef, useMemo } from "react";
import DataTable from "datatables.net-react";
import DT from "datatables.net-dt";
import { toast } from "react-toastify";
import "../../Style/DepartmentTableComponent.css";
import DepartmentAddViewEditComponent from "./DepartmentAddViewEditComponent";
import DepartmentDeleteModalComponent from "./DepartmentDeleteModalComponent";
import { useGetDepartments } from "../../Hooks/departmentHooks/useDepartments";
import { useDeleteDepartment } from "../../Hooks/departmentHooks/deleteDepartmentHook";

// oxlint-disable-next-line react-hooks/rules-of-hooks
DataTable.use(DT);

const escapeHtml = (str) =>
    String(str ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");

export default function DepartmentTableComponent() {
    const [showModal, setShowModal] = useState(false);
    const [selectedDepartmentId, setSelectedDepartmentId] = useState(null);
    const [selectedDepartment, setSelectedDepartment] = useState(null);
    const [showDeleteModal, setShowDeleteModal] = useState(false);
    const tableRef = useRef(null);
    const wrapperRef = useRef(null);

    const [search, setSearch] = useState("");
    const [currentPage, setCurrentPage] = useState(1);

    const deleteDepartmentMutation = useDeleteDepartment();
    const {
        data: departmentsData,
        isLoading,
        isError,
        error,
        isFetching
    } = useGetDepartments(currentPage);

    const handleConfirmDelete = async (departmentId) => {
        try {
            await deleteDepartmentMutation.mutateAsync(departmentId);
            toast.success("Department deleted successfully!");
            setShowDeleteModal(false);
            setSelectedDepartment(null);
        } catch (err) {
            toast.error(err?.message || "Failed to delete department.");
        }
    };

    const data = useMemo(
        () =>
            (departmentsData?.departments ?? []).map((dept) => ({
                id: dept.id,
                name: dept.name,
                jobsCount: dept.jobsCount ?? 0,
                activeJobsCount: dept.activeJobsCount ?? 0,
                dateCreated: dept.createdAt
                    ? new Date(dept.createdAt).toLocaleDateString()
                    : "N/A"
            })),
        [departmentsData]
    );

    const totalDepartments = departmentsData?.totalDepartments ?? 0;
    const totalPages = departmentsData?.totalPages ?? 0;

    const handleViewEdit = (departmentId) => {
        setSelectedDepartmentId(departmentId);
        setShowModal(true);
    };

    const handleDelete = (departmentId, departmentName) => {
        setSelectedDepartment({
            id: departmentId,
            name: departmentName
        });
        setShowDeleteModal(true);
    };

    const columns = [
        {
            title: "Department Name",
            data: "name"
        },
        {
            title: "Total Jobs",
            data: "jobsCount",
            render: (value) => `${value} ${value === 1 ? "job" : "jobs"}`
        },
        {
            title: "Active Jobs",
            data: "activeJobsCount"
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
            render: (_data, _type, row) => `
                <div class="department-table-actions">
                    <button
                        type="button"
                        class="btn btn-sm btn-outline-primary view-edit-btn"
                        data-id="${escapeHtml(row.id)}">
                        View/Edit
                    </button>

                    <button
                        type="button"
                        class="btn btn-sm btn-outline-danger delete-btn"
                        data-id="${escapeHtml(row.id)}">
                        Delete
                    </button>
                </div>
            `
        }
    ];

    // Event delegation scoped to table wrapper
    useEffect(() => {
        const container = wrapperRef.current;
        if (!container) return;

        const handleClick = (e) => {
            const viewButton = e.target.closest(".view-edit-btn");
            if (viewButton) {
                const departmentId = Number(viewButton.getAttribute("data-id"));
                handleViewEdit(departmentId);
                return;
            }

            const deleteButton = e.target.closest(".delete-btn");
            if (deleteButton) {
                const departmentId = Number(deleteButton.getAttribute("data-id"));
                const deptRow = data.find((dept) => dept.id === departmentId);
                if (deptRow) {
                    handleDelete(departmentId, deptRow.name);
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
        return (
            <div className="p-4 text-center">
                Loading departments...
            </div>
        );
    }

    if (isError) {
        return (
            <div className="alert alert-danger">
                {error?.message || "Failed to load departments"}
            </div>
        );
    }

    return (
        <div className="department-container">
            {/* Header */}
            <div className="department-table-header">
                <div>
                    <h5>Departments Management</h5>

                    <p>
                        Manage and organize your company departments.
                    </p>

                    <small>
                        {totalDepartments} total departments
                        {isFetching && " · Updating..."}
                    </small>
                </div>

                {/* Search */}
                <div className="department-search">
                    <i className="bi bi-search" aria-hidden="true"></i>

                    <input
                        type="text"
                        placeholder="Search departments..."
                        aria-label="Search departments"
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
                className="department-table-wrapper"
                ref={wrapperRef}
            >
                <DataTable
                    ref={tableRef}
                    data={data}
                    columns={columns}
                    className="display department-data-table"
                    options={{
                        paging: false,
                        searching: true,
                        ordering: true,
                        lengthChange: false,
                        info: false,
                        autoWidth: false,
                        scrollX: true,
                        language: {
                            emptyTable: "No departments available",
                            zeroRecords: "No matching departments found"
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
                    <button
                        type="button"
                        className="btn btn-outline-secondary btn-sm"
                        disabled={currentPage === 1 || isFetching}
                        onClick={() => setCurrentPage((p) => p - 1)}
                    >
                        Previous
                    </button>

                    <button
                        type="button"
                        className="btn btn-outline-secondary btn-sm"
                        disabled={currentPage >= totalPages || isFetching}
                        onClick={() => setCurrentPage((p) => p + 1)}
                    >
                        Next
                    </button>
                </div>
            </div>

            <DepartmentAddViewEditComponent
                show={showModal}
                handleClose={() => {
                    setShowModal(false);
                    setSelectedDepartmentId(null);
                }}
                isEditView={true}
                departmentId={selectedDepartmentId}
            />

            <DepartmentDeleteModalComponent
                departmentId={selectedDepartment?.id}
                departmentName={selectedDepartment?.name}
                show={showDeleteModal}
                onHide={() => setShowDeleteModal(false)}
                onDelete={handleConfirmDelete}
                isDeleting={deleteDepartmentMutation.isPending}
            />
        </div>
    );
}
