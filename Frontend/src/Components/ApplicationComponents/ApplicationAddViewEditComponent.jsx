import { useState, useRef, useEffect } from "react";
import Button from "react-bootstrap/Button";
import Modal from "react-bootstrap/Modal";
import Form from "react-bootstrap/Form";
import Badge from "react-bootstrap/Badge";
import Spinner from "react-bootstrap/Spinner";
import Row from "react-bootstrap/Row";
import Col from "react-bootstrap/Col";
import {
    ArrowCounterclockwise,
    CloudCheck,
    Eye,
    FileEarmarkText,
    PersonCheck,
    Stars
} from "react-bootstrap-icons";
import { useGoogleLogin as useGoogleOAuthLogin } from "@react-oauth/google";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import "../../Style/ApplicationAddViewEditComponent.css";

import CvPdfViewerModal from "./CvPdfViewerModal";

import { useGetApplicantDetails } from "../../Hooks/applicantHooks/useApplicants";
import {
    useCreateApplicant,
    useUpdateApplicant,
    useUploadApplicantCvToDrive
} from "../../Hooks/applicantHooks/createUpdateApplicantHook";
import { useApplicationAuditTrail } from "../../Hooks/useAudit";
import { useJobs } from "../../Hooks/jobHooks/useJobs";
import { parseApplicantCv } from "../../Services/applicantServices";
import { GOOGLE_DRIVE_SCOPES } from "../../Services/authServices";
import { useLanguage } from "../../Hooks/useLanguage";

const toLines = (arr) => (Array.isArray(arr) ? arr.join("\n") : "");
const fromLines = (text) =>
    text
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean);

const normalizeStatus = (value) => {
    const normalized = String(value ?? "").trim().toLowerCase();
    if (normalized === "pending") return "Pending";
    if (normalized === "shortlisted") return "Shortlisted";
    if (normalized === "rejected") return "Rejected";
    return value || "Pending";
};

function getInitialFormState(isEditView, applicantDetails) {
    const applicant = applicantDetails?.applicantDetails ?? {};
    const application = applicantDetails?.applicationDetails ?? {};
    const parsed = applicantDetails?.CvDetails?.parsed_text ?? {};

    if (!isEditView) {
        return {
            firstName: "",
            lastName: "",
            email: "",
            phone: "",
            jobId: "",
            score: 0,
            status: "Pending",
            aiScore: 0,
            aiStatus: "Pending",
            aiExplanation: "",
            summary: "",
            skills: [],
            educationText: "",
            certificationsText: "",
            languagesText: "",
            projectsText: "",
            workExperience: [],
            fileUrl: ""
        };
    }

    return {
        firstName: applicant.firstName ?? "",
        lastName: applicant.lastName ?? "",
        email: applicant.email ?? "",
        phone: applicant.phone ?? "",
        jobId: String(application.job_id ?? ""),
        score: application.score ?? 0,
        status: normalizeStatus(application.status),
        aiScore: application.ai_score ?? application.score ?? 0,
        aiStatus: normalizeStatus(application.ai_status ?? application.status),
        aiExplanation: application.ai_explanation ?? "",
        summary: parsed.summary ?? "",
        skills: Array.isArray(parsed.skills) ? parsed.skills : [],
        educationText: toLines(parsed.education),
        certificationsText: toLines(parsed.certifications),
        languagesText: toLines(parsed.languages),
        projectsText: toLines(parsed.projects),
        workExperience: Array.isArray(parsed.work_experience) ? parsed.work_experience : [],
        fileUrl: applicantDetails?.CvDetails?.file_url ?? ""
    };
}

