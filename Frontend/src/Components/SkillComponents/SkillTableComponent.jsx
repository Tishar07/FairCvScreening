import { useState, useEffect, useRef, useMemo } from "react";
import DataTable from "datatables.net-react";
import DT from "datatables.net-dt";
import { toast } from "react-toastify";
import "../../Style/SkillTableComponent.css";
import SkillAddViewEditComponent from "./SkillAddViewEditComponent";
import SkillDeleteModalComponent from "./SkillDeleteModalComponent";
import { useGetSkills } from "../../Hooks/skillHooks/useSkills";
import { useDebouncedValue } from "../../Hooks/useDebouncedValue";
import { useDeleteSkill } from "../../Hooks/skillHooks/deleteSkillHook";
import { useLanguage } from "../../Hooks/useLanguage";
import { getDataTableLanguage } from "../../i18n/dataTableLocale";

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
    const { language, t } = useLanguage();
    const [showModal, setShowModal] = useState(false);
    const [selectedSkillId, setSelectedSkillId] = useState(null);
    const [selectedSkill, setSelectedSkill] = useState(null);
    const [showDeleteModal, setShowDeleteModal] = useState(false);
    const tableRef = useRef(null);
    const wrapperRef = useRef(null);

    const [search, setSearch] = useState("");
    const [currentPage, setCurrentPage] = useState(1);
    const debouncedSearch = useDebouncedValue(search, 300, () => setCurrentPage(1));

    const deleteSkillMutation = useDeleteSkill();
    const {
        data: skillsData,
        isLoading,
        isError,
        error,
        isFetching
    } = useGetSkills(currentPage, debouncedSearch);

    const handleConfirmDelete = async (skillId) => {
        try {
            await deleteSkillMutation.mutateAsync(skillId);
            toast.success(t("skills.deletedToast"));
            setShowDeleteModal(false);
            setSelectedSkill(null);
        } catch (err) {
            toast.error(err?.message || t("skills.deleteFailedToast"));
        }
    };

    const data = useMemo(
        () =>
            (skillsData?.skills ?? []).map((skill) => ({
                id: skill.id,
                name: skill.name,
                jobsCount: skill.jobsCount ?? 0,
                dateCreated: skill.createdAt
                    ? new Date(skill.createdAt).toLocaleDateString(language)
                    : t("common.na")
            })),
        [skillsData, language, t]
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
            title: t("skills.colName"),
            data: "name"
        },
        {
            title: t("skills.colLinkedJobs"),
            data: "jobsCount",
            render: (value) => t("skills.jobsCount", { count: value })
        },
        {
            title: t("skills.colDateCreated"),
            data: "dateCreated"
        },
        {
            title: t("skills.colActions"),
            data: null,
            orderable: false,
            searchable: false,
            render: (_data, _type, row) => `
                <div class="skill-table-actions">
                    <button
                        type="button"
                        class="btn btn-sm btn-outline-primary view-edit-btn"
                        data-id="${escapeHtml(row.id)}">
                        ${escapeHtml(t("skills.viewEdit"))}
                    </button>

                    <button
                        type="button"
                        class="btn btn-sm btn-outline-danger delete-btn"
                        data-id="${escapeHtml(row.id)}">
                        ${escapeHtml(t("common.delete"))}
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
                {t("skills.loading")}
            </div>
        );
    }

    if (isError) {
        return (
            <div className="alert alert-danger">
                {error?.message || t("skills.loadError")}
            </div>
        );
    }

    return (
        <div className="skill-container">
            {/* Header */}
            <div className="skill-table-header">
                <div>
                    <h5>{t("skills.tableTitle")}</h5>

                    <p>
                        {t("skills.tableSubtitle")}
                    </p>

                    <small>
                        {t("skills.totalCount", { count: totalSkills })}
                        {isFetching && t("skills.updating")}
                    </small>
                </div>

                {/* Search */}
                <div className="skill-search">
                    <i className="bi bi-search" aria-hidden="true"></i>

                    <input
                        type="text"
                        placeholder={t("skills.searchPlaceholder")}
                        aria-label={t("skills.searchAria")}
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                    />

                    {search && (
                        <button
                            type="button"
                            onClick={() => setSearch("")}
                            className="clear-search"
                            aria-label={t("skills.clearSearchAria")}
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
                    key={language}
                    ref={tableRef}
                    data={data}
                    columns={columns}
                    className="display skill-data-table"
                    options={{
                        paging: false,
                        searching: false,
                        ordering: true,
                        lengthChange: false,
                        info: false,
                        autoWidth: false,
                        scrollX: true,
                        language: getDataTableLanguage(t, {
                            emptyTable: t("skills.emptyTable"),
                            zeroRecords: t("skills.zeroRecords")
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
                    <button
                        type="button"
                        className="btn btn-outline-secondary btn-sm"
                        disabled={currentPage === 1 || isFetching}
                        onClick={() => setCurrentPage((p) => p - 1)}
                    >
                        {t("common.previous")}
                    </button>

                    <button
                        type="button"
                        className="btn btn-outline-secondary btn-sm"
                        disabled={currentPage >= totalPages || isFetching}
                        onClick={() => setCurrentPage((p) => p + 1)}
                    >
                        {t("common.next")}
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
