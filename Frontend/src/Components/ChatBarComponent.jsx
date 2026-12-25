import { useId, useRef, useState } from "react";
import { Dropdown } from "react-bootstrap";
import {
    Paperclip,
    ArrowUp,
    X,
    Briefcase,
    ChevronDown,
    Check,
    ExclamationCircle,
    FileEarmarkPdf
} from "react-bootstrap-icons";

import "../Style/ChatBarComponent.css";
import { useJobs } from "../Hooks/jobHooks/useJobs";
import { useTheme } from "../Hooks/useTheme";
import { useLanguage } from "../Hooks/useLanguage";

const DEFAULT_JOBS = [
    { id: 3, title: "HR Generalist & Talent Specialist", department: "Human Resources" }
];

const isPdfFile = (candidateFile) => {
    if (!candidateFile) {
        return false;
    }
    const type = (candidateFile.type || "").toLowerCase();
    const name = (candidateFile.name || "").toLowerCase();
    return type === "application/pdf" || name.endsWith(".pdf");
};

const getFileKey = (candidateFile) =>
    `${candidateFile.name}-${candidateFile.size}-${candidateFile.lastModified}`;

const formatFileSize = (bytes) => {
    if (!Number.isFinite(bytes) || bytes <= 0) {
        return "";
    }
    if (bytes < 1024) {
        return `${bytes} B`;
    }
    if (bytes < 1024 * 1024) {
        return `${Math.round(bytes / 1024)} KB`;
    }
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

function ChatBarComponent({
    onSend,
    loading = false,
    selectedJob: propSelectedJob,
    onSelectJob,
    placeholder
}) {
    const [message, setMessage] = useState("");
    const [files, setFiles] = useState([]);
    const [uncontrolledJob, setUncontrolledJob] = useState(null);
    const [jobError, setJobError] = useState(false);
    const [fileWarning, setFileWarning] = useState("");
    const [isDragging, setIsDragging] = useState(false);

    const { theme } = useTheme();
    const { t } = useLanguage();
    const fileInputRef = useRef(null);
    const formRef = useRef(null);
    const textareaRef = useRef(null);
    const dragDepthRef = useRef(0);
    const inputId = useId();

    const {
        data: fetchedJobs = [],
        isLoading: jobsLoading,
        isError: jobsError
    } = useJobs();

    const availableJobs =
        fetchedJobs.length > 0
            ? fetchedJobs
            : DEFAULT_JOBS;

    const selectedJob =
        propSelectedJob !== undefined
            ? propSelectedJob
            : uncontrolledJob;

    const handleJobSelect = (job) => {
        setUncontrolledJob(job);
        setJobError(false);

        if (onSelectJob) {
            onSelectJob(job);
        }
    };

    const addSelectedFiles = (incomingList) => {
        const incoming = Array.from(incomingList || []).filter(Boolean);
        if (incoming.length === 0) {
            return;
        }

        setFiles((previous) => {
            const combinedCount = previous.length + incoming.length;
            if (combinedCount === 1 && previous.length === 0) {
                setFileWarning("");
                return incoming;
            }

            const existingKeys = new Set(previous.map(getFileKey));
            const nextFiles = [...previous];
            let skippedNonPdf = false;

            if (previous.length === 1 && !isPdfFile(previous[0])) {
                nextFiles.length = 0;
                skippedNonPdf = true;
            }

            for (const item of incoming) {
                if (!isPdfFile(item)) {
                    skippedNonPdf = true;
                    continue;
                }
                const key = getFileKey(item);
                if (!existingKeys.has(key)) {
                    existingKeys.add(key);
                    nextFiles.push(item);
                }
            }

            setFileWarning(
                skippedNonPdf
                    ? t("chat.nonPdfSkipped")
                    : ""
            );

            return nextFiles;
        });
    };

    const handleFileChange = (e) => {
        addSelectedFiles(e.target.files);
        e.target.value = "";
    };

    const removeFile = (targetKey) => {
        setFiles((previous) =>
            previous.filter((item) => getFileKey(item) !== targetKey)
        );
        setFileWarning("");

        if (fileInputRef.current) {
            fileInputRef.current.value = "";
        }
    };

    const clearAllFiles = () => {
        setFiles([]);
        setFileWarning("");

        if (fileInputRef.current) {
            fileInputRef.current.value = "";
        }
    };

    const handleDragEnter = (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (loading) {
            return;
        }
        dragDepthRef.current += 1;
        setIsDragging(true);
    };

    const handleDragOver = (e) => {
        e.preventDefault();
        e.stopPropagation();
    };

    const handleDragLeave = (e) => {
        e.preventDefault();
        e.stopPropagation();
        dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
        if (dragDepthRef.current === 0) {
            setIsDragging(false);
        }
    };

    const handleDrop = (e) => {
        e.preventDefault();
        e.stopPropagation();
        dragDepthRef.current = 0;
        setIsDragging(false);
        if (loading) {
            return;
        }
        if (e.dataTransfer?.files?.length) {
            addSelectedFiles(e.dataTransfer.files);
        }
    };

    const handleSubmit = (e) => {
        e.preventDefault();

        if (!selectedJob) {
            setJobError(true);
            return;
        }

        if (!message.trim() && files.length === 0) {
            return;
        }

        setJobError(false);
        setFileWarning("");

        onSend({
            message: message.trim(),
            files,
            file: files[0] || null,
            jobId: selectedJob?.id ?? selectedJob,
            job: selectedJob
        });

        setMessage("");
        setFiles([]);

        if (fileInputRef.current) {
            fileInputRef.current.value = "";
        }
    };

    const handleKeyDown = (event) => {
        if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();

            if (event.isComposing || event.keyCode === 229) {
                return;
            }

            if (!isSubmitDisabled) {
                formRef.current?.requestSubmit();
            }
        }
    };

    const isSubmitDisabled =
        loading ||
        !selectedJob ||
        (!message.trim() && files.length === 0);

    const submitTitle = !selectedJob
        ? t("chat.selectJobFirst")
        : (!message.trim() && files.length === 0)
        ? t("chat.typeOrAttach")
        : files.length > 1
        ? t("chat.scanMultiple", { count: files.length })
        : t("chat.sendMessage");

    const inputPlaceholder = placeholder
        ? placeholder
        : selectedJob
        ? t("chat.placeholderWithJob", { job: selectedJob.title || selectedJob })
        : t("chat.placeholderNoJob");

    return (
        <div
            className="chat-bar-wrapper"
            onDragEnter={handleDragEnter}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
        >

            {jobsError && (
                <div
                    role="alert"
                    className="job-error-alert"
                >
                    <ExclamationCircle size={15} aria-hidden="true" />
                    <span>
                        {t("chat.jobsLoadError")}
                    </span>
                </div>
            )}

            {jobError && (
                <div
                    id="job-error-msg"
                    role="alert"
                    className="job-error-alert"
                >
                    <ExclamationCircle size={15} aria-hidden="true" />
                    <span>
                        {t("chat.selectJobError")}
                    </span>
                </div>
            )}

            {fileWarning && (
                <div
                    role="alert"
                    className="job-error-alert"
                >
                    <ExclamationCircle size={15} aria-hidden="true" />
                    <span>{fileWarning}</span>
                </div>
            )}

            {files.length > 0 && (
                <div className="selected-files-container">
                    {files.length > 1 && (
                        <div className="selected-files-header">
                            <span className="selected-files-count">
                                {t("chat.pdfsReady", { count: files.length })}
                            </span>
                            <button
                                type="button"
                                className="clear-files-button"
                                onClick={clearAllFiles}
                                disabled={loading}
                            >
                                {t("chat.clearAll")}
                            </button>
                        </div>
                    )}

                    <div className="selected-files-list">
                        {files.map((item) => {
                            const fileKey = getFileKey(item);
                            const sizeLabel = formatFileSize(item.size);
                            const pdf = isPdfFile(item);

                            return (
                                <div key={fileKey} className="selected-file">
                                    {pdf ? (
                                        <FileEarmarkPdf size={15} className="selected-file-pdf-icon" aria-hidden="true" />
                                    ) : (
                                        <Paperclip size={15} aria-hidden="true" />
                                    )}

                                    <span className="selected-file-name" title={item.name}>
                                        {item.name}
                                    </span>

                                    {sizeLabel && (
                                        <span className="selected-file-size">
                                            {sizeLabel}
                                        </span>
                                    )}

                                    <button
                                        type="button"
                                        className="remove-file-button"
                                        onClick={() => removeFile(fileKey)}
                                        title={`Remove ${item.name}`}
                                        aria-label={`Remove ${item.name}`}
                                        disabled={loading}
                                    >
                                        <X size={16} aria-hidden="true" />
                                    </button>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}

            <form
                ref={formRef}
                className={`chat-bar ${jobError ? "chat-bar-error" : ""} ${isDragging ? "chat-bar-dragging" : ""}`}
                onSubmit={handleSubmit}
            >
                {isDragging && (
                    <div className="chat-drop-hint" aria-live="polite">
                        {t("chat.dropHint")}
                    </div>
                )}

                <div
                    className="chat-input-grow"
                    data-replicated-value={message || " "}
                >
                    <label htmlFor={inputId} className="visually-hidden">
                        {t("chat.promptAria")}
                    </label>
                    <textarea
                        ref={textareaRef}
                        id={inputId}
                        rows={1}
                        className="chat-input"
                        placeholder={inputPlaceholder}
                        value={message}
                        onChange={(e) => {
                            setMessage(e.target.value);

                            if (jobError && selectedJob) {
                                setJobError(false);
                            }
                        }}
                        onKeyDown={handleKeyDown}
                        disabled={loading}
                    />
                </div>

                <div className="chat-bar-actions">
                    <div className="chat-bar-actions-left">
                        <button
                            type="button"
                            className="chat-bar-button"
                            onClick={() => fileInputRef.current?.click()}
                            disabled={loading}
                            title={t("chat.uploadTooltip")}
                            aria-label={t("chat.uploadTooltip")}
                        >
                            <Paperclip size={20} aria-hidden="true" />
                        </button>

                        <input
                            ref={fileInputRef}
                            type="file"
                            multiple
                            hidden
                            onChange={handleFileChange}
                            accept=".pdf,.doc,.docx,.txt,.csv,.xlsx,.png,.jpg,.jpeg"
                        />

                        <Dropdown
                            className="job-select-dropdown"
                            align="start"
                        >
                            <Dropdown.Toggle
                                as="button"
                                type="button"
                                id="job-select-dropdown-btn"
                                className={`job-dropdown-toggle ${
                                    selectedJob ? "has-job" : "no-job"
                                } ${jobError ? "job-error" : ""}`}
                                disabled={loading || jobsLoading}
                                title={
                                    selectedJob
                                        ? t("chat.selectedJobTitle", {
                                              job: selectedJob.title || selectedJob,
                                          })
                                        : t("chat.selectJob")
                                }
                                aria-label={t("chat.selectJobAria")}
                                aria-invalid={jobError ? "true" : "false"}
                                aria-errormessage={
                                    jobError ? "job-error-msg" : undefined
                                }
                            >
                                <Briefcase
                                    size={15}
                                    className="job-toggle-icon"
                                    aria-hidden="true"
                                />

                                <span className="job-toggle-label">
                                    {jobsLoading
                                        ? t("chat.loadingJobs")
                                        : selectedJob
                                        ? selectedJob.title || selectedJob
                                        : t("chat.selectJob")}
                                </span>

                                <ChevronDown
                                    size={11}
                                    className="job-chevron-icon"
                                    aria-hidden="true"
                                />
                            </Dropdown.Toggle>

                            <Dropdown.Menu className={`dropdown-menu-${theme} job-dropdown-menu shadow-lg`}>
                                <Dropdown.Header className="job-menu-header">
                                    {t("chat.selectJobOpening")}
                                </Dropdown.Header>

                                {selectedJob && (
                                    <>
                                        <Dropdown.Item
                                            as="button"
                                            type="button"
                                            onClick={() => handleJobSelect(null)}
                                            className="job-menu-item job-clear-item"
                                        >
                                            <X size={16} aria-hidden="true" />
                                            <span>
                                                {t("chat.clearJob")}
                                            </span>
                                        </Dropdown.Item>

                                        <Dropdown.Divider className="job-menu-divider" />
                                    </>
                                )}

                                {availableJobs.map((job) => {
                                    const jobId = job.id ?? job;
                                    const jobTitle = job.title ?? job;

                                    const isSelected =
                                        selectedJob &&
                                        (
                                            selectedJob.id === jobId ||
                                            selectedJob === jobId ||
                                            selectedJob.title === jobTitle
                                        );

                                    return (
                                        <Dropdown.Item
                                            as="button"
                                            type="button"
                                            key={jobId}
                                            onClick={() => handleJobSelect(job)}
                                            className={`job-menu-item ${
                                                isSelected ? "active" : ""
                                            }`}
                                        >
                                            <div className="job-item-content">
                                                <span className="job-item-title">
                                                    {jobTitle}
                                                </span>

                                                {job.department && (
                                                    <span className="job-item-dept">
                                                        {job.department}
                                                    </span>
                                                )}
                                            </div>

                                            {isSelected && (
                                                <Check
                                                    size={16}
                                                    className="job-item-check"
                                                    aria-hidden="true"
                                                />
                                            )}
                                        </Dropdown.Item>
                                    );
                                })}
                            </Dropdown.Menu>
                        </Dropdown>
                    </div>

                    <button
                        type="submit"
                        className="send-button"
                        disabled={isSubmitDisabled}
                        title={submitTitle}
                        aria-label={submitTitle}
                    >
                        <ArrowUp size={20} aria-hidden="true" />
                    </button>
                </div>
            </form>
        </div>
    );
}

export default ChatBarComponent;
