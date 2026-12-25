import Button from "react-bootstrap/Button";
import Modal from "react-bootstrap/Modal";
import Form from "react-bootstrap/Form";
import Badge from "react-bootstrap/Badge";
import Spinner from "react-bootstrap/Spinner";
import { useState, useRef } from "react";

import { useGetDepartment } from "../../Hooks/departmentHooks/getDepartmentHooks";
import {
    useGetJobApplications,
    useGetJobDetails,
    useGetJobSkill
} from "../../Hooks/jobHooks/useJobs";
import {
    useCreateJob,
    useParseJobText,
    useUpdateJob
} from "../../Hooks/jobHooks/createUpdateJobHook";
import { toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import "../../Style/JobAddViewEditComponent.css";
import JobApplicantsTablePanel from "./JobApplicantsTablePanel";
import JobFormStatsPanel from "./JobFormStatsPanel";
import { useLanguage } from "../../Hooks/useLanguage";

const EDIT_TABS = [
    { id: "details", labelKey: "jobs.tabDetails", icon: "bi-briefcase" },
    { id: "applicants", labelKey: "jobs.tabApplicants", icon: "bi-people" },
    { id: "stats", labelKey: "jobs.tabStats", icon: "bi-bar-chart-line" }
];

const IMPORTANCE_WEIGHTS = {
    Required: 5,
    Preferred: 3,
    "Nice to have": 2
};

const normalizeImportance = (value) => {
    const cleaned = String(value ?? "").trim().toLowerCase();
    if (cleaned === "preferred") return "Preferred";
    if (cleaned === "nice to have") return "Nice to have";
    return "Required";
};

function JobModalForm({
    isEditView,
    jobId,
    jobDetails,
    isJobLoading,
    isJobError,
    jobError,
    jobApplicationsData,
    isJobApplicationsLoading,
    isJobApplicationsError,
    jobApplicationsError,
    handleClose
}) {
    const { t } = useLanguage();
    const updateJobMutation = useUpdateJob();
    const createJob = useCreateJob();
    const parseJobTextMutation = useParseJobText();
    const formRef = useRef(null);
    const tabRefs = useRef([]);

    const [activeTab, setActiveTab] = useState("details");
    const [pastedJobText, setPastedJobText] = useState("");
    const [showAiPasteBox, setShowAiPasteBox] = useState(() => !isEditView);
    const [createdAiSkills, setCreatedAiSkills] = useState([]);

    const {
        data: skillsData,
        isLoading: isSkillsLoading,
        isError: isSkillsError
    } = useGetJobSkill();

    const skillOptions =
        skillsData?.map((skill) => ({
            name: skill.name,
            id: skill.skillId
        })) ?? [];

    const { data: departmentList, isLoading, isError, error } = useGetDepartment();

    const [title, setTitle] = useState(() => (isEditView ? jobDetails?.title || "" : ""));
    const [description, setDescription] = useState(() =>
        isEditView ? jobDetails?.description || "" : ""
    );
    const [departmentId, setDepartmentId] = useState(() =>
        isEditView && jobDetails?.departmentId != null ? String(jobDetails.departmentId) : ""
    );
    const [location, setLocation] = useState(() =>
        isEditView ? jobDetails?.location || "" : ""
    );
    const [level, setLevel] = useState(() => (isEditView ? jobDetails?.level || "" : ""));
    const [numOpenings, setNumOfOpenings] = useState(() =>
        isEditView ? (jobDetails?.numOpenings ?? 1) : 1
    );
    const [experienceRequired, setExpYears] = useState(() =>
        isEditView ? (jobDetails?.experienceRequired ?? 0) : 0
    );
    const [education, setEducation] = useState(() =>
        isEditView ? jobDetails?.education || "" : ""
    );

    const [selectedSkill, setSelectedSkill] = useState("");
    const [importance, setImportance] = useState("Required");
    const [skills, setSkills] = useState(() =>
        isEditView && jobDetails?.skills
            ? jobDetails.skills
                  .map((skill) => {
                      const normalizedImp = normalizeImportance(skill.importance);
                      return {
                          name: skill.name,
                          id: Number(skill.skill_id),
                          weight: IMPORTANCE_WEIGHTS[normalizedImp],
                          importance: normalizedImp
                      };
                  })
                  .sort((a, b) => b.weight - a.weight)
            : []
    );

    const handleAddSkill = () => {
        const skill = skillOptions.find((s) => String(s.id) === String(selectedSkill));

        if (!skill) {
            toast.error(t("jobs.selectValidSkillToast"));
            return;
        }

        if (skills.some((s) => Number(s.id) === Number(skill.id))) {
            toast.warning(t("jobs.duplicateSkillToast"));
            return;
        }

        const normalizedImp = normalizeImportance(importance);
        const weight = IMPORTANCE_WEIGHTS[normalizedImp];

        setSkills((prev) =>
            [
                ...prev,
                {
                    name: skill.name,
                    id: Number(skill.id),
                    weight,
                    importance: normalizedImp
                }
            ].sort((a, b) => b.weight - a.weight)
        );

        setSelectedSkill("");
        setImportance("Required");
    };

    const handleSkillImportanceChange = (id, nextImportance) => {
        const normalizedImp = normalizeImportance(nextImportance);
        const nextWeight = IMPORTANCE_WEIGHTS[normalizedImp];

        setSkills((prev) =>
            prev.map((skill) =>
                skill.id === id
                    ? { ...skill, importance: normalizedImp, weight: nextWeight }
                    : skill
            )
        );
    };

    const handleRemoveSkill = (id) => {
        setSkills((prev) => prev.filter((s) => s.id !== id));
    };

    const handleParseJobText = () => {
        if (!pastedJobText.trim()) {
            toast.warning(t("jobs.aiPasteEmptyWarn"));
            return;
        }

        parseJobTextMutation.mutate(pastedJobText, {
            onSuccess: (parsed) => {
                if (parsed?.title) setTitle(parsed.title);
                if (parsed?.description) setDescription(parsed.description);
                if (parsed?.departmentId != null) {
                    setDepartmentId(String(parsed.departmentId));
                }
                if (parsed?.location) setLocation(parsed.location);
                if (parsed?.level) setLevel(parsed.level);
                if (parsed?.numOpenings != null) {
                    setNumOfOpenings(parsed.numOpenings);
                }
                if (parsed?.experienceRequired != null) {
                    setExpYears(parsed.experienceRequired);
                }
                if (parsed?.education) setEducation(parsed.education);

                if (Array.isArray(parsed?.skills) && parsed.skills.length > 0) {
                    const deduped = new Map();
                    for (const skill of parsed.skills) {
                        const skillId = Number(skill.id);
                        if (!skillId || deduped.has(skillId)) continue;
                        const normalizedImp = normalizeImportance(skill.importance);
                        deduped.set(skillId, {
                            name: skill.name,
                            id: skillId,
                            weight: IMPORTANCE_WEIGHTS[normalizedImp],
                            importance: normalizedImp
                        });
                    }
                    setSkills(
                        Array.from(deduped.values()).sort(
                            (a, b) => b.weight - a.weight
                        )
                    );
                }

                const createdList = Array.isArray(parsed?.createdSkills)
                    ? parsed.createdSkills
                    : [];
                setCreatedAiSkills(createdList);

                if (createdList.length > 0) {
                    toast.success(
                        t("jobs.aiFilledCreatedToast", {
                            count: createdList.length,
                            skills: createdList.join(", ")
                        })
                    );
                } else {
                    toast.success(t("jobs.aiFilledToast"));
                }

                if (parsed?.departmentName && parsed?.departmentId == null) {
                    toast.info(
                        t("jobs.aiDeptHintToast", { dept: parsed.departmentName })
                    );
                }

                if (Array.isArray(parsed?.skippedSkills) && parsed.skippedSkills.length > 0) {
                    toast.warning(
                        t("jobs.aiSkippedSkillsToast", { skills: parsed.skippedSkills.join(", ") })
                    );
                }
            },
            onError: (err) => {
                toast.error(err.message || t("jobs.aiExtractErrorToast"));
            }
        });
    };

    const handleSubmit = (e) => {
        e.preventDefault();

        const formEl = formRef.current;
        if (formEl && !formEl.checkValidity()) {
            if (isEditView && activeTab !== "details") {
                setActiveTab("details");
                window.requestAnimationFrame(() => {
                    formRef.current?.reportValidity();
                });
            } else {
                formEl.reportValidity();
            }
            return;
        }

        const jobData = {
            title,
            description,
            departmentId: Number(departmentId),
            location,
            level,
            status: jobDetails?.status || "ACTIVE",
            numOpenings: Number(numOpenings),
            experienceRequired: Number(experienceRequired),
            education: education.trim() || null,
            skillsId: skills.map((skill) => {
                const normalizedImp = normalizeImportance(skill.importance);
                return {
                    name: skill.name,
                    id: Number(skill.id),
                    weight: IMPORTANCE_WEIGHTS[normalizedImp],
                    importance: normalizedImp
                };
            })
        };

        if (isEditView) {
            updateJobMutation.mutate(
                { jobId: jobId, jobData: jobData },
                {
                    onSuccess: () => {
                        toast.success(t("jobs.updatedToast"));
                        handleClose();
                    },
                    onError: (err) => {
                        toast.error(err.message || t("jobs.updateFailedToast"));
                    }
                }
            );
        } else {
            createJob.mutate(jobData, {
                onSuccess: () => {
                    toast.success(t("jobs.createdToast"));
                    handleClose();
                },
                onError: (err) => {
                    toast.error(
                        err.response?.data?.detail || err.message || t("jobs.createFailedToast")
                    );
                }
            });
        }
    };

    const handleTabKeyDown = (e, currentIndex) => {
        let nextIndex = null;
        if (e.key === "ArrowRight") {
            nextIndex = (currentIndex + 1) % EDIT_TABS.length;
        } else if (e.key === "ArrowLeft") {
            nextIndex = (currentIndex - 1 + EDIT_TABS.length) % EDIT_TABS.length;
        } else if (e.key === "Home") {
            nextIndex = 0;
        } else if (e.key === "End") {
            nextIndex = EDIT_TABS.length - 1;
        }

        if (nextIndex !== null) {
            e.preventDefault();
            const nextTab = EDIT_TABS[nextIndex];
            setActiveTab(nextTab.id);
            tabRefs.current[nextIndex]?.focus();
        }
    };

    const totalApplicants = jobApplicationsData?.stats?.total ?? 0;

    return (
        <Form ref={formRef} onSubmit={handleSubmit} noValidate>
            <Modal.Body>
                {isEditView && (
                    <div
                        role="tablist"
                        aria-label={t("jobs.tabsAria")}
                        className="job-form-tablist"
                    >
                        {EDIT_TABS.map((tab, index) => {
                            const isSelected = activeTab === tab.id;
                            return (
                                <button
                                    key={tab.id}
                                    ref={(el) => {
                                        tabRefs.current[index] = el;
                                    }}
                                    type="button"
                                    role="tab"
                                    id={`job-tab-${tab.id}`}
                                    aria-selected={isSelected}
                                    tabIndex={isSelected ? 0 : -1}
                                    className="job-form-tab"
                                    onClick={() => setActiveTab(tab.id)}
                                    onKeyDown={(e) => handleTabKeyDown(e, index)}
                                >
                                    <i className={`bi ${tab.icon}`} aria-hidden="true"></i>
                                    <span>{t(tab.labelKey)}</span>
                                    {tab.id === "applicants" && (
                                        <span className="job-form-tab-count">
                                            {isJobApplicationsLoading ? "…" : totalApplicants}
                                        </span>
                                    )}
                                </button>
                            );
                        })}
                    </div>
                )}

                {/* Job Details Panel (kept mounted to preserve form inputs & validation) */}
                <div
                    role={isEditView ? "tabpanel" : undefined}
                    id={isEditView ? "job-panel-details" : undefined}
                    aria-labelledby={isEditView ? "job-tab-details" : undefined}
                    hidden={isEditView && activeTab !== "details"}
                >
                    {isEditView && isJobLoading && (
                        <div className="d-flex align-items-center gap-2 text-muted mb-3">
                            <Spinner animation="border" size="sm" />
                            <span>{t("jobs.loadingDetails")}</span>
                        </div>
                    )}

                    {isEditView && isJobError && (
                        <div className="alert alert-danger">
                            {jobError?.message || t("jobs.loadDetailsError")}
                        </div>
                    )}

                    {/* AI Paste-to-Fill */}
                    <div className="job-ai-paste-card">
                        <div className="job-ai-paste-header">
                            <div className="job-ai-paste-title">
                                <i className="bi bi-stars" aria-hidden="true"></i>
                                <span>{t("jobs.aiPasteTitle")}</span>
                            </div>
                            <Button
                                variant="outline-secondary"
                                size="sm"
                                type="button"
                                aria-expanded={showAiPasteBox}
                                onClick={() => setShowAiPasteBox((prev) => !prev)}
                            >
                                {showAiPasteBox ? t("jobs.aiHideBtn") : t("jobs.aiShowBtn")}
                            </Button>
                        </div>

                        {showAiPasteBox && (
                            <div className="mt-2">
                                <Form.Group controlId="jobAiPasteInput">
                                    <Form.Label className="small text-muted mb-1">
                                        {t("jobs.aiPasteHelp")}
                                    </Form.Label>
                                    <Form.Control
                                        as="textarea"
                                        rows={4}
                                        placeholder={t("jobs.aiPastePh")}
                                        value={pastedJobText}
                                        onChange={(e) => setPastedJobText(e.target.value)}
                                        disabled={parseJobTextMutation.isPending}
                                    />
                                </Form.Group>

                                <div className="d-flex flex-wrap align-items-center gap-2 mt-2">
                                    <Button
                                        variant="primary"
                                        size="sm"
                                        type="button"
                                        onClick={handleParseJobText}
                                        disabled={
                                            !pastedJobText.trim() ||
                                            parseJobTextMutation.isPending
                                        }
                                    >
                                        {parseJobTextMutation.isPending ? (
                                            <>
                                                <Spinner
                                                    animation="border"
                                                    size="sm"
                                                    className="me-2"
                                                />
                                                {t("jobs.aiExtracting")}
                                            </>
                                        ) : (
                                            <>
                                                <i
                                                    className="bi bi-magic me-1"
                                                    aria-hidden="true"
                                                ></i>
                                                {t("jobs.aiAutoFillBtn")}
                                            </>
                                        )}
                                    </Button>

                                    {pastedJobText && (
                                        <Button
                                            variant="outline-secondary"
                                            size="sm"
                                            type="button"
                                            disabled={parseJobTextMutation.isPending}
                                            onClick={() => {
                                                setPastedJobText("");
                                                setCreatedAiSkills([]);
                                            }}
                                        >
                                            {t("common.clear")}
                                        </Button>
                                    )}
                                </div>

                                {createdAiSkills.length > 0 && (
                                    <div className="mt-2 small text-success">
                                        {t("jobs.aiCreatedSkills")}{" "}
                                        {createdAiSkills.map((skillName) => (
                                            <Badge
                                                key={skillName}
                                                bg="success"
                                                className="me-1"
                                            >
                                                {skillName}
                                            </Badge>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    {/* Title */}
                    <Form.Group controlId="jobTitleInput">
                        <Form.Label>{t("jobs.titleLabel")}</Form.Label>
                        <Form.Control
                            type="text"
                            placeholder={t("jobs.titlePh")}
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            required
                        />
                    </Form.Group>

                    {/* Description */}
                    <Form.Group className="mt-3" controlId="jobDescriptionInput">
                        <Form.Label>{t("jobs.descriptionLabel")}</Form.Label>
                        <Form.Control
                            as="textarea"
                            rows={6}
                            placeholder={t("jobs.descriptionPh")}
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            required
                        />
                    </Form.Group>

                    {/* Department */}
                    <Form.Group className="mt-3" controlId="jobDepartmentSelect">
                        <Form.Label>{t("jobs.departmentLabel")}</Form.Label>

                        {isError ? (
                            <p className="text-danger">
                                {t("jobs.deptLoadError", { error: error.message })}
                            </p>
                        ) : (
                            <Form.Select
                                value={departmentId}
                                onChange={(e) => setDepartmentId(e.target.value)}
                                disabled={isLoading}
                                required
                            >
                                <option value="">
                                    {isLoading ? t("jobs.loadingDepartments") : t("jobs.selectDepartment")}
                                </option>

                                {departmentList?.map((department) => (
                                    <option key={department.id} value={department.id}>
                                        {department.name}
                                    </option>
                                ))}
                            </Form.Select>
                        )}
                    </Form.Group>

                    {/* Skills */}
                    <Form.Group className="mt-3" controlId="jobSkillsSelect">
                        <Form.Label>{t("jobs.requiredSkillsLabel")}</Form.Label>

                        <div className="job-skill-add-row">
                            <Form.Select
                                className="job-skill-select"
                                value={selectedSkill}
                                onChange={(e) => setSelectedSkill(e.target.value)}
                                disabled={isSkillsLoading || isSkillsError}
                                aria-label={t("jobs.selectSkillAria")}
                            >
                                <option value="">
                                    {isSkillsLoading
                                        ? t("jobs.loadingSkills")
                                        : isSkillsError
                                          ? t("jobs.skillsLoadError")
                                          : t("jobs.selectSkill")}
                                </option>
                                {!isSkillsLoading &&
                                    !isSkillsError &&
                                    skillOptions.map((skill) => (
                                        <option value={skill.id} key={skill.id}>
                                            {skill.name}
                                        </option>
                                    ))}
                            </Form.Select>

                            <Form.Select
                                className="job-skill-importance"
                                value={importance}
                                onChange={(e) => setImportance(e.target.value)}
                                aria-label={t("jobs.selectImportanceAria")}
                            >
                                <option value="Required">{t("jobs.importance.Required")} (5)</option>
                                <option value="Preferred">{t("jobs.importance.Preferred")} (3)</option>
                                <option value="Nice to have">{t("jobs.importance.Nice to have")} (2)</option>
                            </Form.Select>

                            <Button
                                variant="success"
                                type="button"
                                onClick={handleAddSkill}
                                disabled={
                                    !selectedSkill ||
                                    skills.some((s) => s.id === Number(selectedSkill))
                                }
                            >
                                {t("common.add")}
                            </Button>
                        </div>
                    </Form.Group>

                    {/* Selected skills */}
                    {skills.length > 0 && (
                        <Form.Group className="mt-3">
                            <Form.Label>
                                {t("jobs.selectedSkillsCount", { count: skills.length })}
                            </Form.Label>

                            {skills.map((skill) => (
                                <div
                                    key={skill.id}
                                    className="job-skill-item border rounded p-2 mb-2"
                                >
                                    <div className="d-flex flex-wrap align-items-center gap-2">
                                        <span className="fw-semibold">{skill.name}</span>

                                        <Badge
                                            bg={
                                                skill.importance === "Required"
                                                    ? "success"
                                                    : skill.importance === "Preferred"
                                                      ? "primary"
                                                      : "secondary"
                                            }
                                        >
                                            {t(`jobs.importance.${skill.importance}`)}
                                        </Badge>

                                        <Badge bg="info" text="dark">
                                            {t("jobs.weightBadge", { weight: skill.weight })}
                                        </Badge>
                                    </div>

                                    <div className="job-skill-controls">
                                        <Form.Select
                                            size="sm"
                                            className="job-skill-row-importance"
                                            aria-label={t("jobs.importanceForAria", { skill: skill.name })}
                                            value={skill.importance}
                                            onChange={(e) =>
                                                handleSkillImportanceChange(
                                                    skill.id,
                                                    e.target.value
                                                )
                                            }
                                        >
                                            <option value="Required">{t("jobs.importance.Required")} (5)</option>
                                            <option value="Preferred">{t("jobs.importance.Preferred")} (3)</option>
                                            <option value="Nice to have">
                                                {t("jobs.importance.Nice to have")} (2)
                                            </option>
                                        </Form.Select>

                                        <Button
                                            variant="outline-danger"
                                            size="sm"
                                            type="button"
                                            onClick={() => handleRemoveSkill(skill.id)}
                                        >
                                            {t("common.remove")}
                                        </Button>
                                    </div>
                                </div>
                            ))}
                        </Form.Group>
                    )}

                    {/* Location */}
                    <Form.Group className="mt-3" controlId="jobLocationInput">
                        <Form.Label>{t("jobs.locationLabel")}</Form.Label>
                        <Form.Control
                            type="text"
                            placeholder={t("jobs.locationPh")}
                            value={location}
                            onChange={(e) => setLocation(e.target.value)}
                            required
                        />
                    </Form.Group>

                    {/* Level */}
                    <Form.Group className="mt-3" controlId="jobLevelSelect">
                        <Form.Label>{t("jobs.levelLabel")}</Form.Label>

                        <Form.Select
                            value={level}
                            onChange={(e) => setLevel(e.target.value)}
                            required
                        >
                            <option value="">{t("jobs.selectLevel")}</option>
                            <option value="Senior">{t("jobs.level.Senior")}</option>
                            <option value="Mid">{t("jobs.level.Mid")}</option>
                            <option value="Junior">{t("jobs.level.Junior")}</option>
                            <option value="Internship">{t("jobs.level.Internship")}</option>
                        </Form.Select>
                    </Form.Group>

                    {/* Number of openings */}
                    <Form.Group className="mt-3" controlId="jobOpeningsInput">
                        <Form.Label>{t("jobs.openingsLabel")}</Form.Label>
                        <Form.Control
                            type="number"
                            min="1"
                            max="100"
                            value={numOpenings}
                            onChange={(e) => setNumOfOpenings(e.target.value)}
                            required
                        />
                    </Form.Group>

                    {/* Experience */}
                    <Form.Group className="mt-3" controlId="jobExperienceInput">
                        <Form.Label>{t("jobs.experienceLabel")}</Form.Label>
                        <Form.Control
                            type="number"
                            min="0"
                            max="50"
                            step="0.5"
                            value={experienceRequired}
                            onChange={(e) => setExpYears(e.target.value)}
                            required
                        />
                    </Form.Group>

                    {/* Education */}
                    <Form.Group className="mt-3" controlId="jobEducationInput">
                        <Form.Label>{t("jobs.educationLabel")}</Form.Label>
                        <Form.Control
                            type="text"
                            list="job-education-options"
                            placeholder={t("jobs.educationPh")}
                            value={education}
                            onChange={(e) => setEducation(e.target.value)}
                        />
                        <datalist id="job-education-options">
                            <option value="High School / GED" />
                            <option value="Associate's Degree" />
                            <option value="Bachelor's Degree" />
                            <option value="Master's Degree" />
                            <option value="PhD / Doctorate" />
                            <option value="No Formal Requirement" />
                        </datalist>
                    </Form.Group>
                </div>

                {/* Applicants Table Panel */}
                {isEditView && (
                    <div
                        role="tabpanel"
                        id="job-panel-applicants"
                        aria-labelledby="job-tab-applicants"
                        hidden={activeTab !== "applicants"}
                    >
                        <JobApplicantsTablePanel
                            applications={jobApplicationsData?.applications ?? []}
                            isLoading={isJobApplicationsLoading}
                            isError={isJobApplicationsError}
                            error={jobApplicationsError}
                        />
                    </div>
                )}

                {/* Stats Panel (mounted when active so Chart.js measures visible canvas) */}
                {isEditView && activeTab === "stats" && (
                    <div
                        role="tabpanel"
                        id="job-panel-stats"
                        aria-labelledby="job-tab-stats"
                    >
                        <JobFormStatsPanel
                            stats={jobApplicationsData?.stats}
                            isLoading={isJobApplicationsLoading}
                            isError={isJobApplicationsError}
                            error={jobApplicationsError}
                        />
                    </div>
                )}
            </Modal.Body>

            <Modal.Footer>
                <Button variant="secondary" type="button" onClick={handleClose}>
                    {t("common.close")}
                </Button>

                <Button
                    variant="success"
                    type="submit"
                    disabled={
                        isLoading ||
                        isError ||
                        isJobLoading ||
                        (isEditView && isJobError) ||
                        createJob.isPending ||
                        updateJobMutation.isPending
                    }
                >
                    {createJob.isPending || updateJobMutation.isPending
                        ? isEditView
                            ? t("common.updating")
                            : t("common.creating")
                        : isEditView
                          ? t("jobs.updateBtn")
                          : t("jobs.createSubmitBtn")}
                </Button>
            </Modal.Footer>
        </Form>
    );
}

export default function JobAddViewEditComponent({
    show,
    handleClose,
    isEditView = false,
    jobId = null
}) {
    const { t } = useLanguage();
    const {
        data: jobDetails,
        isLoading: isJobLoading,
        isError: isJobError,
        error: jobError
    } = useGetJobDetails(isEditView && show ? jobId : null);

    const {
        data: jobApplicationsData,
        isLoading: isJobApplicationsLoading,
        isError: isJobApplicationsError,
        error: jobApplicationsError
    } = useGetJobApplications(isEditView && show ? jobId : null);

    const title = isEditView ? jobDetails?.title || "" : "";

    return (
        <Modal
            show={show}
            onHide={handleClose}
            size={isEditView ? "xl" : "lg"}
            centered
        >
            <Modal.Header closeButton>
                <Modal.Title className="fw-bold">
                    {isEditView
                        ? `${t("jobs.modalEditTitle")}${title ? ` — ${title}` : ""}`
                        : t("jobs.modalCreateTitle")}
                </Modal.Title>
            </Modal.Header>

            {show && (
                <JobModalForm
                    key={
                        isEditView
                            ? `edit-${jobId}-${jobDetails?.id ?? "loading"}`
                            : "create"
                    }
                    isEditView={isEditView}
                    jobId={jobId}
                    jobDetails={jobDetails}
                    isJobLoading={isJobLoading}
                    isJobError={isJobError}
                    jobError={jobError}
                    jobApplicationsData={jobApplicationsData}
                    isJobApplicationsLoading={isJobApplicationsLoading}
                    isJobApplicationsError={isJobApplicationsError}
                    jobApplicationsError={jobApplicationsError}
                    handleClose={handleClose}
                />
            )}
        </Modal>
    );
}
