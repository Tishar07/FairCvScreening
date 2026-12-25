import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import Button from "react-bootstrap/Button";
import Spinner from "react-bootstrap/Spinner";
import { CloudCheck, FileEarmarkPdf, XLg } from "react-bootstrap-icons";
import { useGoogleLogin as useGoogleOAuthLogin } from "@react-oauth/google";
import { PDFViewer } from "@embedpdf/viewer-react";
import { toast } from "react-toastify";

import { useTheme } from "../../Hooks/useTheme";
import { fetchApplicantCvPdf } from "../../Services/applicantServices";
import { GOOGLE_DRIVE_SCOPES } from "../../Services/authServices";

const VIEWER_FEATURES = {
    "documents.download": false,
    "documents.open": false,
    "documents.print": false
};

const isPdfFile = (file) => {
    if (!file) return false;
    return (
        file.type === "application/pdf" ||
        String(file.name || "").toLowerCase().endsWith(".pdf")
    );
};

const isImageFile = (file) => {
    if (!file) return false;
    return String(file.type || "").toLowerCase().startsWith("image/");
};

const isPointerOutsideRect = (event, element) => {
    const rect = element.getBoundingClientRect();
    return (
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
    );
};

function CvPdfViewerBody({ cvId, driveFileUrl, localFile, applicantName }) {
    const { theme } = useTheme();
    const activeAbortRef = useRef(null);

    const isLocalPreview = Boolean(localFile);
    const hasValidDriveUrl = Boolean(
        cvId && driveFileUrl && driveFileUrl.trim().toUpperCase() !== "TBC"
    );

    const [driveState, setDriveState] = useState({
        isLoading: !isLocalPreview && hasValidDriveUrl,
        pdfBytes: null,
        imageUrl: "",
        errorMessage:
            !isLocalPreview && !hasValidDriveUrl
                ? "No Google Drive CV link is available for this applicant."
                : "",
        needsDriveAuth: false
    });

    const localImageUrl = useMemo(() => {
        if (!localFile || !isImageFile(localFile)) return "";
        return URL.createObjectURL(localFile);
    }, [localFile]);

    useEffect(() => {
        return () => {
            if (localImageUrl) {
                URL.revokeObjectURL(localImageUrl);
            }
        };
    }, [localImageUrl]);

    useEffect(() => {
        return () => {
            if (driveState.imageUrl) {
                URL.revokeObjectURL(driveState.imageUrl);
            }
        };
    }, [driveState.imageUrl]);

    const loadDriveCv = useCallback(
        async (accessToken = null) => {
            if (!cvId) return;
            activeAbortRef.current?.abort();
            const controller = new AbortController();
            activeAbortRef.current = controller;

            setDriveState((prev) => ({
                ...prev,
                isLoading: true,
                errorMessage: "",
                needsDriveAuth: false,
                pdfBytes: null,
                imageUrl: ""
            }));

            try {
                const result = await fetchApplicantCvPdf({
                    cvId,
                    accessToken,
                    signal: controller.signal
                });
                if (controller.signal.aborted) return;

                if (String(result.contentType).toLowerCase().startsWith("image/")) {
                    const blob = new Blob([result.data], { type: result.contentType });
                    setDriveState({
                        isLoading: false,
                        pdfBytes: null,
                        imageUrl: URL.createObjectURL(blob),
                        errorMessage: "",
                        needsDriveAuth: false
                    });
                } else {
                    setDriveState({
                        isLoading: false,
                        pdfBytes: result.data,
                        imageUrl: "",
                        errorMessage: "",
                        needsDriveAuth: false
                    });
                }
            } catch (err) {
                if (err?.name === "CanceledError" || err?.code === "ERR_CANCELED") {
                    return;
                }
                if (err?.isDriveAuthError) {
                    setDriveState({
                        isLoading: false,
                        pdfBytes: null,
                        imageUrl: "",
                        errorMessage:
                            err.message ||
                            "Google Drive authorization is required to view this CV.",
                        needsDriveAuth: true
                    });
                } else {
                    setDriveState({
                        isLoading: false,
                        pdfBytes: null,
                        imageUrl: "",
                        errorMessage:
                            err?.message || "Failed to load CV PDF from Google Drive.",
                        needsDriveAuth: false
                    });
                }
            }
        },
        [cvId]
    );

    const startGoogleDriveOAuth = useGoogleOAuthLogin({
        flow: "implicit",
        scope: GOOGLE_DRIVE_SCOPES,
        onSuccess: async (tokenResponse) => {
            if (!tokenResponse?.access_token) {
                toast.error("Google did not return a Drive access token.");
                return;
            }
            await loadDriveCv(tokenResponse.access_token);
        },
        onError: (errorResponse) => {
            toast.error(
                errorResponse?.error_description || "Google Drive authorization failed."
            );
        },
        onNonOAuthError: () => {
            toast.info("Google Drive authorization popup was closed.");
        }
    });

    useEffect(() => {
        if (isLocalPreview || !hasValidDriveUrl) {
            return;
        }
        const controller = new AbortController();
        activeAbortRef.current = controller;

        fetchApplicantCvPdf({
            cvId,
            accessToken: null,
            signal: controller.signal
        })
            .then((result) => {
                if (controller.signal.aborted) return;
                if (String(result.contentType).toLowerCase().startsWith("image/")) {
                    const blob = new Blob([result.data], { type: result.contentType });
                    setDriveState({
                        isLoading: false,
                        pdfBytes: null,
                        imageUrl: URL.createObjectURL(blob),
                        errorMessage: "",
                        needsDriveAuth: false
                    });
                } else {
                    setDriveState({
                        isLoading: false,
                        pdfBytes: result.data,
                        imageUrl: "",
                        errorMessage: "",
                        needsDriveAuth: false
                    });
                }
            })
            .catch((err) => {
                if (err?.name === "CanceledError" || err?.code === "ERR_CANCELED") {
                    return;
                }
                setDriveState({
                    isLoading: false,
                    pdfBytes: null,
                    imageUrl: "",
                    errorMessage: err?.isDriveAuthError
                        ? err.message ||
                          "Google Drive authorization is required to view this CV."
                        : err?.message || "Failed to load CV PDF from Google Drive.",
                    needsDriveAuth: Boolean(err?.isDriveAuthError)
                });
            });

        return () => {
            controller.abort();
        };
    }, [isLocalPreview, hasValidDriveUrl, cvId]);

    if (isLocalPreview) {
        if (isPdfFile(localFile)) {
            return (
                <div className="cv-pdf-viewer-frame">
                    <PDFViewer
                        src={localFile}
                        features={VIEWER_FEATURES}
                        readOnly={true}
                        warnBeforeLeaving={false}
                        theme={theme}
                        style={{ width: "100%", height: "100%" }}
                    />
                </div>
            );
        }
        if (localImageUrl) {
            return (
                <div className="cv-pdf-image-wrapper">
                    <img
                        src={localImageUrl}
                        alt={`CV preview for ${applicantName || "applicant"}`}
                        className="cv-pdf-image-preview"
                    />
                </div>
            );
        }
        return (
            <div className="cv-pdf-dialog-state">
                <div className="alert alert-warning mb-0 text-center" role="alert">
                    Unsupported CV file format for inline preview.
                </div>
            </div>
        );
    }

    if (driveState.isLoading) {
        return (
            <div className="cv-pdf-dialog-state" role="status">
                <Spinner animation="border" role="status" />
                <span>Loading CV from Google Drive...</span>
            </div>
        );
    }

    if (driveState.errorMessage) {
        return (
            <div className="cv-pdf-dialog-state">
                <div className="alert alert-warning mb-0 text-center" role="alert">
                    <p className="mb-2">{driveState.errorMessage}</p>
                    {driveState.needsDriveAuth ? (
                        <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            onClick={() => startGoogleDriveOAuth()}
                        >
                            Connect Google Drive &amp; View PDF
                        </Button>
                    ) : (
                        cvId && (
                            <Button
                                type="button"
                                variant="outline-primary"
                                size="sm"
                                onClick={() => loadDriveCv()}
                            >
                                Retry
                            </Button>
                        )
                    )}
                </div>
            </div>
        );
    }

    if (driveState.imageUrl) {
        return (
            <div className="cv-pdf-image-wrapper">
                <img
                    src={driveState.imageUrl}
                    alt={`CV preview for ${applicantName || "applicant"}`}
                    className="cv-pdf-image-preview"
                />
            </div>
        );
    }

    if (driveState.pdfBytes) {
        return (
            <div className="cv-pdf-viewer-frame">
                <PDFViewer
                    src={driveState.pdfBytes}
                    features={VIEWER_FEATURES}
                    readOnly={true}
                    warnBeforeLeaving={false}
                    theme={theme}
                    style={{ width: "100%", height: "100%" }}
                />
            </div>
        );
    }

    return (
        <div className="cv-pdf-dialog-state">
            <span>No PDF available to display.</span>
        </div>
    );
}

