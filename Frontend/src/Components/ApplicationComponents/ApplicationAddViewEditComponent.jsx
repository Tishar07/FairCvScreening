import { useState, useRef } from "react";
import Button from "react-bootstrap/Button";
import Modal from "react-bootstrap/Modal";
import Form from "react-bootstrap/Form";
import Badge from "react-bootstrap/Badge";
import Spinner from "react-bootstrap/Spinner";
import Row from "react-bootstrap/Row";
import Col from "react-bootstrap/Col";
import { toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";

import { useGetApplicantDetails } from "../../Hooks/applicantHooks/useApplicants";
import {
    useCreateApplicant,
    useUpdateApplicant
} from "../../Hooks/applicantHooks/createUpdateApplicantHook";
import { useJobs } from "../../Hooks/jobHooks/useJobs";
import { parseApplicantCv } from "../../Services/applicantServices";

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
            summary: "",
            skills: [],
            educationText: "",
            certificationsText: "",
            languagesText: "",
            projectsText: "",
            workExperience: []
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
        summary: parsed.summary ?? "",
        skills: Array.isArray(parsed.skills) ? parsed.skills : [],
        educationText: toLines(parsed.education),
        certificationsText: toLines(parsed.certifications),
        languagesText: toLines(parsed.languages),
        projectsText: toLines(parsed.projects),
        workExperience: Array.isArray(parsed.work_experience) ? parsed.work_experience : []
    };
}

