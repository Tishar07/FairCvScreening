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
import { useCreateJob, useUpdateJob } from "../../Hooks/jobHooks/createUpdateJobHook";
import { toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import "../../Style/JobAddViewEditComponent.css";
import JobApplicantsTablePanel from "./JobApplicantsTablePanel";
import JobFormStatsPanel from "./JobFormStatsPanel";

const EDIT_TABS = [
    { id: "details", label: "Job Details", icon: "bi-briefcase" },
    { id: "applicants", label: "Applicants", icon: "bi-people" },
    { id: "stats", label: "Stats", icon: "bi-bar-chart-line" }
];

const IMPORTANCE_WEIGHTS = {
    Required: 5,
    Preferred: 3,
    "Nice to have": 2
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
    const updateJobMutation = useUpdateJob();
    const createJob = useCreateJob();
    const formRef = useRef(null);
    const tabRefs = useRef([]);

    const [activeTab, setActiveTab] = useState("details");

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

    const [selectedSkill, setSelectedSkill] = useState("");
    const [importance, setImportance] = useState("Required");
    const [skills, setSkills] = useState(() =>
        isEditView && jobDetails?.skills
            ? jobDetails.skills
                  .map((skill) => ({
                      name: skill.name,
                      id: Number(skill.skill_id),
                      weight: Number(skill.weight),
                      importance: skill.importance
                  }))
                  .sort((a, b) => b.weight - a.weight)
            : []
    );

    const handleAddSkill = () => {
        const skill = skillOptions.find((s) => String(s.id) === String(selectedSkill));

        if (!skill) {
            toast.error("Please select a valid skill.");
            return;
        }

        if (skills.some((s) => Number(s.id) === Number(skill.id))) {
            toast.warning("This skill has already been added.");
            return;
        }

        const weight = IMPORTANCE_WEIGHTS[importance];

        setSkills((prev) =>
            [
                ...prev,
                {
                    name: skill.name,
                    id: Number(skill.id),
                    weight,
                    importance
                }
            ].sort((a, b) => b.weight - a.weight)
        );

        setSelectedSkill("");
        setImportance("Required");
    };

    const handleRemoveSkill = (id) => {
        setSkills((prev) => prev.filter((s) => s.id !== id));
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
            skillsId: skills.map((skill) => ({
                name: skill.name,
                id: Number(skill.id),
                weight: Number(skill.weight),
                importance: skill.importance
            }))
        };

        if (isEditView) {
            updateJobMutation.mutate(
                { jobId: jobId, jobData: jobData },
                {
                    onSuccess: () => {
                        toast.success("Job updated successfully!");
                        handleClose();
                    },
                    onError: (err) => {
                        toast.error(err.message || "Failed to update job.");
                    }
                }
            );
        } else {
            createJob.mutate(jobData, {
                onSuccess: () => {
                    toast.success("Job created successfully!");
                    handleClose();
                },
                onError: (err) => {
                    toast.error(
                        err.response?.data?.detail || err.message || "Failed to create job."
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
                        aria-label="Job form sections"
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
                                    <span>{tab.label}</span>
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
                            <span>Loading job details...</span>
                        </div>
                    )}

                    {isEditView && isJobError && (
                        <div className="alert alert-danger">
                            {jobError?.message || "Failed to load job details"}
                        </div>
                    )}

                    {/* Title */}
                    <Form.Group controlId="jobTitleInput">
                        <Form.Label>Title</Form.Label>
                        <Form.Control
                            type="text"
                            placeholder="Enter title"
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            required
                        />
                    </Form.Group>

                    {/* Description */}
                    <Form.Group className="mt-3" controlId="jobDescriptionInput">
                        <Form.Label>Description</Form.Label>
                        <Form.Control
                            as="textarea"
                            rows={6}
                            placeholder="Write your job description."
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            required
                        />
                    </Form.Group>

                    {/* Department */}
                    <Form.Group className="mt-3" controlId="jobDepartmentSelect">
                        <Form.Label>Department</Form.Label>

                        {isError ? (
                            <p className="text-danger">
                                Failed to load departments: {error.message}
                            </p>
                        ) : (
                            <Form.Select
                                value={departmentId}
                                onChange={(e) => setDepartmentId(e.target.value)}
                                disabled={isLoading}
                                required
                            >
                                <option value="">
                                    {isLoading ? "Loading departments..." : "Select Department"}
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
                        <Form.Label>Required Skills</Form.Label>

                        <div className="d-flex gap-2">
                            <Form.Select
                                value={selectedSkill}
                                onChange={(e) => setSelectedSkill(e.target.value)}
                                disabled={isSkillsLoading || isSkillsError}
                                aria-label="Select skill"
                            >
                                <option value="">
                                    {isSkillsLoading
                                        ? "Loading Skills..."
                                        : isSkillsError
                                          ? "Failed to load skills"
                                          : "Select Skill"}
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
                                value={importance}
                                onChange={(e) => setImportance(e.target.value)}
                                aria-label="Select skill importance"
                            >
                                <option value="Required">Required (5)</option>
                                <option value="Preferred">Preferred (3)</option>
                                <option value="Nice to have">Nice to have (2)</option>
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
                                Add
                            </Button>
                        </div>
                    </Form.Group>

                    {/* Selected skills */}
                    {skills.length > 0 && (
                        <Form.Group className="mt-3">
                            <Form.Label>Selected Skills ({skills.length})</Form.Label>

                            {skills.map((skill) => (
                                <div
                                    key={skill.id}
                                    className="d-flex justify-content-between align-items-center border rounded p-2 mb-2"
                                >
                                    <div>
                                        <span className="fw-semibold">{skill.name}</span>

                                        <Badge
                                            bg={
                                                skill.importance === "Required"
                                                    ? "success"
                                                    : skill.importance === "Preferred"
                                                      ? "primary"
                                                      : "secondary"
                                            }
                                            className="ms-2"
                                        >
                                            {skill.importance}
                                        </Badge>

                                        <Badge bg="info" text="dark" className="ms-2">
                                            Weight: {skill.weight}
                                        </Badge>
                                    </div>

                                    <Button
                                        variant="outline-danger"
                                        size="sm"
                                        type="button"
                                        onClick={() => handleRemoveSkill(skill.id)}
                                    >
                                        Remove
                                    </Button>
                                </div>
                            ))}
                        </Form.Group>
                    )}

                    {/* Location */}
                    <Form.Group className="mt-3" controlId="jobLocationInput">
                        <Form.Label>Location</Form.Label>
                        <Form.Control
                            type="text"
                            placeholder="Enter Location"
                            value={location}
                            onChange={(e) => setLocation(e.target.value)}
                            required
                        />
                    </Form.Group>

                    {/* Level */}
                    <Form.Group className="mt-3" controlId="jobLevelSelect">
                        <Form.Label>Level</Form.Label>

                        <Form.Select
                            value={level}
                            onChange={(e) => setLevel(e.target.value)}
                            required
                        >
                            <option value="">Select Level</option>
                            <option value="Senior">Senior</option>
                            <option value="Mid">Mid</option>
                            <option value="Junior">Junior</option>
                            <option value="Internship">Internship</option>
                        </Form.Select>
                    </Form.Group>

                    {/* Number of openings */}
                    <Form.Group className="mt-3" controlId="jobOpeningsInput">
                        <Form.Label>Number of Openings</Form.Label>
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
                        <Form.Label>Experience Required (Years)</Form.Label>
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
                    Close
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
                            ? "Updating..."
                            : "Creating..."
                        : isEditView
                          ? "Update Job"
                          : "Create Job"}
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
                    {isEditView ? `Edit Job${title ? ` — ${title}` : ""}` : "Create Job"}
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