export default function CvPdfViewerModal({
    show,
    onClose,
    cvId = null,
    driveFileUrl = "",
    localFile = null,
    applicantName = ""
}) {
    const titleId = useId();
    const dialogRef = useRef(null);
    const pressedOutsideRef = useRef(false);

    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog) return;

        if (show) {
            if (!dialog.open) {
                dialog.showModal();
            }
        } else if (dialog.open) {
            dialog.close();
        }
    }, [show]);

    const isLocalPreview = Boolean(localFile);
    const subtitle = isLocalPreview
        ? localFile?.name || "Selected CV"
        : applicantName
          ? `${applicantName} — Google Drive`
          : "Google Drive";

    const bodyKey = `${cvId ?? "none"}-${driveFileUrl}-${localFile?.name ?? "drive"}-${localFile?.lastModified ?? 0}`;

    return (
        <dialog
            ref={dialogRef}
            className="cv-pdf-dialog"
            aria-labelledby={titleId}
            onCancel={(e) => {
                e.preventDefault();
                onClose();
            }}
            onPointerDown={(e) => {
                const dialog = dialogRef.current;
                pressedOutsideRef.current = dialog ? isPointerOutsideRect(e, dialog) : false;
            }}
            onPointerUp={(e) => {
                const dialog = dialogRef.current;
                if (pressedOutsideRef.current && dialog && isPointerOutsideRect(e, dialog)) {
                    onClose();
                }
                pressedOutsideRef.current = false;
            }}
        >
            <div className="cv-pdf-dialog-header">
                <div className="cv-pdf-dialog-heading-group">
                    <FileEarmarkPdf size={20} className="flex-shrink-0" aria-hidden="true" />
                    <div className="min-w-0">
                        <h1 id={titleId} className="cv-pdf-dialog-title">
                            CV Preview
                        </h1>
                        <div className="cv-pdf-dialog-subtitle text-truncate">
                            {!isLocalPreview && (
                                <CloudCheck
                                    size={13}
                                    className="me-1 align-text-bottom"
                                    aria-hidden="true"
                                />
                            )}
                            <span>{subtitle}</span>
                        </div>
                    </div>
                </div>

                <button
                    type="button"
                    className="cv-pdf-dialog-close"
                    onClick={onClose}
                    aria-label="Close CV preview"
                    autoFocus
                >
                    <XLg size={16} aria-hidden="true" />
                </button>
            </div>

            <div className="cv-pdf-dialog-body">
                {show && (
                    <CvPdfViewerBody
                        key={bodyKey}
                        cvId={cvId}
                        driveFileUrl={driveFileUrl}
                        localFile={localFile}
                        applicantName={applicantName}
                    />
                )}
            </div>
        </dialog>
    );
}
