import { useState } from "react";
import { Badge, Button, Modal, Spinner } from "react-bootstrap";
import {
    BoxArrowUpRight,
    CloudArrowUp,
    CloudCheck,
    FileEarmarkPdf,
} from "react-bootstrap-icons";
import { useGoogleLogin as useGoogleOAuthLogin } from "@react-oauth/google";
import { toast } from "react-toastify";
import { useChatCvs, useUploadPendingChatCvs } from "../Hooks/useDrive";
import { GOOGLE_DRIVE_SCOPES } from "../Services/authServices";
import { useLanguage } from "../Hooks/useLanguage";

const formatChatCvFilename = (filePath) => {
    if (!filePath) {
        return "cv.pdf";
    }
    const base = String(filePath).split(/[\\/]/).pop() || "cv.pdf";
    return base.replace(/^[0-9a-f]{32}_/i, "");
};

const isDriveAuthError = (error) => {
    const status = error?.response?.status;
    const headerFlag = error?.response?.headers?.["x-drive-auth-error"] === "true";
    const detail = String(error?.response?.data?.detail || "").toLowerCase();
    return status === 401 && (headerFlag || detail.includes("google") || detail.includes("drive"));
};

function ChatDriveSyncModal() {
    const { t } = useLanguage();
    const [showModal, setShowModal] = useState(false);
    const { data: chatCvs = [], isLoading: listLoading } = useChatCvs();
    const uploadMutation = useUploadPendingChatCvs();

    const pendingCvs = chatCvs.filter((cv) => !cv.drive_file_id);
    const uploadedCvs = chatCvs.filter((cv) => Boolean(cv.drive_file_id));
    const pendingCount = pendingCvs.length;
    const totalCount = chatCvs.length;

    const runDriveUpload = async (accessToken = null) => {
        const result = await uploadMutation.mutateAsync({ accessToken });
        const uploadedCount = result?.uploaded_count || 0;
        const failedCount = result?.failed_count || 0;

        if (uploadedCount > 0 && failedCount === 0) {
            const folderName = result?.folder?.user_folder_name || "ThemisCV";
            toast.success(
                t("drive.uploadSuccessToast", { count: uploadedCount, folder: folderName })
            );
        } else if (uploadedCount > 0 && failedCount > 0) {
            toast.warning(
                t("drive.uploadPartialToast", { uploaded: uploadedCount, failed: failedCount })
            );
        } else if (failedCount > 0) {
            toast.error(t("drive.uploadFailedToast", { count: failedCount }));
        } else {
            toast.info(t("drive.allSyncedToast"));
        }
        return result;
    };

    const startGoogleDriveOAuth = useGoogleOAuthLogin({
        flow: "implicit",
        scope: GOOGLE_DRIVE_SCOPES,
        onSuccess: async (tokenResponse) => {
            if (!tokenResponse?.access_token) {
                toast.error(t("drive.noTokenToast"));
                return;
            }
            try {
                await runDriveUpload(tokenResponse.access_token);
            } catch (error) {
                toast.error(
                    error?.response?.data?.detail || t("drive.uploadPendingError")
                );
            }
        },
        onError: (errorResponse) => {
            toast.error(
                errorResponse?.error_description || t("drive.authFailedToast")
            );
        },
        onNonOAuthError: () => {
            toast.info(t("drive.popupClosedToast"));
        },
    });

    const handleSyncClick = async () => {
        if (pendingCount === 0) {
            setShowModal(true);
            return;
        }
        try {
            await runDriveUpload();
        } catch (error) {
            if (isDriveAuthError(error)) {
                toast.info(t("drive.authorizeHintToast"));
                startGoogleDriveOAuth();
                return;
            }
            toast.error(
                error?.response?.data?.detail || t("drive.uploadErrorFallback")
            );
        }
    };

    if (totalCount === 0 && !listLoading) {
        return null;
    }

    return (
        <>
            <div className="chat-drive-controls">
                {pendingCount > 0 ? (
                    <button
                        type="button"
                        className="chat-drive-pill pending"
                        onClick={handleSyncClick}
                        disabled={uploadMutation.isPending}
                        title={t("drive.uploadPendingTooltip")}
                    >
                        {uploadMutation.isPending ? (
                            <Spinner animation="border" size="sm" aria-hidden="true" />
                        ) : (
                            <CloudArrowUp size={15} aria-hidden="true" />
                        )}
                        <span>
                            {uploadMutation.isPending
                                ? t("drive.syncing")
                                : t("drive.syncDrive", { count: pendingCount })}
                        </span>
                    </button>
                ) : (
                    <button
                        type="button"
                        className="chat-drive-pill synced"
                        onClick={() => setShowModal(true)}
                        title={t("drive.viewSyncedTooltip")}
                    >
                        <CloudCheck size={15} aria-hidden="true" />
                        <span>{t("drive.driveSynced", { count: uploadedCvs.length })}</span>
                    </button>
                )}

                {pendingCount > 0 && (
                    <button
                        type="button"
                        className="chat-drive-list-btn"
                        onClick={() => setShowModal(true)}
                        aria-label={t("drive.viewStatusAria")}
                        title={t("drive.viewScannedTooltip")}
                    >
                        <FileEarmarkPdf size={14} aria-hidden="true" />
                    </button>
                )}
            </div>

            <Modal
                show={showModal}
                onHide={() => setShowModal(false)}
                centered
                size="lg"
                contentClassName="border-secondary rounded-4 shadow"
            >
                <Modal.Header closeButton className="border-secondary">
                    <Modal.Title className="fs-6 fw-bold d-flex align-items-center gap-2">
                        <CloudArrowUp size={18} aria-hidden="true" />
                        <span>{t("drive.modalTitle")}</span>
                    </Modal.Title>
                </Modal.Header>
                <Modal.Body className="small">
                    {listLoading ? (
                        <div className="d-flex align-items-center justify-content-center gap-2 py-4 text-body-secondary">
                            <Spinner animation="border" size="sm" aria-hidden="true" />
                            <span>{t("drive.loadingPdfs")}</span>
                        </div>
                    ) : chatCvs.length === 0 ? (
                        <p className="text-body-secondary mb-0">
                            {t("drive.noPdfs")}
                        </p>
                    ) : (
                        <div className="chat-drive-modal-list">
                            {chatCvs.map((cv) => {
                                const fileName = formatChatCvFilename(cv.filePath);
                                const candidateName = cv.cvData?.full_name;
                                const isSynced = Boolean(cv.drive_file_id);
                                return (
                                    <div key={cv.id} className="chat-drive-modal-item">
                                        <div className="chat-drive-modal-info">
                                            <FileEarmarkPdf
                                                size={16}
                                                className="selected-file-pdf-icon"
                                                aria-hidden="true"
                                            />
                                            <div className="min-w-0">
                                                <div className="fw-semibold text-truncate">
                                                    {fileName}
                                                </div>
                                                {candidateName && (
                                                    <div className="text-body-secondary text-truncate">
                                                        {candidateName}
                                                    </div>
                                                )}
                                            </div>
                                        </div>

                                        <div className="d-flex align-items-center gap-2 flex-shrink-0">
                                            <Badge bg={isSynced ? "success" : "warning"} text={isSynced ? undefined : "dark"}>
                                                {isSynced ? t("drive.synced") : t("drive.pending")}
                                            </Badge>
                                            {isSynced && (
                                                <a
                                                    href={`https://drive.google.com/file/d/${cv.drive_file_id}/view`}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-1"
                                                    aria-label={t("drive.openInDriveAria", { name: fileName })}
                                                >
                                                    <span>{t("common.open")}</span>
                                                    <BoxArrowUpRight size={12} aria-hidden="true" />
                                                </a>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </Modal.Body>
                <Modal.Footer className="border-secondary pt-2 pb-2">
                    <Button
                        type="button"
                        variant="outline-secondary"
                        size="sm"
                        onClick={() => setShowModal(false)}
                        className="rounded-pill px-3"
                    >
                        {t("common.close")}
                    </Button>
                    {pendingCount > 0 && (
                        <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            onClick={handleSyncClick}
                            disabled={uploadMutation.isPending}
                            className="rounded-pill px-3 d-inline-flex align-items-center gap-2"
                        >
                            {uploadMutation.isPending && (
                                <Spinner animation="border" size="sm" aria-hidden="true" />
                            )}
                            <span>
                                {uploadMutation.isPending
                                    ? t("drive.uploading")
                                    : t("drive.uploadPending", { count: pendingCount })}
                            </span>
                        </Button>
                    )}
                </Modal.Footer>
            </Modal>
        </>
    );
}

export default ChatDriveSyncModal;
