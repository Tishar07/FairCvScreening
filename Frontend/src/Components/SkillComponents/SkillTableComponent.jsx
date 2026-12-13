import { useState, useEffect, useRef, useMemo } from "react";
import DataTable from "datatables.net-react";
import DT from "datatables.net-dt";
import { toast } from "react-toastify";
import "../../Style/SkillTableComponent.css";
import SkillAddViewEditComponent from "./SkillAddViewEditComponent";
import SkillDeleteModalComponent from "./SkillDeleteModalComponent";
import { useGetSkills } from "../../Hooks/skillHooks/useSkills";
import { useDeleteSkill } from "../../Hooks/skillHooks/deleteSkillHook";

// oxlint-disable-next-line react-hooks/rules-of-hooks
DataTable.use(DT);

const escapeHtml = (str) =>
    String(str ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");

export default function SkillTableComponent() {
    const [showModal, setShowModal] = useState(false);
    const [selectedSkillId, setSelectedSkillId] = useState(null);
    const [selectedSkill, setSelectedSkill] = useState(null);
    const [showDeleteModal, setShowDeleteModal] = useState(false);
    const tableRef = useRef(null);
    const wrapperRef = useRef(null);

    const [search, setSearch] = useState("");
    const [currentPage, setCurrentPage] = useState(1);

    const deleteSkillMutation = useDeleteSkill();
    const {
        data: skillsData,
        isLoading,
        isError,
        error,
        isFetching
    } = useGetSkills(currentPage);

    const handleConfirmDelete = async (skillId) => {
        try {
            await deleteSkillMutation.mutateAsync(skillId);
            toast.success("Skill deleted successfully!");
            setShowDeleteModal(false);
            setSelectedSkill(null);
        } catch (err) {
            toast.error(err?.message || "Failed to delete skill.");
        }
    };

    const data = useMemo(
        () =>
            (skillsData?.skills ?? []).map((skill) => ({
                id: skill.id,
                name: skill.name,
                jobsCount: skill.jobsCount ?? 0,
                dateCreated: skill.createdAt
                    ? new Date(skill.createdAt).toLocaleDateString()
                    : "N/A"
            })),
        [skillsData]
    );

    const totalSkills = skillsData?.totalSkills ?? 0;
    const totalPages = skillsData?.totalPages ?? 0;

    const handleViewEdit = (skillId) => {
        setSelectedSkillId(skillId);
        setShowModal(true);
    };

    const handleDelete = (skillId, skillName) => {
        setSelectedSkill({
            id: skillId,
            name: skillName
        });
        setShowDeleteModal(true);
    };

    const columns = [
        {
            title: "Skill Name",
            data: "name"
        },
        {
            title: "Linked Jobs",
            data: "jobsCount",
            render: (value) => `${value} ${value === 1 ? "job" : "jobs"}`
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
                <div class="skill-table-actions">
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
                const skillId = Number(viewButton.getAttribute("data-id"));
                handleViewEdit(skillId);
                return;
            }

            const deleteButton = e.target.closest(".delete-btn");
            if (deleteButton) {
                const skillId = Number(deleteButton.getAttribute("data-id"));
                const skillRow = data.find((skill) => skill.id === skillId);
                if (skillRow) {
                    handleDelete(skillId, skillRow.name);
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
                Loading skills...
            </div>
        );
    }

    if (isError) {
        return (
            <div className="alert alert-danger">
                {error?.message || "Failed to load skills"}
            </div>
        );
    }

    return (
        <div className="skill-container">
            {/* Header */}
            <div className="skill-table-header">
                <div>
                    <h5>Skills Management</h5>

                    <p>
                        Manage and organize the skills used for job matching.
                    </p>

                    <small>
                        {totalSkills} total skills
                        {isFetching && " · Updating..."}
                    </small>
                </div>

                {/* Search */}
                <div className="skill-search">
                    <i className="bi bi-search" aria-hidden="true"></i>

                    <input
                        type="text"
                        placeholder="Search skills..."
                        aria-label="Search skills"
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
                className="skill-table-wrapper"
                ref={wrapperRef}
            >
                <DataTable
                    ref={tableRef}
                    data={data}
                    columns={columns}
                    className="display skill-data-table"
                    options={{
                        paging: false,
                        searching: true,
                        ordering: true,
                        lengthChange: false,
                        info: false,
                        autoWidth: false,
                        scrollX: true,
                        language: {
                            emptyTable: "No skills available",
                            zeroRecords: "No matching skills found"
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

            <SkillAddViewEditComponent
                show={showModal}
                handleClose={() => {
                    setShowModal(false);
                    setSelectedSkillId(null);
                }}
                isEditView={true}
                skillId={selectedSkillId}
            />

            <SkillDeleteModalComponent
                skillId={selectedSkill?.id}
                skillName={selectedSkill?.name}
                show={showDeleteModal}
                onHide={() => setShowDeleteModal(false)}
                onDelete={handleConfirmDelete}
                isDeleting={deleteSkillMutation.isPending}
            />
        </div>
    );
}