function ApplicationFormBody({
    isEditView,
    applicationId,
    applicantDetails,
    handleClose,
    onStepChange,
    onPdfModalToggle
}) {
    const { language, t, statusLabel } = useLanguage();
    const initial = getInitialFormState(isEditView, applicantDetails);

    const [firstName, setFirstName] = useState(initial.firstName);
    const [lastName, setLastName] = useState(initial.lastName);
    const [email, setEmail] = useState(initial.email);
    const [phone, setPhone] = useState(initial.phone);
    const [jobId, setJobId] = useState(initial.jobId);
    const [score, setScore] = useState(initial.score);
    const [status, setStatus] = useState(initial.status);
    const [overrideReason, setOverrideReason] = useState("");
    const [aiExplanation, setAiExplanation] = useState(initial.aiExplanation);
    const [cvFile, setCvFile] = useState(null);
    const [driveFileUrl, setDriveFileUrl] = useState(initial.fileUrl);
    const [createdRecord, setCreatedRecord] = useState(null);
    const [showPdfModal, setShowPdfModal] = useState(false);

    const [summary, setSummary] = useState(initial.summary);
    const [skillInput, setSkillInput] = useState("");
    const [skills, setSkills] = useState(initial.skills);
    const [educationText, setEducationText] = useState(initial.educationText);
    const [certificationsText, setCertificationsText] = useState(initial.certificationsText);
    const [languagesText, setLanguagesText] = useState(initial.languagesText);
    const [projectsText, setProjectsText] = useState(initial.projectsText);
    const [workExperience, setWorkExperience] = useState(initial.workExperience);
    const [isParsingCv, setIsParsingCv] = useState(false);

    const [step, setStep] = useState(isEditView ? 2 : 1);
    const [jobError, setJobError] = useState("");
    const [jobTouched, setJobTouched] = useState(false);

    const fileInputRef = useRef(null);
    const jobSelectRef = useRef(null);
    const step1HeadingRef = useRef(null);
    const step2HeadingRef = useRef(null);
    const prevStepRef = useRef(step);
    const pendingDriveUploadRef = useRef(null);

    const createApplicantMutation = useCreateApplicant();
    const updateApplicantMutation = useUpdateApplicant();
    const uploadCvDriveMutation = useUploadApplicantCvToDrive();
    const {
        data: jobsList,
        isLoading: isJobsLoading,
        isError: isJobsError
    } = useJobs();

    const availableJobs = (Array.isArray(jobsList) ? jobsList : []).filter(
        (job) => job.id > 0 && job.deleted !== true
    );

    const selectedJob =
        availableJobs.find((j) => String(j.id) === String(jobId)) || null;

    const applicantId = applicantDetails?.applicantDetails?.id ?? createdRecord?.applicantId;
    const effectiveApplicationId = applicationId ?? createdRecord?.applicationId;
    const effectiveCvId = applicantDetails?.CvDetails?.id ?? createdRecord?.cvId ?? null;
    const {
        data: auditTrailData,
        isLoading: isAuditTrailLoading
    } = useApplicationAuditTrail(effectiveApplicationId);
    const isCreatedOrEdit = isEditView || Boolean(createdRecord);
    const hasDriveCv = Boolean(
        driveFileUrl &&
            driveFileUrl.trim().toUpperCase() !== "TBC" &&
            driveFileUrl.startsWith("http")
    );
    const jobTitle =
        applicantDetails?.jobDetails?.title ||
        selectedJob?.title ||
        (jobId ? `Job #${jobId}` : "N/A");

    const openPdfModal = () => {
        setShowPdfModal(true);
        onPdfModalToggle?.(true);
    };

    const closePdfModal = () => {
        setShowPdfModal(false);
        onPdfModalToggle?.(false);
    };

    const startGoogleDriveOAuth = useGoogleOAuthLogin({
        flow: "implicit",
        scope: GOOGLE_DRIVE_SCOPES,
        onSuccess: async (tokenResponse) => {
            const pending = pendingDriveUploadRef.current;
            if (!tokenResponse?.access_token) {
                toast.error(t("drive.noTokenToast"));
                return;
            }
            if (!pending?.cvId || !pending?.file) {
                return;
            }
            try {
                const uploadRes = await uploadCvDriveMutation.mutateAsync({
                    cvId: pending.cvId,
                    file: pending.file,
                    accessToken: tokenResponse.access_token
                });
                const shouldClose = Boolean(pending.closeOnSuccess);
                pendingDriveUploadRef.current = null;
                setDriveFileUrl(uploadRes?.file_url || uploadRes?.webViewLink || "");
                setCvFile(null);
                toast.success(t("apps.cvUploadedDriveToast"));
                if (shouldClose) {
                    handleClose();
                }
            } catch (err) {
                toast.error(err.message || t("apps.cvDriveFailedToast"));
            }
        },
        onError: (errorResponse) => {
            toast.error(
                errorResponse?.error_description || t("drive.authFailedToast")
            );
        },
        onNonOAuthError: () => {
            toast.info(t("drive.popupClosedToast"));
        }
    });

    useEffect(() => {
        if (isEditView) return;
        if (prevStepRef.current !== step) {
            prevStepRef.current = step;
            if (step === 2) {
                step2HeadingRef.current?.focus();
            } else if (step === 1) {
                step1HeadingRef.current?.focus();
            }
        }
    }, [step, isEditView]);

    const validateJobSelection = () => {
        const isValid = availableJobs.some((j) => String(j.id) === String(jobId));
        if (!isValid) {
            setJobTouched(true);
            setJobError(t("apps.jobRequiredError"));
            return false;
        }
        setJobError("");
        return true;
    };

    const handleGoToStep2 = () => {
        if (!validateJobSelection()) {
            jobSelectRef.current?.focus();
            return;
        }
        setStep(2);
        onStepChange?.(2);
    };

    const handleGoToStep1 = () => {
        setStep(1);
        onStepChange?.(1);
    };

    const handleAddSkill = () => {
        const trimmed = skillInput.trim();
        if (!trimmed) {
            toast.error(t("apps.enterSkillToast"));
            return;
        }
        if (skills.some((s) => s.toLowerCase() === trimmed.toLowerCase())) {
            toast.warning(t("apps.duplicateSkillToast"));
            return;
        }
        setSkills((prev) => [...prev, trimmed]);
        setSkillInput("");
    };

    const handleRemoveSkill = (skillToRemove) => {
        setSkills((prev) => prev.filter((s) => s !== skillToRemove));
    };

    const handleCvUpload = async (e) => {
        if (!isEditView && !selectedJob) {
            toast.error(t("apps.selectJobBeforeCvToast"));
            setStep(1);
            if (fileInputRef.current) {
                fileInputRef.current.value = "";
            }
            return;
        }

        const file = e.target.files?.[0];
        if (!file) return;

        setCvFile(file);
        setIsParsingCv(true);
        try {
            const response = await parseApplicantCv(file);
            const parsed = response?.result;

            if (parsed && typeof parsed === "object") {
                if (parsed.full_name) {
                    const parts = parsed.full_name.trim().split(/\s+/);
                    if (parts.length >= 2) {
                        setFirstName(parts[0]);
                        setLastName(parts.slice(1).join(" "));
                    } else if (parts[0]) {
                        setFirstName(parts[0]);
                    }
                }
                if (parsed.email) setEmail(parsed.email);
                if (parsed.phone) setPhone(parsed.phone);
                if (parsed.summary) setSummary(parsed.summary);
                if (Array.isArray(parsed.skills)) setSkills(parsed.skills);
                if (Array.isArray(parsed.education)) setEducationText(toLines(parsed.education));
                if (Array.isArray(parsed.certifications)) {
                    setCertificationsText(toLines(parsed.certifications));
                }
                if (Array.isArray(parsed.languages)) setLanguagesText(toLines(parsed.languages));
                if (Array.isArray(parsed.projects)) setProjectsText(toLines(parsed.projects));
                if (Array.isArray(parsed.work_experience)) {
                    setWorkExperience(parsed.work_experience);
                }

                toast.success(t("apps.cvExtractedToast"));
            } else {
                toast.warning(t("apps.cvNoFieldsToast"));
            }
        } catch (err) {
            toast.error(err.message || t("apps.cvExtractErrorToast"));
        } finally {
            setIsParsingCv(false);
            if (fileInputRef.current) {
                fileInputRef.current.value = "";
            }
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        if (!isEditView && step === 1) {
            handleGoToStep2();
            return;
        }

        if (!isEditView && !selectedJob) {
            setJobTouched(true);
            setJobError(t("apps.jobSubmitError"));
            setStep(1);
            return;
        }

        const parsedText = {
            full_name: `${firstName.trim()} ${lastName.trim()}`.trim() || null,
            email: email.trim() || null,
            phone: phone.trim() || null,
            summary: summary.trim() || null,
            skills,
            education: fromLines(educationText),
            certifications: fromLines(certificationsText),
            languages: fromLines(languagesText),
            projects: fromLines(projectsText),
            work_experience: workExperience
        };

        if (isCreatedOrEdit) {
            if (!effectiveApplicationId || !applicantId) {
                toast.error(t("apps.missingIdToast"));
                return;
            }

            try {
                const res = await updateApplicantMutation.mutateAsync({
                    applicationId: effectiveApplicationId,
                    applicantId,
                    applicantData: {
                        firstName: firstName.trim(),
                        lastName: lastName.trim(),
                        email: email.trim(),
                        phone: phone.trim(),
                        status,
                        score: Number(score),
                        ...(overrideReason.trim()
                            ? { override_reason: overrideReason.trim() }
                            : {}),
                        parsed_text: parsedText
                    }
                });

                if (res?.message && res.message.toLowerCase().includes("not found")) {
                    toast.error(res.message);
                    return;
                }

                const targetCvId = effectiveCvId ?? res?.application?.cv_id ?? null;
                if (cvFile && targetCvId) {
                    try {
                        const uploadRes = await uploadCvDriveMutation.mutateAsync({
                            cvId: targetCvId,
                            file: cvFile
                        });
                        setDriveFileUrl(uploadRes?.file_url || uploadRes?.webViewLink || "");
                        setCvFile(null);
                        toast.success(t("apps.updatedDriveToast"));
                    } catch (driveErr) {
                        if (driveErr?.isDriveAuthError) {
                            pendingDriveUploadRef.current = {
                                cvId: targetCvId,
                                file: cvFile,
                                closeOnSuccess: isEditView
                            };
                            toast.info(t("apps.updatedAuthDriveToast"));
                            startGoogleDriveOAuth();
                            return;
                        }
                        toast.warning(
                            t("apps.updatedDriveFailedToast", {
                                error: driveErr?.message || "Unknown error"
                            })
                        );
                        return;
                    }
                } else {
                    toast.success(t("apps.updatedToast"));
                }

                handleClose();
            } catch (err) {
                toast.error(err?.message || t("apps.updateFailedToast"));
            }
        } else {
            createApplicantMutation.mutate(
                {
                    firstName: firstName.trim(),
                    lastName: lastName.trim(),
                    email: email.trim(),
                    phone: phone.trim(),
                    jobId: Number(jobId),
                    parsed_text: parsedText,
                    score: Number(score),
                    status,
                    file: cvFile
                },
                {
                    onSuccess: (res) => {
                        const msgLower = String(res?.message || "").toLowerCase();
                        if (
                            res?.already_applied ||
                            msgLower.includes("already made application") ||
                            msgLower.includes("already applied")
                        ) {
                            toast.warning(res.message);
                            return;
                        }

                        const receivedScore =
                            res?.score !== undefined && res?.score !== null
                                ? Number(res.score)
                                : Number(score);
                        const receivedStatus = normalizeStatus(res?.status ?? status);
                        const receivedOutput = res?.ai_explanation ?? res?.output ?? "";
                        const receivedFileUrl =
                            res?.file_url && res.file_url !== "TBC"
                                ? res.file_url
                                : res?.drive_upload?.webViewLink || "";

                        setScore(receivedScore);
                        setStatus(receivedStatus);
                        setAiExplanation(receivedOutput);
                        setDriveFileUrl(receivedFileUrl);
                        setCreatedRecord({
                            applicationId: res?.application_id,
                            applicantId: res?.applicant_id,
                            cvId: res?.cv_id,
                            initialScore:
                                res?.ai_score !== undefined && res?.ai_score !== null
                                    ? Number(res.ai_score)
                                    : receivedScore,
                            initialStatus: normalizeStatus(res?.ai_status ?? receivedStatus)
                        });

                        const driveStatus = res?.drive_upload?.status;
                        if (driveStatus === "uploaded") {
                            setCvFile(null);
                            toast.success(t("apps.createdDriveToast"));
                        } else if (
                            driveStatus === "auth_required" &&
                            cvFile &&
                            res?.cv_id
                        ) {
                            pendingDriveUploadRef.current = {
                                cvId: res.cv_id,
                                file: cvFile,
                                closeOnSuccess: false
                            };
                            toast.info(t("apps.createdAuthDriveToast"));
                            startGoogleDriveOAuth();
                        } else if (driveStatus === "error") {
                            toast.warning(
                                t("apps.createdDriveFailedToast", {
                                    error: res.drive_upload?.detail || "Unknown error"
                                })
                            );
                        } else {
                            toast.success(t("apps.createdToast"));
                        }
                    },
                    onError: (err) => {
                        toast.error(err.message || t("apps.createFailedToast"));
                    }
                }
            );
        }
    };

    const isSaving =
        createApplicantMutation.isPending ||
        updateApplicantMutation.isPending ||
        uploadCvDriveMutation.isPending ||
        isParsingCv;
    const isStep1Create = !isEditView && step === 1;
    const originalScore = createdRecord
        ? Number(createdRecord.initialScore ?? 0)
        : Number(initial.aiScore ?? 0);
    const originalStatus = createdRecord
        ? normalizeStatus(createdRecord.initialStatus)
        : normalizeStatus(initial.aiStatus);
    const numericScore = score === "" ? Number.NaN : Number(score);
    const isScoreHumanModified =
        isCreatedOrEdit && !Number.isNaN(numericScore) && numericScore !== originalScore;
    const isStatusHumanModified =
        isCreatedOrEdit && normalizeStatus(status) !== originalStatus;
    const isAnyHumanModified = isScoreHumanModified || isStatusHumanModified;
    const humanOverrideLabel =
        isScoreHumanModified && isStatusHumanModified
            ? t("apps.overrideBoth")
            : isScoreHumanModified
              ? t("apps.overrideScore")
              : t("apps.overrideStatus");
    const hasAiExplanation = Boolean(aiExplanation && aiExplanation.trim());
    const jobDescribedBy = jobError
        ? "application-job-help application-job-error"
        : "application-job-help";

    return (
        <Form onSubmit={handleSubmit}>
            <Modal.Body>
                {!isEditView && (
                    <nav
                        aria-label={t("apps.stepsAria")}
                        className="application-steps-nav"
                    >
                        <ol className="application-steps-list">
                            <li
                                className={`application-step-item ${
                                    step === 1
                                        ? "application-step-item--active"
                                        : "application-step-item--done"
                                }`}
                                aria-current={step === 1 ? "step" : undefined}
                            >
                                <span className="application-step-number" aria-hidden="true">
                                    1
                                </span>
                                <span>{t("apps.step1Label")}</span>
                            </li>
                            <li
                                className={`application-step-item ${
                                    step === 2 ? "application-step-item--active" : ""
                                }`}
                                aria-current={step === 2 ? "step" : undefined}
                            >
                                <span className="application-step-number" aria-hidden="true">
                                    2
                                </span>
                                <span>{t("apps.step2Label")}</span>
                            </li>
                        </ol>
                    </nav>
                )}

                {isStep1Create ? (
                    <section aria-labelledby="application-step1-heading">
                        <h6
                            id="application-step1-heading"
                            ref={step1HeadingRef}
                            tabIndex={-1}
                            className="fw-semibold mb-1 application-step-heading"
                        >
                            {t("apps.step1Heading")}
                        </h6>
                        <p id="application-job-help" className="text-muted small mb-3">
                            {t("apps.step1Help")}
                        </p>

                        <Form.Group controlId="applicationJobId">
                            <Form.Label>
                                {t("apps.jobAppliedLabel")} <span aria-hidden="true">*</span>
                            </Form.Label>

                            {isJobsError ? (
                                <div className="alert alert-danger mb-0" role="alert">
                                    {t("apps.jobsLoadError")}
                                </div>
                            ) : !isJobsLoading && availableJobs.length === 0 ? (
                                <div className="alert alert-warning mb-0" role="status">
                                    {t("apps.noActiveJobs")}
                                </div>
                            ) : (
                                <>
                                    <Form.Select
                                        ref={jobSelectRef}
                                        name="jobId"
                                        className="application-job-select"
                                        value={jobId}
                                        onChange={(e) => {
                                            e.target.setCustomValidity("");
                                            const nextValue = e.target.value;
                                            setJobId(nextValue);
                                            if (nextValue) {
                                                setJobError("");
                                            } else if (jobTouched) {
                                                setJobError(t("apps.jobRequiredError"));
                                            }
                                        }}
                                        onBlur={() => {
                                            if (jobTouched && !jobId) {
                                                setJobError(t("apps.jobRequiredError"));
                                            }
                                        }}
                                        onInvalid={(e) => {
                                            e.target.setCustomValidity(t("apps.jobRequiredError"));
                                            setJobTouched(true);
                                            setJobError(t("apps.jobRequiredError"));
                                        }}
                                        aria-invalid={jobError ? "true" : "false"}
                                        aria-describedby={jobDescribedBy}
                                        disabled={isJobsLoading}
                                        autoFocus
                                        required
                                    >
                                        <option value="" disabled>
                                            {isJobsLoading ? t("apps.loadingJobs") : t("apps.selectJobOption")}
                                        </option>
                                        {availableJobs.map((job) => (
                                            <option key={job.id} value={job.id}>
                                                {job.title}
                                            </option>
                                        ))}
                                    </Form.Select>

                                    {jobError && (
                                        <div
                                            id="application-job-error"
                                            className="application-field-error"
                                            role="alert"
                                        >
                                            {jobError}
                                        </div>
                                    )}
                                </>
                            )}
                        </Form.Group>

                        {selectedJob && (
                            <div className="application-job-preview mt-3">
                                <div className="application-job-preview-title">
                                    {selectedJob.title}
                                </div>
                                <div className="d-flex flex-wrap gap-2 mt-2">
                                    {selectedJob.level && (
                                        <Badge bg="secondary">{selectedJob.level}</Badge>
                                    )}
                                    {selectedJob.location && (
                                        <Badge bg="info" text="dark">
                                            {selectedJob.location}
                                        </Badge>
                                    )}
                                    {selectedJob.numOpenings !== undefined && (
                                        <Badge bg="success">
                                            {t("apps.openingsCount", { count: selectedJob.numOpenings })}
                                        </Badge>
                                    )}
                                </div>
                            </div>
                        )}
                    </section>
                ) : (
                    <div
                        className={`application-two-panel-grid${
                            !hasAiExplanation && !isAnyHumanModified
                                ? " application-two-panel-grid--empty-ai"
                                : ""
                        }`}
                    >
                        {/* Left Panel: Applicant Details */}
                        <section
                            className="application-panel application-panel--details"
                            aria-labelledby="application-details-panel-heading"
                        >
                            <div className="application-panel-header">
                                <h6
                                    id="application-details-panel-heading"
                                    className="application-panel-title"
                                >
                                    {t("apps.detailsPanelTitle")}
                                </h6>
                                {isAnyHumanModified && (
                                    <span className="application-human-score-badge">
                                        <PersonCheck size={13} aria-hidden="true" />
                                        {humanOverrideLabel}
                                    </span>
                                )}
                            </div>

                            {!isEditView && (
                                <>
                                    <h6
                                        id="application-step2-heading"
                                        ref={step2HeadingRef}
                                        tabIndex={-1}
                                        className="fw-semibold mb-3 application-step-heading"
                                    >
                                        {t("apps.step2Heading")}
                                    </h6>

                                    <div className="application-selected-job-banner d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
                                        <div>
                                            <small className="text-muted d-block">
                                                {t("apps.applyingFor")}
                                            </small>
                                            <span className="fw-semibold">{jobTitle}</span>
                                        </div>
                                        {!createdRecord && (
                                            <Button
                                                variant="outline-secondary"
                                                size="sm"
                                                type="button"
                                                onClick={handleGoToStep1}
                                                disabled={isSaving}
                                            >
                                                {t("apps.changeJob")}
                                            </Button>
                                        )}
                                    </div>
                                </>
                            )}

                            {/* Optional CV OCR Extraction */}
                            <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 border rounded p-3 mb-3">
                                <div>
                                    <div className="fw-semibold">
                                        {isCreatedOrEdit
                                            ? t("apps.cvReplaceTitle")
                                            : t("apps.cvAutoFillTitle")}
                                    </div>
                                    <small className="text-muted">
                                        {t("apps.cvUploadHelp")}
                                    </small>
                                    {cvFile ? (
                                        <div className="mt-2 d-flex flex-wrap align-items-center gap-2">
                                            <Badge bg="info" text="dark" className="d-inline-flex align-items-center gap-1">
                                                <FileEarmarkText size={12} aria-hidden="true" />
                                                <span>{cvFile.name}</span>
                                            </Badge>
                                            <Button
                                                variant="outline-primary"
                                                size="sm"
                                                type="button"
                                                className="d-inline-flex align-items-center gap-1 py-0 px-2"
                                                onClick={openPdfModal}
                                                disabled={isSaving}
                                            >
                                                <Eye size={12} aria-hidden="true" />
                                                <span>{t("apps.viewCv")}</span>
                                            </Button>
                                            <button
                                                type="button"
                                                className="btn btn-link btn-sm p-0 text-decoration-none"
                                                onClick={() => setCvFile(null)}
                                                disabled={isSaving}
                                            >
                                                {t("common.remove")}
                                            </button>
                                        </div>
                                    ) : (
                                        effectiveCvId &&
                                        hasDriveCv && (
                                            <div className="mt-2 d-flex flex-wrap align-items-center gap-2">
                                                <Badge bg="success" className="d-inline-flex align-items-center gap-1">
                                                    <CloudCheck size={12} aria-hidden="true" />
                                                    <span>{t("apps.storedInDrive")}</span>
                                                </Badge>
                                                <Button
                                                    variant="outline-primary"
                                                    size="sm"
                                                    type="button"
                                                    className="d-inline-flex align-items-center gap-1 py-0 px-2"
                                                    onClick={openPdfModal}
                                                    disabled={isSaving}
                                                >
                                                    <Eye size={12} aria-hidden="true" />
                                                    <span>{t("apps.viewCv")}</span>
                                                </Button>
                                            </div>
                                        )
                                    )}
                                </div>
                                <div>
                                    <input
                                        ref={fileInputRef}
                                        id="application-cv-upload"
                                        type="file"
                                        accept=".pdf,image/jpeg,image/png,image/webp,image/heic,image/heif"
                                        className="d-none"
                                        onChange={handleCvUpload}
                                    />
                                    <Button
                                        variant="outline-primary"
                                        size="sm"
                                        type="button"
                                        disabled={isParsingCv || isSaving}
                                        onClick={() => fileInputRef.current?.click()}
                                    >
                                        {isParsingCv ? (
                                            <>
                                                <Spinner
                                                    animation="border"
                                                    size="sm"
                                                    className="me-2"
                                                />
                                                {t("apps.extracting")}
                                            </>
                                        ) : (
                                            t("apps.uploadParseCv")
                                        )}
                                    </Button>
                                </div>
                            </div>

                            {/* Evaluated / Edit mode application summary */}
                            {isCreatedOrEdit && (
                                <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
                                    <Badge bg="secondary">{t("apps.badgeJob", { job: jobTitle })}</Badge>
                                    <Badge
                                        bg={isScoreHumanModified ? "warning" : "success"}
                                        text={isScoreHumanModified ? "dark" : undefined}
                                    >
                                        {t("apps.badgeScore", { score: score === "" ? 0 : score })}
                                        {isScoreHumanModified ? t("apps.changedByHumanSuffix") : ""}
                                    </Badge>
                                    <Badge
                                        bg={
                                            isStatusHumanModified
                                                ? "warning"
                                                : status === "Shortlisted"
                                                  ? "success"
                                                  : status === "Rejected"
                                                    ? "danger"
                                                    : "warning"
                                        }
                                        text={
                                            isStatusHumanModified || status === "Pending"
                                                ? "dark"
                                                : undefined
                                        }
                                    >
                                        {t("apps.badgeStatus", { status: statusLabel(status) })}
                                        {isStatusHumanModified ? t("apps.changedByHumanSuffix") : ""}
                                    </Badge>
                                    {(cvFile || (effectiveCvId && hasDriveCv)) && (
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="primary"
                                            className="badge border-0 d-inline-flex align-items-center gap-1"
                                            onClick={openPdfModal}
                                        >
                                            <Eye size={12} aria-hidden="true" />
                                            <span>{t("apps.viewCv")}</span>
                                        </Button>
                                    )}
                                </div>
                            )}

                            {/* First & Last Name */}
                            <Row className="g-3">
                                <Col md={6}>
                                    <Form.Group controlId="applicationFirstName">
                                        <Form.Label>{t("apps.firstName")}</Form.Label>
                                        <Form.Control
                                            name="firstName"
                                            type="text"
                                            placeholder={t("apps.firstNamePh")}
                                            autoComplete="given-name"
                                            value={firstName}
                                            onChange={(e) => setFirstName(e.target.value)}
                                            autoFocus={isEditView}
                                            required
                                        />
                                    </Form.Group>
                                </Col>

                                <Col md={6}>
                                    <Form.Group controlId="applicationLastName">
                                        <Form.Label>{t("apps.lastName")}</Form.Label>
                                        <Form.Control
                                            name="lastName"
                                            type="text"
                                            placeholder={t("apps.lastNamePh")}
                                            autoComplete="family-name"
                                            value={lastName}
                                            onChange={(e) => setLastName(e.target.value)}
                                            required
                                        />
                                    </Form.Group>
                                </Col>
                            </Row>

                            {/* Email & Phone */}
                            <Row className="g-3 mt-1">
                                <Col md={6}>
                                    <Form.Group controlId="applicationEmail">
                                        <Form.Label>{t("apps.email")}</Form.Label>
                                        <Form.Control
                                            name="email"
                                            type="email"
                                            placeholder="candidate@example.com"
                                            autoComplete="email"
                                            value={email}
                                            onChange={(e) => setEmail(e.target.value)}
                                            required
                                        />
                                    </Form.Group>
                                </Col>

                                <Col md={6}>
                                    <Form.Group controlId="applicationPhone">
                                        <Form.Label>{t("apps.phone")}</Form.Label>
                                        <Form.Control
                                            name="phone"
                                            type="tel"
                                            placeholder={t("apps.phonePh")}
                                            autoComplete="tel"
                                            value={phone}
                                            onChange={(e) => setPhone(e.target.value)}
                                            required
                                        />
                                    </Form.Group>
                                </Col>
                            </Row>

                            {/* Score & Status */}
                            <Row className="g-3 mt-1">
                                <Col md={6}>
                                    <Form.Group controlId="applicationScore">
                                        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-1">
                                            <Form.Label className="mb-0">
                                                {t("apps.matchScorePct")}
                                            </Form.Label>
                                            {isScoreHumanModified && (
                                                <span className="application-human-score-badge">
                                                    <PersonCheck size={12} aria-hidden="true" />
                                                    {t("apps.changedByHuman")}
                                                </span>
                                            )}
                                        </div>
                                        <Form.Control
                                            name="score"
                                            type="number"
                                            min="0"
                                            max="100"
                                            step="0.1"
                                            value={score}
                                            onChange={(e) => setScore(e.target.value)}
                                            aria-describedby={
                                                isScoreHumanModified
                                                    ? "application-score-human-note"
                                                    : undefined
                                            }
                                            required
                                        />
                                        {isScoreHumanModified && (
                                            <div
                                                id="application-score-human-note"
                                                className="application-human-score-note"
                                                role="status"
                                            >
                                                <span className="application-human-score-note-text">
                                                    <PersonCheck size={14} aria-hidden="true" />
                                                    <span>
                                                        {t("apps.scoreAdjustedNote", { score: originalScore })}
                                                    </span>
                                                </span>
                                                <button
                                                    type="button"
                                                    className="application-human-score-reset"
                                                    onClick={() => setScore(originalScore)}
                                                    disabled={isSaving}
                                                >
                                                    <ArrowCounterclockwise
                                                        size={13}
                                                        aria-hidden="true"
                                                    />
                                                    {t("common.reset")}
                                                </button>
                                            </div>
                                        )}
                                    </Form.Group>
                                </Col>

                                <Col md={6}>
                                    <Form.Group controlId="applicationStatus">
                                        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-1">
                                            <Form.Label className="mb-0">{t("common.status")}</Form.Label>
                                            {isStatusHumanModified && (
                                                <span className="application-human-score-badge">
                                                    <PersonCheck size={12} aria-hidden="true" />
                                                    {t("apps.changedByHuman")}
                                                </span>
                                            )}
                                        </div>
                                        <Form.Select
                                            name="status"
                                            value={status}
                                            onChange={(e) => setStatus(e.target.value)}
                                            aria-describedby={
                                                isStatusHumanModified
                                                    ? "application-status-human-note"
                                                    : undefined
                                            }
                                            required
                                        >
                                            <option value="Pending">{t("status.Pending")}</option>
                                            <option value="Shortlisted">{t("status.Shortlisted")}</option>
                                            <option value="Rejected">{t("status.Rejected")}</option>
                                        </Form.Select>
                                        {isStatusHumanModified && (
                                            <div
                                                id="application-status-human-note"
                                                className="application-human-score-note"
                                                role="status"
                                            >
                                                <span className="application-human-score-note-text">
                                                    <PersonCheck size={14} aria-hidden="true" />
                                                    <span>
                                                        {t("apps.statusAdjustedNote", { status: statusLabel(originalStatus) })}
                                                    </span>
                                                </span>
                                                <button
                                                    type="button"
                                                    className="application-human-score-reset"
                                                    onClick={() => setStatus(originalStatus)}
                                                    disabled={isSaving}
                                                >
                                                    <ArrowCounterclockwise
                                                        size={13}
                                                        aria-hidden="true"
                                                    />
                                                    {t("common.reset")}
                                                </button>
                                            </div>
                                        )}
                                    </Form.Group>
                                </Col>
                            </Row>

                            {/* Audit Reason / Human Intervention Justification */}
                            {isCreatedOrEdit && (
                                <Form.Group
                                    className="mt-3"
                                    controlId="applicationOverrideReason"
                                >
                                    <Form.Label>
                                        {isAnyHumanModified
                                            ? t("apps.overrideReasonLabel")
                                            : t("apps.editNoteLabel")}
                                    </Form.Label>
                                    <Form.Control
                                        name="override_reason"
                                        as="textarea"
                                        rows={2}
                                        placeholder={
                                            isAnyHumanModified
                                                ? t("apps.overrideReasonPh")
                                                : t("apps.editNotePh")
                                        }
                                        value={overrideReason}
                                        onChange={(e) => setOverrideReason(e.target.value)}
                                        aria-describedby="application-override-reason-help"
                                    />
                                    <small
                                        id="application-override-reason-help"
                                        className="text-muted"
                                    >
                                        {t("apps.overrideReasonHelp")}
                                    </small>
                                </Form.Group>
                            )}

                            {/* CV Summary */}
                            <Form.Group className="mt-3" controlId="applicationSummary">
                                <Form.Label>{t("apps.summaryLabel")}</Form.Label>
                                <Form.Control
                                    name="summary"
                                    as="textarea"
                                    rows={3}
                                    placeholder={t("apps.summaryPh")}
                                    value={summary}
                                    onChange={(e) => setSummary(e.target.value)}
                                />
                            </Form.Group>

                            {/* Skills */}
                            <Form.Group className="mt-3" controlId="applicationSkillInput">
                                <Form.Label>{t("apps.skillsLabel")}</Form.Label>
                                <div className="d-flex gap-2">
                                    <Form.Control
                                        name="skillInput"
                                        type="text"
                                        placeholder={t("apps.skillInputPh")}
                                        value={skillInput}
                                        onChange={(e) => setSkillInput(e.target.value)}
                                        onKeyDown={(e) => {
                                            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                                                e.preventDefault();
                                                handleAddSkill();
                                            }
                                        }}
                                    />
                                    <Button
                                        variant="success"
                                        type="button"
                                        onClick={handleAddSkill}
                                        disabled={!skillInput.trim()}
                                    >
                                        {t("common.add")}
                                    </Button>
                                </div>
                            </Form.Group>

                            {skills.length > 0 && (
                                <Form.Group className="mt-3">
                                    <Form.Label>{t("apps.addedSkillsCount", { count: skills.length })}</Form.Label>
                                    {skills.map((skill) => (
                                        <div
                                            key={skill}
                                            className="d-flex justify-content-between align-items-center border rounded p-2 mb-2"
                                        >
                                            <span className="fw-semibold">{skill}</span>
                                            <Button
                                                variant="outline-danger"
                                                size="sm"
                                                type="button"
                                                onClick={() => handleRemoveSkill(skill)}
                                            >
                                                {t("common.remove")}
                                            </Button>
                                        </div>
                                    ))}
                                </Form.Group>
                            )}

                            {/* Education & Certifications */}
                            <Row className="g-3 mt-1">
                                <Col md={6}>
                                    <Form.Group controlId="applicationEducation">
                                        <Form.Label>{t("apps.educationLabel")}</Form.Label>
                                        <Form.Control
                                            name="education"
                                            as="textarea"
                                            rows={3}
                                            placeholder="BSc Computer Science - University..."
                                            value={educationText}
                                            onChange={(e) => setEducationText(e.target.value)}
                                        />
                                    </Form.Group>
                                </Col>

                                <Col md={6}>
                                    <Form.Group controlId="applicationCertifications">
                                        <Form.Label>{t("apps.certificationsLabel")}</Form.Label>
                                        <Form.Control
                                            name="certifications"
                                            as="textarea"
                                            rows={3}
                                            placeholder="AWS Certified Developer..."
                                            value={certificationsText}
                                            onChange={(e) => setCertificationsText(e.target.value)}
                                        />
                                    </Form.Group>
                                </Col>
                            </Row>

                            {/* Languages & Projects */}
                            <Row className="g-3 mt-1">
                                <Col md={6}>
                                    <Form.Group controlId="applicationLanguages">
                                        <Form.Label>{t("apps.languagesLabel")}</Form.Label>
                                        <Form.Control
                                            name="languages"
                                            as="textarea"
                                            rows={2}
                                            placeholder="English&#10;French"
                                            value={languagesText}
                                            onChange={(e) => setLanguagesText(e.target.value)}
                                        />
                                    </Form.Group>
                                </Col>

                                <Col md={6}>
                                    <Form.Group controlId="applicationProjects">
                                        <Form.Label>{t("apps.projectsLabel")}</Form.Label>
                                        <Form.Control
                                            name="projects"
                                            as="textarea"
                                            rows={2}
                                            placeholder="CV Screening Pipeline..."
                                            value={projectsText}
                                            onChange={(e) => setProjectsText(e.target.value)}
                                        />
                                    </Form.Group>
                                </Col>
                            </Row>

                            {/* Work Experience summary if present */}
                            {workExperience.length > 0 && (
                                <Form.Group className="mt-3">
                                    <Form.Label>
                                        {t("apps.workExpLabel", { count: workExperience.length })}
                                    </Form.Label>
                                    {workExperience.map((exp, idx) => (
                                        <div
                                            key={`${exp.company ?? "company"}-${exp.job_title ?? idx}`}
                                            className="border rounded p-2 mb-2"
                                        >
                                            <div className="fw-semibold">
                                                {exp.company
                                                    ? t("apps.roleAtCompany", {
                                                          role: exp.job_title || t("apps.roleFallback"),
                                                          company: exp.company
                                                      })
                                                    : exp.job_title || t("apps.roleFallback")}
                                            </div>
                                            <small className="text-muted">
                                                {exp.start_date || t("common.na")} -{" "}
                                                {exp.end_date || t("apps.present")}
                                            </small>
                                        </div>
                                    ))}
                                </Form.Group>
                            )}
                        </section>

                        {/* Right Panel: AI Explanation (Markdown) */}
                        <aside
                            className="application-panel application-panel--ai"
                            aria-labelledby="application-ai-panel-heading"
                        >
                            <div className="application-panel-header">
                                <h6
                                    id="application-ai-panel-heading"
                                    className="application-panel-title"
                                >
                                    <Stars size={16} aria-hidden="true" />
                                    {t("apps.aiPanelTitle")}
                                </h6>
                                {isAnyHumanModified && (
                                    <span className="application-human-score-badge">
                                        <PersonCheck size={12} aria-hidden="true" />
                                        {t("apps.humanModified")}
                                    </span>
                                )}
                            </div>

                            <div className="application-ai-body">
                                {isAnyHumanModified && (
                                    <div
                                        className="application-ai-override-banner"
                                        role="status"
                                    >
                                        <PersonCheck
                                            size={16}
                                            className="flex-shrink-0 mt-1"
                                            aria-hidden="true"
                                        />
                                        <span>
                                            {isScoreHumanModified && isStatusHumanModified
                                                ? t("apps.overrideBannerBoth", {
                                                      oldScore: originalScore,
                                                      newScore: score,
                                                      oldStatus: statusLabel(originalStatus),
                                                      newStatus: statusLabel(status)
                                                  })
                                                : isScoreHumanModified
                                                  ? t("apps.overrideBannerScore", {
                                                        oldScore: originalScore,
                                                        newScore: score
                                                    })
                                                  : t("apps.overrideBannerStatus", {
                                                        oldStatus: statusLabel(originalStatus),
                                                        newStatus: statusLabel(status)
                                                    })}
                                        </span>
                                    </div>
                                )}

                                {hasAiExplanation ? (
                                    <div className="application-ai-markdown">
                                        <ReactMarkdown remarkPlugins={[remarkGfm]}>
                                            {aiExplanation}
                                        </ReactMarkdown>
                                    </div>
                                ) : (
                                    <div className="application-ai-empty">
                                        <div className="fw-semibold mb-1">
                                            {t("apps.noAiExplanation")}
                                        </div>
                                        <small>
                                            {t("apps.noAiExplanationSub")}
                                        </small>
                                    </div>
                                )}

                                {effectiveApplicationId && (
                                    <div className="mt-4 pt-3 border-top">
                                        <div className="d-flex align-items-center justify-content-between mb-2">
                                            <h6 className="fw-semibold mb-0">
                                                {t("apps.auditTrailTitle")}
                                            </h6>
                                            <Badge bg="secondary">
                                                {auditTrailData?.total ?? 0}
                                            </Badge>
                                        </div>

                                        {isAuditTrailLoading ? (
                                            <small className="text-muted">
                                                {t("apps.loadingAuditTrail")}
                                            </small>
                                        ) : (auditTrailData?.items ?? []).length === 0 ? (
                                            <small className="text-muted">
                                                {t("apps.emptyAuditTrail")}
                                            </small>
                                        ) : (
                                            <div className="d-flex flex-column gap-2">
                                                {auditTrailData.items.map((entry) => (
                                                    <div
                                                        key={entry.id}
                                                        className="border rounded p-2"
                                                        style={{
                                                            backgroundColor: "var(--bg-surface)",
                                                            fontSize: "0.82rem"
                                                        }}
                                                    >
                                                        <div className="d-flex flex-wrap align-items-center justify-content-between gap-1 mb-1">
                                                            <div className="d-flex align-items-center gap-1 flex-wrap">
                                                                <Badge
                                                                    bg={
                                                                        entry.who.actor_type === "ai"
                                                                            ? "primary"
                                                                            : entry.is_human_override
                                                                              ? "warning"
                                                                              : "secondary"
                                                                    }
                                                                    text={
                                                                        entry.is_human_override
                                                                            ? "dark"
                                                                            : undefined
                                                                    }
                                                                >
                                                                    {entry.who.actor_type.toUpperCase()}
                                                                </Badge>
                                                                <span className="fw-semibold">
                                                                    {entry.who.actor_name}
                                                                </span>
                                                                <span>· {entry.what.action}</span>
                                                            </div>
                                                            <small className="text-muted">
                                                                {entry.when
                                                                    ? new Date(
                                                                          entry.when
                                                                      ).toLocaleString(language)
                                                                    : ""}
                                                            </small>
                                                        </div>
                                                        {(entry.status_before ||
                                                            entry.status_after ||
                                                            entry.score_before !== null ||
                                                            entry.score_after !== null) && (
                                                            <div className="text-muted mb-1">
                                                                {entry.score_after !== null && (
                                                                    <span className="me-2">
                                                                        {t("audit.scoreLabel")}{" "}
                                                                        {entry.score_before !==
                                                                        null
                                                                            ? `${entry.score_before}% → `
                                                                            : ""}
                                                                        <strong>
                                                                            {entry.score_after}%
                                                                        </strong>
                                                                    </span>
                                                                )}
                                                                {entry.status_after && (
                                                                    <span>
                                                                        {t("audit.statusLabel")}{" "}
                                                                        {entry.status_before
                                                                            ? `${statusLabel(entry.status_before)} → `
                                                                            : ""}
                                                                        <strong>
                                                                            {statusLabel(entry.status_after)}
                                                                        </strong>
                                                                    </span>
                                                                )}
                                                            </div>
                                                        )}
                                                        {entry.why && (
                                                            <div className="text-body-secondary">
                                                                <strong>{t("apps.whyPrefix")}</strong>{" "}
                                                                {entry.why.length > 220
                                                                    ? `${entry.why.slice(0, 220)}...`
                                                                    : entry.why}
                                                            </div>
                                                        )}
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        </aside>
                    </div>
                )}
            </Modal.Body>

            <Modal.Footer>
                {!isEditView && step === 2 && !createdRecord && (
                    <Button
                        variant="outline-secondary"
                        type="button"
                        className="me-auto"
                        onClick={handleGoToStep1}
                        disabled={isSaving}
                    >
                        {t("common.back")}
                    </Button>
                )}

                <Button
                    variant="secondary"
                    type="button"
                    onClick={handleClose}
                    disabled={isSaving}
                >
                    {t("common.close")}
                </Button>

                {isStep1Create ? (
                    <Button
                        variant="success"
                        type="submit"
                        disabled={isJobsLoading || isJobsError || availableJobs.length === 0}
                        enterKeyHint="next"
                    >
                        {t("apps.continue")}
                    </Button>
                ) : (
                    <Button variant="success" type="submit" disabled={isSaving}>
                        {createApplicantMutation.isPending ? (
                            <>
                                <Spinner animation="border" size="sm" className="me-2" />
                                {t("apps.screeningCreating")}
                            </>
                        ) : updateApplicantMutation.isPending ||
                          uploadCvDriveMutation.isPending ? (
                            t("common.updating")
                        ) : isCreatedOrEdit ? (
                            t("apps.updateBtn")
                        ) : (
                            t("apps.createSubmitBtn")
                        )}
                    </Button>
                )}
            </Modal.Footer>

            <CvPdfViewerModal
                show={showPdfModal}
                onClose={closePdfModal}
                cvId={effectiveCvId}
                driveFileUrl={driveFileUrl}
                localFile={cvFile}
                applicantName={`${firstName} ${lastName}`.trim()}
            />
        </Form>
    );
}

export default function ApplicationAddViewEditComponent({
    show,
    handleClose,
    isEditView = false,
    applicationId = null
}) {
    const { t } = useLanguage();
    const [createStep, setCreateStep] = useState(1);
    const [isPdfPreviewOpen, setIsPdfPreviewOpen] = useState(false);

    const {
        data: applicantDetails,
        isLoading: isApplicantLoading,
        isError: isApplicantError,
        error: applicantError
    } = useGetApplicantDetails(isEditView && show ? applicationId : null);

    const handleModalClose = () => {
        setCreateStep(1);
        setIsPdfPreviewOpen(false);
        handleClose();
    };

    const formKey = `${isEditView}-${applicationId ?? "new"}-${
        applicantDetails?.applicationDetails?.id ?? "empty"
    }-${show}`;

    const isWideModal =
        isEditView || (show && createStep === 2);

    return (
        <Modal
            show={show}
            onHide={handleModalClose}
            size={isWideModal ? "xl" : "lg"}
            dialogClassName={isWideModal ? "application-modal-dialog" : undefined}
            enforceFocus={!isPdfPreviewOpen}
            centered
        >
            <Modal.Header closeButton>
                <Modal.Title className="fw-bold">
                    {isEditView ? t("apps.modalEditTitle") : t("apps.modalCreateTitle")}
                </Modal.Title>
            </Modal.Header>

            {isEditView && isApplicantLoading ? (
                <Modal.Body className="text-center py-4">
                    <Spinner animation="border" role="status" className="me-2" />
                    <span>{t("apps.loadingDetails")}</span>
                </Modal.Body>
            ) : isEditView && isApplicantError ? (
                <>
                    <Modal.Body>
                        <div className="alert alert-danger mb-0">
                            {applicantError?.message || t("apps.loadDetailsError")}
                        </div>
                    </Modal.Body>
                    <Modal.Footer>
                        <Button variant="secondary" type="button" onClick={handleModalClose}>
                            {t("common.close")}
                        </Button>
                    </Modal.Footer>
                </>
            ) : (
                show && (
                    <ApplicationFormBody
                        key={formKey}
                        isEditView={isEditView}
                        applicationId={applicationId}
                        applicantDetails={applicantDetails}
                        handleClose={handleModalClose}
                        onStepChange={setCreateStep}
                        onPdfModalToggle={setIsPdfPreviewOpen}
                    />
                )
            )}
        </Modal>
    );
}