function ApplicationFormBody({
    isEditView,
    applicationId,
    applicantDetails,
    handleClose
}) {
    const initial = getInitialFormState(isEditView, applicantDetails);

    const [firstName, setFirstName] = useState(initial.firstName);
    const [lastName, setLastName] = useState(initial.lastName);
    const [email, setEmail] = useState(initial.email);
    const [phone, setPhone] = useState(initial.phone);
    const [jobId, setJobId] = useState(initial.jobId);
    const [score, setScore] = useState(initial.score);
    const [status, setStatus] = useState(initial.status);

    const [summary, setSummary] = useState(initial.summary);
    const [skillInput, setSkillInput] = useState("");
    const [skills, setSkills] = useState(initial.skills);
    const [educationText, setEducationText] = useState(initial.educationText);
    const [certificationsText, setCertificationsText] = useState(initial.certificationsText);
    const [languagesText, setLanguagesText] = useState(initial.languagesText);
    const [projectsText, setProjectsText] = useState(initial.projectsText);
    const [workExperience, setWorkExperience] = useState(initial.workExperience);
    const [isParsingCv, setIsParsingCv] = useState(false);

    const fileInputRef = useRef(null);

    const createApplicantMutation = useCreateApplicant();
    const updateApplicantMutation = useUpdateApplicant();
    const {
        data: jobsList,
        isLoading: isJobsLoading,
        isError: isJobsError
    } = useJobs();

    const availableJobs = (Array.isArray(jobsList) ? jobsList : []).filter(
        (job) => job.id > 0 && job.deleted !== true
    );

    const applicantId = applicantDetails?.applicantDetails?.id;
    const jobTitle =
        applicantDetails?.jobDetails?.title ||
        availableJobs.find((j) => String(j.id) === String(jobId))?.title ||
        (jobId ? `Job #${jobId}` : "N/A");

    const handleAddSkill = () => {
        const trimmed = skillInput.trim();
        if (!trimmed) {
            toast.error("Please enter a skill.");
            return;
        }
        if (skills.some((s) => s.toLowerCase() === trimmed.toLowerCase())) {
            toast.warning("This skill has already been added.");
            return;
        }
        setSkills((prev) => [...prev, trimmed]);
        setSkillInput("");
    };

    const handleRemoveSkill = (skillToRemove) => {
        setSkills((prev) => prev.filter((s) => s !== skillToRemove));
    };

    const handleCvUpload = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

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

                toast.success("CV extracted and fields populated!");
            } else {
                toast.warning("CV uploaded, but no structured fields were detected.");
            }
        } catch (err) {
            toast.error(err.message || "Failed to extract CV data.");
        } finally {
            setIsParsingCv(false);
            if (fileInputRef.current) {
                fileInputRef.current.value = "";
            }
        }
    };

    const handleSubmit = (e) => {
        e.preventDefault();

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

        if (isEditView) {
            if (!applicationId || !applicantId) {
                toast.error("Missing application or applicant identifier.");
                return;
            }

            updateApplicantMutation.mutate(
                {
                    applicationId,
                    applicantId,
                    applicantData: {
                        firstName: firstName.trim(),
                        lastName: lastName.trim(),
                        email: email.trim(),
                        phone: phone.trim(),
                        status,
                        parsed_text: parsedText
                    }
                },
                {
                    onSuccess: (res) => {
                        if (res?.message && res.message.toLowerCase().includes("not found")) {
                            toast.error(res.message);
                            return;
                        }
                        toast.success("Application updated successfully!");
                        handleClose();
                    },
                    onError: (err) => {
                        toast.error(err.message || "Failed to update application.");
                    }
                }
            );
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
                    status
                },
                {
                    onSuccess: (res) => {
                        if (
                            res?.message &&
                            res.message.toLowerCase().includes("already made application")
                        ) {
                            toast.warning(res.message);
                            return;
                        }
                        toast.success("Application created successfully!");
                        handleClose();
                    },
                    onError: (err) => {
                        toast.error(err.message || "Failed to create application.");
                    }
                }
            );
        }
    };

    const isSaving =
        createApplicantMutation.isPending || updateApplicantMutation.isPending || isParsingCv;

    return (
        <Form onSubmit={handleSubmit}>
            <Modal.Body>
                {/* Optional CV OCR Extraction */}
                <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 border rounded p-3 mb-3">
                    <div>
                        <div className="fw-semibold">Auto-fill from CV (Optional)</div>
                        <small className="text-muted">
                            Upload a PDF or image CV to extract candidate details via OCR.
                        </small>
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
                            disabled={isParsingCv}
                            onClick={() => fileInputRef.current?.click()}
                        >
                            {isParsingCv ? (
                                <>
                                    <Spinner animation="border" size="sm" className="me-2" />
                                    Extracting...
                                </>
                            ) : (
                                "Upload & Parse CV"
                            )}
                        </Button>
                    </div>
                </div>

                {/* Edit mode read-only application summary */}
                {isEditView && (
                    <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
                        <Badge bg="secondary">Job: {jobTitle}</Badge>
                        <Badge bg="success">Match Score: {score}%</Badge>
                        <Badge
                            bg={
                                status === "Shortlisted"
                                    ? "success"
                                    : status === "Rejected"
                                      ? "danger"
                                      : "warning"
                            }
                            text={status === "Pending" ? "dark" : undefined}
                        >
                            Status: {status}
                        </Badge>
                    </div>
                )}

                {/* First & Last Name */}
                <Row className="g-3">
                    <Col md={6}>
                        <Form.Group controlId="applicationFirstName">
                            <Form.Label>First Name</Form.Label>
                            <Form.Control
                                type="text"
                                placeholder="Enter first name"
                                autoComplete="given-name"
                                value={firstName}
                                onChange={(e) => setFirstName(e.target.value)}
                                autoFocus
                                required
                            />
                        </Form.Group>
                    </Col>

                    <Col md={6}>
                        <Form.Group controlId="applicationLastName">
                            <Form.Label>Last Name</Form.Label>
                            <Form.Control
                                type="text"
                                placeholder="Enter last name"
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
                            <Form.Label>Email</Form.Label>
                            <Form.Control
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
                            <Form.Label>Phone</Form.Label>
                            <Form.Control
                                type="tel"
                                placeholder="Enter phone number"
                                autoComplete="tel"
                                value={phone}
                                onChange={(e) => setPhone(e.target.value)}
                                required
                            />
                        </Form.Group>
                    </Col>
                </Row>

                {/* Job, Score (Create mode) & Status (Create & Edit mode) */}
                <Row className="g-3 mt-1">
                    {!isEditView && (
                        <>
                            <Col md={6}>
                                <Form.Group controlId="applicationJobId">
                                    <Form.Label>Job Applied</Form.Label>
                                    {isJobsError ? (
                                        <p className="text-danger mb-0">Failed to load jobs.</p>
                                    ) : (
                                        <Form.Select
                                            value={jobId}
                                            onChange={(e) => setJobId(e.target.value)}
                                            disabled={isJobsLoading}
                                            required
                                        >
                                            <option value="">
                                                {isJobsLoading ? "Loading jobs..." : "Select Job"}
                                            </option>
                                            {availableJobs.map((job) => (
                                                <option key={job.id} value={job.id}>
                                                    {job.title}
                                                </option>
                                            ))}
                                        </Form.Select>
                                    )}
                                </Form.Group>
                            </Col>

                            <Col md={3}>
                                <Form.Group controlId="applicationScore">
                                    <Form.Label>Match Score (%)</Form.Label>
                                    <Form.Control
                                        type="number"
                                        min="0"
                                        max="100"
                                        step="0.1"
                                        value={score}
                                        onChange={(e) => setScore(e.target.value)}
                                        required
                                    />
                                </Form.Group>
                            </Col>
                        </>
                    )}

                    <Col md={isEditView ? 6 : 3}>
                        <Form.Group controlId="applicationStatus">
                            <Form.Label>Status</Form.Label>
                            <Form.Select
                                value={status}
                                onChange={(e) => setStatus(e.target.value)}
                                required
                            >
                                <option value="Pending">Pending</option>
                                <option value="Shortlisted">Shortlisted</option>
                                <option value="Rejected">Rejected</option>
                            </Form.Select>
                        </Form.Group>
                    </Col>
                </Row>

                {/* CV Summary */}
                <Form.Group className="mt-3" controlId="applicationSummary">
                    <Form.Label>Candidate Summary</Form.Label>
                    <Form.Control
                        as="textarea"
                        rows={3}
                        placeholder="Brief professional summary from CV"
                        value={summary}
                        onChange={(e) => setSummary(e.target.value)}
                    />
                </Form.Group>

                {/* Skills */}
                <Form.Group className="mt-3" controlId="applicationSkillInput">
                    <Form.Label>Candidate Skills</Form.Label>
                    <div className="d-flex gap-2">
                        <Form.Control
                            type="text"
                            placeholder="Add a skill (e.g. Python, React)"
                            value={skillInput}
                            onChange={(e) => setSkillInput(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === "Enter") {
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
                            Add
                        </Button>
                    </div>
                </Form.Group>

                {skills.length > 0 && (
                    <Form.Group className="mt-3">
                        <Form.Label>Added Skills ({skills.length})</Form.Label>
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
                                    Remove
                                </Button>
                            </div>
                        ))}
                    </Form.Group>
                )}

                {/* Education & Certifications */}
                <Row className="g-3 mt-1">
                    <Col md={6}>
                        <Form.Group controlId="applicationEducation">
                            <Form.Label>Education (one per line)</Form.Label>
                            <Form.Control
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
                            <Form.Label>Certifications (one per line)</Form.Label>
                            <Form.Control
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
                            <Form.Label>Languages (one per line)</Form.Label>
                            <Form.Control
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
                            <Form.Label>Projects (one per line)</Form.Label>
                            <Form.Control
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
                        <Form.Label>Work Experience ({workExperience.length})</Form.Label>
                        {workExperience.map((exp, idx) => (
                            <div
                                key={`${exp.company ?? "company"}-${exp.job_title ?? idx}`}
                                className="border rounded p-2 mb-2"
                            >
                                <div className="fw-semibold">
                                    {exp.job_title || "Role"} {exp.company ? `at ${exp.company}` : ""}
                                </div>
                                <small className="text-muted">
                                    {exp.start_date || "N/A"} - {exp.end_date || "Present"}
                                </small>
                            </div>
                        ))}
                    </Form.Group>
                )}
            </Modal.Body>

            <Modal.Footer>
                <Button
                    variant="secondary"
                    type="button"
                    onClick={handleClose}
                    disabled={isSaving}
                >
                    Close
                </Button>

                <Button variant="success" type="submit" disabled={isSaving}>
                    {createApplicantMutation.isPending || updateApplicantMutation.isPending
                        ? isEditView
                            ? "Updating..."
                            : "Creating..."
                        : isEditView
                          ? "Update Application"
                          : "Create Application"}
                </Button>
            </Modal.Footer>
        </Form>
    );
}

export default function ApplicationAddViewEditComponent({
    show,
    handleClose,
    isEditView = false,
    applicationId = null
}) {
    const {
        data: applicantDetails,
        isLoading: isApplicantLoading,
        isError: isApplicantError,
        error: applicantError
    } = useGetApplicantDetails(isEditView && show ? applicationId : null);

    const formKey = `${isEditView}-${applicationId ?? "new"}-${
        applicantDetails?.applicationDetails?.id ?? "empty"
    }-${show}`;

    return (
        <Modal show={show} onHide={handleClose} size="lg" centered>
            <Modal.Header closeButton>
                <Modal.Title className="fw-bold">
                    {isEditView ? "Edit Application" : "Create Application"}
                </Modal.Title>
            </Modal.Header>

            {isEditView && isApplicantLoading ? (
                <Modal.Body className="text-center py-4">
                    <Spinner animation="border" role="status" className="me-2" />
                    <span>Loading application details...</span>
                </Modal.Body>
            ) : isEditView && isApplicantError ? (
                <>
                    <Modal.Body>
                        <div className="alert alert-danger mb-0">
                            {applicantError?.message || "Failed to load application details."}
                        </div>
                    </Modal.Body>
                    <Modal.Footer>
                        <Button variant="secondary" type="button" onClick={handleClose}>
                            Close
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
                        handleClose={handleClose}
                    />
                )
            )}
        </Modal>
    );
}
