import { useEffect, useRef, useState } from "react";
import { Badge, Button, Spinner } from "react-bootstrap";
import {
    Briefcase,
    CheckCircle,
    FileEarmarkPdf,
    List,
    Pen,
    PersonPlus
} from "react-bootstrap-icons";
import { useGoogleLogin as useGoogleOAuthLogin } from "@react-oauth/google";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "react-toastify";
import { useSendChatMessage } from "../Hooks/useChat";
import {
    useCreateApplicant,
    useUploadApplicantCvToDrive
} from "../Hooks/applicantHooks/createUpdateApplicantHook";
import { GOOGLE_DRIVE_SCOPES } from "../Services/authServices";
import { getConversationMessages } from "../Services/conversationService";
import { useLanguage } from "../Hooks/useLanguage";

import ChatBarComponent from "./ChatBarComponent";
import ChatDriveSyncModal from "./ChatDriveSyncModal";
import "../Style/ChatComponent.css";

const SUPPORTED_APPLICANT_CV_EXTENSIONS = new Set([
    ".pdf",
    ".jpg",
    ".jpeg",
    ".png",
    ".webp",
    ".heic",
    ".heif"
]);

const isSupportedApplicantCvFile = (file) => {
    if (!file) return false;
    const type = String(file.type || "").toLowerCase();
    if (
        type === "application/pdf" ||
        [
            "image/jpeg",
            "image/png",
            "image/webp",
            "image/heic",
            "image/heif"
        ].includes(type)
    ) {
        return true;
    }
    const name = String(file.name || "").toLowerCase();
    const dotIdx = name.lastIndexOf(".");
    return dotIdx >= 0 && SUPPORTED_APPLICANT_CV_EXTENSIONS.has(name.slice(dotIdx));
};

const splitCandidateName = (fullName, fallbackFilename = "") => {
    const cleaned = String(fullName || "").trim();
    if (cleaned) {
        const parts = cleaned.split(/\s+/);
        if (parts.length >= 2) {
            return {
                firstName: parts[0],
                lastName: parts.slice(1).join(" "),
                displayName: cleaned
            };
        }
        return {
            firstName: parts[0],
            lastName: "",
            displayName: parts[0]
        };
    }

    const stem = String(fallbackFilename || "Candidate")
        .replace(/\.[^/.]+$/, "")
        .replace(/[_-]+/g, " ")
        .trim();
    return {
        firstName: stem || "Candidate",
        lastName: "",
        displayName: stem || "Candidate"
    };
};

const buildInsertCandidate = (scanResult, matchedFile, jobId, jobTitle, index) => {
    const cvData =
        scanResult?.cv_data && typeof scanResult.cv_data === "object"
            ? scanResult.cv_data
            : null;
    if (!cvData || !matchedFile || !isSupportedApplicantCvFile(matchedFile)) {
        return null;
    }

    const { firstName, lastName, displayName } = splitCandidateName(
        cvData.full_name,
        scanResult?.file_name || matchedFile?.name
    );

    return {
        id: `${Date.now()}-${index}`,
        fileName: scanResult?.file_name || matchedFile?.name || `CV ${index + 1}`,
        file: matchedFile,
        cvData,
        firstName,
        lastName,
        email: String(cvData.email || "").trim(),
        phone: String(cvData.phone || "").trim(),
        displayName,
        jobId: Number(jobId),
        jobTitle: jobTitle || `Job #${jobId}`,
        status: "pending",
        statusMessage: "",
        resultMeta: null
    };
};

const isConfirmInsertMessage = (text) =>
    /^(?:yes|yeah|yep|yup|sure|ok|okay|confirm|go ahead|please do|insert(?: (?:it|them|all|applicant|applicants|into(?: the)? system))?|add(?: (?:it|them|all|applicant|applicants|to(?: the)? system))?)[.!]*$/i.test(
        String(text || "").trim()
    );

const isDeclineInsertMessage = (text) =>
    /^(?:no|nope|nah|no thanks|cancel|skip|don'?t|dont|not now)[.!]*$/i.test(
        String(text || "").trim()
    );

const formatStreamingSection = (result, index, total) => {
    const fileName = result?.file_name || `Document ${index + 1}`;
    if (result?.status === "error") {
        return `> **Document ${index + 1} of ${total}:** \`${fileName}\`\n\nFailed to scan \`${fileName}\`: ${result.error || "Unknown error"}`;
    }
    return `> **Document ${index + 1} of ${total}:** \`${fileName}\`\n\n${(result?.output || "").trim()}`;
};

function ChatComponent({
    activeConversationId = null,
    onConversationCreated,
    isMobile = false,
    mobileSidebarOpen = false,
    onOpenMobileSidebar,
    onNewChat,
}) {
    const [messages, setMessages] = useState([]);
    const [conversationTitle, setConversationTitle] = useState(null);
    const [historyLoading, setHistoryLoading] = useState(Boolean(activeConversationId));
    const [historyError, setHistoryError] = useState(null);
    const [prevConversationId, setPrevConversationId] = useState(activeConversationId);
    const [justCreatedConversationId, setJustCreatedConversationId] = useState(null);
    const [batchProgress, setBatchProgress] = useState(null);
    const [streamingSections, setStreamingSections] = useState([]);

    const messagesContainerRef = useRef(null);
    const shouldAutoScroll = useRef(true);
    const skipHistoryFetchIdRef = useRef(null);
    const activeConversationIdRef = useRef(activeConversationId);
    const pendingDriveUploadsRef = useRef([]);

    const queryClient = useQueryClient();
    const { languageInfo, t, statusLabel } = useLanguage();
    const { mutateAsync: sendChat, isPending } = useSendChatMessage();
    const createApplicantMutation = useCreateApplicant();
    const uploadCvDriveMutation = useUploadApplicantCvToDrive();

    const updateCandidateState = (messageId, candidateId, patch) => {
        setMessages((previous) =>
            previous.map((msg) => {
                if (msg.id !== messageId || !Array.isArray(msg.insertCandidates)) {
                    return msg;
                }
                return {
                    ...msg,
                    insertCandidates: msg.insertCandidates.map((cand) =>
                        cand.id === candidateId ? { ...cand, ...patch } : cand
                    )
                };
            })
        );
    };

    const startGoogleDriveOAuth = useGoogleOAuthLogin({
        flow: "implicit",
        scope: GOOGLE_DRIVE_SCOPES,
        onSuccess: async (tokenResponse) => {
            const pendingList = pendingDriveUploadsRef.current;
            if (!tokenResponse?.access_token) {
                toast.error(t("drive.noTokenToast"));
                return;
            }
            if (!Array.isArray(pendingList) || pendingList.length === 0) {
                return;
            }
            pendingDriveUploadsRef.current = [];

            let uploadedCount = 0;
            for (const item of pendingList) {
                try {
                    await uploadCvDriveMutation.mutateAsync({
                        cvId: item.cvId,
                        file: item.file,
                        accessToken: tokenResponse.access_token
                    });
                    uploadedCount += 1;
                    updateCandidateState(item.messageId, item.candidateId, {
                        statusMessage: t("chat.insertedAndDrive")
                    });
                } catch (err) {
                    updateCandidateState(item.messageId, item.candidateId, {
                        statusMessage: t("chat.insertedDriveFailed", {
                            error: err?.message || "Unknown error"
                        })
                    });
                }
            }

            if (uploadedCount > 0) {
                toast.success(
                    t("drive.uploadedApplicantsCount", { count: uploadedCount })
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
        }
    });

    if (activeConversationId !== prevConversationId) {
        setPrevConversationId(activeConversationId);
        setBatchProgress(null);
        setStreamingSections([]);
        if (!activeConversationId || activeConversationId !== justCreatedConversationId) {
            setMessages([]);
            setConversationTitle(null);
            setHistoryError(null);
            setHistoryLoading(Boolean(activeConversationId));
        } else {
            setJustCreatedConversationId(null);
        }
    }

    useEffect(() => {
        activeConversationIdRef.current = activeConversationId;
    }, [activeConversationId]);

    useEffect(() => {
        if (!activeConversationId) {
            return;
        }

        if (skipHistoryFetchIdRef.current === activeConversationId) {
            skipHistoryFetchIdRef.current = null;
            return;
        }

        let cancelled = false;

        const loadConversation = async () => {
            try {
                const data = await getConversationMessages(activeConversationId);
                if (cancelled || activeConversationIdRef.current !== activeConversationId) {
                    return;
                }

                setConversationTitle(data?.conversation?.title || null);
                setMessages(
                    (data?.messages || []).map((msg) => ({
                        id: msg.id,
                        role: msg.role,
                        content: msg.content,
                        fileName: msg.file_name || null,
                        fileNames:
                            Array.isArray(msg.file_names) && msg.file_names.length > 0
                                ? msg.file_names
                                : msg.file_name
                                ? [msg.file_name]
                                : [],
                        jobTitle: msg.job_title || null,
                    }))
                );
                shouldAutoScroll.current = true;
            } catch (error) {
                if (cancelled || activeConversationIdRef.current !== activeConversationId) {
                    return;
                }
                console.error(
                    "Failed to load conversation history:",
                    error.response?.data || error.message
                );
                setHistoryError(t("chat.loadHistoryError"));
            } finally {
                if (!cancelled && activeConversationIdRef.current === activeConversationId) {
                    setHistoryLoading(false);
                }
            }
        };

        loadConversation();

        return () => {
            cancelled = true;
        };
    }, [activeConversationId, t]);

    const handleScroll = () => {
        const container = messagesContainerRef.current;
        if (!container) {
            return;
        }
        const distanceFromBottom =
            container.scrollHeight -
            container.scrollTop -
            container.clientHeight;

        shouldAutoScroll.current = distanceFromBottom < 100;
    };

    useEffect(() => {
        const container = messagesContainerRef.current;
        if (!container) {
            return;
        }
        if (shouldAutoScroll.current) {
            container.scrollTo({
                top: container.scrollHeight,
                behavior: "smooth",
            });
        }
    }, [messages, isPending, streamingSections, batchProgress]);

    const notifyDriveUploadResult = (driveUpload) => {
        if (!driveUpload) {
            return;
        }
        if (driveUpload.status === "uploaded" && driveUpload.uploaded_count > 0) {
            toast.success(
                t("chat.pdfsUploadedSuccess", { count: driveUpload.uploaded_count })
            );
        } else if (driveUpload.status === "partial") {
            toast.warning(
                t("chat.pdfsUploadedPartial", {
                    uploaded: driveUpload.uploaded_count,
                    failed: driveUpload.failed_count
                })
            );
        } else if (driveUpload.status === "auth_required") {
            toast.info(t("chat.pdfsScannedSyncHint"));
        }
    };

    const insertSingleCandidate = async (
        messageId,
        candidate,
        { deferDriveOAuth = false } = {}
    ) => {
        if (!candidate || candidate.status === "inserting" || candidate.status === "inserted") {
            return null;
        }

        updateCandidateState(messageId, candidate.id, {
            status: "inserting",
            statusMessage: ""
        });

        try {
            const res = await createApplicantMutation.mutateAsync({
                firstName: candidate.firstName,
                lastName: candidate.lastName,
                email: candidate.email,
                phone: candidate.phone,
                jobId: candidate.jobId,
                parsed_text: candidate.cvData,
                score: 0,
                status: "Pending",
                file: candidate.file
            });

            const msgLower = String(res?.message || "").toLowerCase();
            if (
                res?.already_applied ||
                msgLower.includes("already made application") ||
                msgLower.includes("already applied")
            ) {
                updateCandidateState(messageId, candidate.id, {
                    status: "already_applied",
                    statusMessage: res.message
                });
                toast.warning(res.message);
                return { outcome: "already_applied", res };
            }

            const finalScore =
                res?.score !== undefined && res?.score !== null ? res.score : "N/A";
            const finalStatus = res?.status || "Pending";
            const driveStatus = res?.drive_upload?.status;

            if (driveStatus === "uploaded") {
                updateCandidateState(messageId, candidate.id, {
                    status: "inserted",
                    statusMessage: t("chat.insertedAndDrive"),
                    resultMeta: {
                        score: finalScore,
                        status: finalStatus,
                        applicationId: res?.application_id
                    }
                });
                if (!deferDriveOAuth) {
                    toast.success(
                        t("chat.insertedToastSingleDrive", { name: candidate.displayName })
                    );
                }
                return { outcome: "inserted", res, needsDriveAuth: false };
            }

            if (driveStatus === "auth_required" && candidate.file && res?.cv_id) {
                pendingDriveUploadsRef.current.push({
                    messageId,
                    candidateId: candidate.id,
                    cvId: res.cv_id,
                    file: candidate.file
                });
                updateCandidateState(messageId, candidate.id, {
                    status: "inserted",
                    statusMessage: t("chat.insertedAuthorizeDrive"),
                    resultMeta: {
                        score: finalScore,
                        status: finalStatus,
                        applicationId: res?.application_id
                    }
                });
                if (!deferDriveOAuth) {
                    toast.info(t("chat.insertedAuthorizeDrive"));
                    startGoogleDriveOAuth();
                }
                return { outcome: "inserted", res, needsDriveAuth: true };
            }

            if (driveStatus === "error") {
                const detail = res?.drive_upload?.detail || "Unknown error";
                updateCandidateState(messageId, candidate.id, {
                    status: "inserted",
                    statusMessage: t("chat.insertedDriveFailed", { error: detail }),
                    resultMeta: {
                        score: finalScore,
                        status: finalStatus,
                        applicationId: res?.application_id
                    }
                });
                if (!deferDriveOAuth) {
                    toast.warning(t("chat.insertedDriveFailed", { error: detail }));
                }
                return { outcome: "inserted", res, needsDriveAuth: false };
            }

            updateCandidateState(messageId, candidate.id, {
                status: "inserted",
                statusMessage: t("chat.insertedSuccess"),
                resultMeta: {
                    score: finalScore,
                    status: finalStatus,
                    applicationId: res?.application_id
                }
            });
            if (!deferDriveOAuth) {
                toast.success(t("chat.insertedToastSingle", { name: candidate.displayName }));
            }
            return { outcome: "inserted", res, needsDriveAuth: false };
        } catch (err) {
            const errMsg = err?.message || t("chat.insertFailed");
            updateCandidateState(messageId, candidate.id, {
                status: "error",
                statusMessage: errMsg
            });
            toast.error(errMsg);
            return { outcome: "error", error: errMsg };
        }
    };

    const handleInsertCandidates = async (messageId, candidates) => {
        const targets = (candidates || []).filter(
            (item) => item.status === "pending" || item.status === "error"
        );
        if (targets.length === 0) return [];

        const outcomes = [];
        let insertedCount = 0;
        let needsDriveAuth = false;

        for (const cand of targets) {
            const result = await insertSingleCandidate(messageId, cand, {
                deferDriveOAuth: targets.length > 1
            });
            outcomes.push({ cand, result });
            if (result?.outcome === "inserted") {
                insertedCount += 1;
                if (result.needsDriveAuth) {
                    needsDriveAuth = true;
                }
            }
        }

        if (targets.length > 1 && insertedCount > 0) {
            if (needsDriveAuth) {
                toast.info(
                    t("chat.insertedToastMultiDrive", { count: insertedCount })
                );
                startGoogleDriveOAuth();
            } else {
                toast.success(
                    t("chat.insertedToastMulti", { count: insertedCount })
                );
            }
        }

        return outcomes;
    };

    const handleDismissCandidates = (messageId, candidateIds = null) => {
        setMessages((previous) =>
            previous.map((msg) => {
                if (msg.id !== messageId || !Array.isArray(msg.insertCandidates)) {
                    return msg;
                }
                return {
                    ...msg,
                    insertCandidates: msg.insertCandidates.map((cand) => {
                        if (
                            (candidateIds === null || candidateIds.includes(cand.id)) &&
                            (cand.status === "pending" || cand.status === "error")
                        ) {
                            return { ...cand, status: "dismissed" };
                        }
                        return cand;
                    })
                };
            })
        );
    };

    const handleSend = async ({ message, file, files, jobId, job }) => {
        const targetSessionId = activeConversationId;
        const uploadFiles =
            Array.isArray(files) && files.length > 0
                ? files.filter(Boolean)
                : file
                ? [file]
                : [];
        const fileNames = uploadFiles.map((item) => item.name);
        const resolvedJobId = jobId || job?.id || null;
        const resolvedJobTitle =
            job?.title || (typeof job === "string" ? job : null);

        // Handle plain-text Yes/No confirmation for a pending applicant-insert prompt
        if (uploadFiles.length === 0 && message) {
            const latestPromptMsg = [...messages]
                .reverse()
                .find(
                    (msg) =>
                        msg.role === "ai" &&
                        Array.isArray(msg.insertCandidates) &&
                        msg.insertCandidates.some((c) => c.status === "pending")
                );

            if (latestPromptMsg && isConfirmInsertMessage(message)) {
                const pendingCands = latestPromptMsg.insertCandidates.filter(
                    (c) => c.status === "pending"
                );
                setMessages((previous) => [
                    ...previous,
                    {
                        id: `temp-user-${Date.now()}`,
                        role: "user",
                        content: message,
                        fileName: null,
                        fileNames: [],
                        jobTitle: resolvedJobTitle
                    }
                ]);
                const outcomes = await handleInsertCandidates(
                    latestPromptMsg.id,
                    pendingCands
                );
                const summaryLines = outcomes.map(({ cand, result }) => {
                    if (result?.outcome === "inserted") {
                        const score = result.res?.score ?? t("common.na");
                        const status = statusLabel(result.res?.status ?? "Pending");
                        return t("chat.summaryInserted", {
                            name: cand.displayName,
                            score,
                            status
                        });
                    }
                    if (result?.outcome === "already_applied") {
                        return t("chat.summaryAlreadyApplied", {
                            name: cand.displayName,
                            message: result.res?.message || t("chat.alreadyApplied30d")
                        });
                    }
                    return t("chat.summaryFailed", {
                        name: cand.displayName,
                        error: result?.error || "Unknown error"
                    });
                });
                if (summaryLines.length > 0) {
                    setMessages((previous) => [
                        ...previous,
                        {
                            id: `temp-ai-${Date.now() + 1}`,
                            role: "ai",
                            content: summaryLines.join("\n")
                        }
                    ]);
                }
                return;
            }

            if (latestPromptMsg && isDeclineInsertMessage(message)) {
                handleDismissCandidates(latestPromptMsg.id);
                setMessages((previous) => [
                    ...previous,
                    {
                        id: `temp-user-${Date.now()}`,
                        role: "user",
                        content: message,
                        fileName: null,
                        fileNames: [],
                        jobTitle: resolvedJobTitle
                    },
                    {
                        id: `temp-ai-${Date.now() + 1}`,
                        role: "ai",
                        content: t("chat.declinedInsertMsg")
                    }
                ]);
                return;
            }
        }

        const defaultContent =
            uploadFiles.length > 1
                ? t("chat.scanningMultipleMsg", { count: uploadFiles.length })
                : uploadFiles.length === 1
                ? t("chat.uploadedSingleMsg", { name: uploadFiles[0].name })
                : "";

        const userMessage = {
            id: `temp-user-${Date.now()}`,
            role: "user",
            content: message || defaultContent,
            fileName: fileNames[0] || null,
            fileNames,
            jobTitle: resolvedJobTitle,
        };

        setMessages((previous) => [...previous, userMessage]);
        setHistoryError(null);
        setStreamingSections([]);
        if (uploadFiles.length > 1) {
            setBatchProgress({
                current: 1,
                completed: 0,
                total: uploadFiles.length,
                fileName: uploadFiles[0].name,
            });
        } else {
            setBatchProgress(null);
        }
        shouldAutoScroll.current = true;

        let resolvedSessionId = targetSessionId;

        try {
            const data = await sendChat({
                message,
                file,
                files: uploadFiles,
                jobId: jobId || job?.id,
                sessionId: targetSessionId,
                onConversationCreated: (newConversation) => {
                    resolvedSessionId = newConversation.id;
                    skipHistoryFetchIdRef.current = newConversation.id;
                    setJustCreatedConversationId(newConversation.id);
                    setConversationTitle(newConversation.title);
                    queryClient.invalidateQueries({ queryKey: ["conversations"] });
                    onConversationCreated?.(newConversation);
                },
                onProgress: (event) => {
                    if (
                        activeConversationIdRef.current !== null &&
                        resolvedSessionId &&
                        activeConversationIdRef.current !== resolvedSessionId
                    ) {
                        return;
                    }
                    setBatchProgress((prev) => ({
                        current: (event.index ?? 0) + 1,
                        completed: prev?.completed ?? 0,
                        total: event.total ?? uploadFiles.length,
                        fileName: event.file_name || "",
                    }));
                },
                onFileResult: (event) => {
                    if (
                        activeConversationIdRef.current !== null &&
                        resolvedSessionId &&
                        activeConversationIdRef.current !== resolvedSessionId
                    ) {
                        return;
                    }
                    const section = formatStreamingSection(
                        event.result,
                        event.index ?? 0,
                        event.total ?? uploadFiles.length
                    );
                    setStreamingSections((previous) => [...previous, section]);
                    setBatchProgress((prev) =>
                        prev
                            ? {
                                  ...prev,
                                  completed: (event.index ?? 0) + 1,
                              }
                            : prev
                    );
                },
            });

            if (
                activeConversationIdRef.current !== null &&
                (data?.session_id || resolvedSessionId) &&
                activeConversationIdRef.current !== (data?.session_id || resolvedSessionId)
            ) {
                return;
            }

            if (data?.conversation?.title) {
                setConversationTitle(data.conversation.title);
            }

            const contentText =
                data?.output ||
                (Array.isArray(data)
                    ? data[0]?.output
                    : data?.message || data?.text);

            const scanResults = Array.isArray(data?.results) ? data.results : [];
            const insertCandidates =
                uploadFiles.length > 0 && resolvedJobId
                    ? scanResults
                          .filter((item) => item?.status === "scanned" && item?.cv_data)
                          .map((item, idx) => {
                              const matchedFile =
                                  uploadFiles[idx] &&
                                  uploadFiles[idx].name === item.file_name
                                      ? uploadFiles[idx]
                                      : uploadFiles.find(
                                            (candidateFile) =>
                                                candidateFile.name === item.file_name
                                        ) || uploadFiles[idx];
                              return buildInsertCandidate(
                                  item,
                                  matchedFile,
                                  resolvedJobId,
                                  resolvedJobTitle,
                                  idx
                              );
                          })
                          .filter(Boolean)
                    : [];

            const aiMessage = {
                id: `temp-ai-${Date.now() + 1}`,
                role: "ai",
                content: contentText || t("chat.receivedResponse"),
                insertCandidates
            };

            setBatchProgress(null);
            setStreamingSections([]);
            setMessages((previous) => [...previous, aiMessage]);
            notifyDriveUploadResult(data?.drive_upload);
        } catch (error) {
            console.error(
                "Chat API error:",
                error.response?.data || error.message
            );

            if (
                activeConversationIdRef.current !== null &&
                resolvedSessionId &&
                activeConversationIdRef.current !== resolvedSessionId
            ) {
                return;
            }

            setBatchProgress(null);
            setStreamingSections([]);

            const errorMessage = {
                id: `temp-err-${Date.now() + 1}`,
                role: "ai",
                content:
                    error.response?.data?.detail ||
                    error.message ||
                    t("chat.genericError"),
            };

            setMessages((previous) => [...previous, errorMessage]);
        }
    };

    const streamingMarkdown = streamingSections.join("\n\n---\n\n");

    return (
        <div className="chat-panel">
            <div className="chat-conversation-header">
                {isMobile && (
                    <button
                        type="button"
                        className="mobile-chat-header-btn"
                        onClick={onOpenMobileSidebar}
                        aria-label={t("chat.chatHistory")}
                        aria-controls="mobile-chat-sidebar"
                        aria-expanded={mobileSidebarOpen}
                        title={t("chat.chatHistory")}
                    >
                        <List size={20} aria-hidden="true" />
                    </button>
                )}
                <span
                    className="chat-conversation-title"
                    title={conversationTitle || t("chat.newChat")}
                >
                    {conversationTitle || t("chat.newChat")}
                </span>

                <Badge
                    bg="secondary"
                    className="d-inline-flex align-items-center gap-1 me-2 flex-shrink-0"
                    title={t("nav.languageMenuHint")}
                >
                    <i className="bi bi-translate" aria-hidden="true"></i>
                    <span>{t("chat.aiLanguageBadge", { language: languageInfo.nativeName })}</span>
                </Badge>

                <ChatDriveSyncModal />

                {isMobile && (
                    <button
                        type="button"
                        className="mobile-chat-header-btn"
                        onClick={onNewChat}
                        aria-label={t("chat.startNewChat")}
                        title={t("chat.newChat")}
                    >
                        <Pen size={17} aria-hidden="true" />
                    </button>
                )}
            </div>

            <div
                ref={messagesContainerRef}
                className="chat-messages"
                onScroll={handleScroll}
            >
                {historyLoading && (
                    <div className="chat-history-loading">
                        <Spinner animation="border" size="sm" />
                        <span>{t("chat.loadingConversation")}</span>
                    </div>
                )}

                {!historyLoading && historyError && (
                    <div className="chat-empty-state">
                        <div className="empty-state-subtitle">{historyError}</div>
                    </div>
                )}

                {!historyLoading && !historyError && messages.length === 0 && !isPending && (
                    <div className="chat-empty-state">
                        <div className="empty-state-title">{t("chat.welcomeTitle")}</div>
                        <div className="empty-state-subtitle">
                            {activeConversationId
                                ? t("chat.emptyConversation")
                                : t("chat.welcomeSubtitle")}
                        </div>
                    </div>
                )}

                {!historyLoading &&
                    messages.map((message) => {
                        const attachedFiles =
                            Array.isArray(message.fileNames) && message.fileNames.length > 0
                                ? message.fileNames
                                : message.fileName
                                ? [message.fileName]
                                : [];

                        return (
                            <div
                                key={message.id}
                                className={`message-row ${message.role}`}
                            >
                                {message.role === "user" ? (
                                    <div className="user-message">
                                        {message.jobTitle && (
                                            <div className="user-job-tag">
                                                <Briefcase size={12} aria-hidden="true" />
                                                <span>{message.jobTitle}</span>
                                            </div>
                                        )}
                                        {message.content && <div>{message.content}</div>}
                                        {attachedFiles.length > 0 && (
                                            <div className="user-files-list">
                                                {attachedFiles.map((name, idx) => (
                                                    <div key={`${name}-${idx}`} className="user-file">
                                                        <FileEarmarkPdf size={13} aria-hidden="true" />
                                                        <span>{name}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                ) : (
                                    <div className="ai-message">
                                        <ReactMarkdown remarkPlugins={[remarkGfm]}>
                                            {message.content}
                                        </ReactMarkdown>

                                        {Array.isArray(message.insertCandidates) &&
                                            message.insertCandidates.length > 0 && (
                                                <div className="chat-insert-prompt">
                                                    <div className="chat-insert-prompt-header">
                                                        <div className="chat-insert-prompt-title">
                                                            <PersonPlus
                                                                size={15}
                                                                aria-hidden="true"
                                                            />
                                                            <span>
                                                                {message.insertCandidates
                                                                    .length === 1
                                                                    ? t("chat.insertSingleTitle", {
                                                                          name: message.insertCandidates[0].displayName,
                                                                          job: message.insertCandidates[0].jobTitle,
                                                                      })
                                                                    : t("chat.insertMultiTitle", {
                                                                          job: message.insertCandidates[0].jobTitle,
                                                                      })}
                                                            </span>
                                                        </div>

                                                        {message.insertCandidates.filter(
                                                            (c) =>
                                                                c.status === "pending" ||
                                                                c.status === "error"
                                                        ).length > 1 && (
                                                            <div className="chat-insert-prompt-actions">
                                                                <Button
                                                                    type="button"
                                                                    size="sm"
                                                                    variant="success"
                                                                    disabled={
                                                                        createApplicantMutation.isPending ||
                                                                        uploadCvDriveMutation.isPending
                                                                    }
                                                                    onClick={() =>
                                                                        handleInsertCandidates(
                                                                            message.id,
                                                                            message.insertCandidates
                                                                        )
                                                                    }
                                                                >
                                                                    {t("chat.insertAll")}
                                                                </Button>
                                                                <Button
                                                                    type="button"
                                                                    size="sm"
                                                                    variant="outline-secondary"
                                                                    disabled={
                                                                        createApplicantMutation.isPending ||
                                                                        uploadCvDriveMutation.isPending
                                                                    }
                                                                    onClick={() =>
                                                                        handleDismissCandidates(
                                                                            message.id
                                                                        )
                                                                    }
                                                                >
                                                                    {t("chat.dismissAll")}
                                                                </Button>
                                                            </div>
                                                        )}
                                                    </div>

                                                    <div className="chat-insert-candidates-list">
                                                        {message.insertCandidates.map(
                                                            (cand) => (
                                                                <div
                                                                    key={cand.id}
                                                                    className="chat-insert-candidate-row"
                                                                >
                                                                    <div className="chat-insert-candidate-info">
                                                                        <span className="fw-semibold">
                                                                            {cand.displayName}
                                                                        </span>
                                                                        {cand.email && (
                                                                            <span className="chat-insert-candidate-meta">
                                                                                {cand.email}
                                                                            </span>
                                                                        )}
                                                                        {cand.statusMessage && (
                                                                            <span className="chat-insert-candidate-status-text">
                                                                                {cand.statusMessage}
                                                                            </span>
                                                                        )}
                                                                    </div>

                                                                    <div className="chat-insert-candidate-actions">
                                                                        {cand.status ===
                                                                            "inserting" && (
                                                                            <span className="chat-insert-state-pill">
                                                                                <Spinner
                                                                                    animation="border"
                                                                                    size="sm"
                                                                                    aria-hidden="true"
                                                                                />
                                                                                <span>
                                                                                    {t("chat.insertingScoring")}
                                                                                </span>
                                                                            </span>
                                                                        )}

                                                                        {cand.status ===
                                                                            "inserted" && (
                                                                            <div className="d-flex flex-wrap align-items-center gap-1">
                                                                                <Badge
                                                                                    bg="success"
                                                                                    className="d-inline-flex align-items-center gap-1"
                                                                                >
                                                                                    <CheckCircle
                                                                                        size={11}
                                                                                        aria-hidden="true"
                                                                                    />
                                                                                    <span>
                                                                                        {statusLabel(
                                                                                            cand
                                                                                                .resultMeta
                                                                                                ?.status ??
                                                                                                "Pending"
                                                                                        )}{" "}
                                                                                        (
                                                                                        {cand
                                                                                            .resultMeta
                                                                                            ?.score ??
                                                                                            "N/A"}
                                                                                        %)
                                                                                    </span>
                                                                                </Badge>
                                                                            </div>
                                                                        )}

                                                                        {cand.status ===
                                                                            "already_applied" && (
                                                                            <Badge
                                                                                bg="warning"
                                                                                text="dark"
                                                                            >
                                                                                {t("chat.alreadyApplied30d")}
                                                                            </Badge>
                                                                        )}

                                                                        {cand.status ===
                                                                            "dismissed" && (
                                                                            <span className="chat-insert-candidate-meta">
                                                                                {t("chat.skipped")}
                                                                            </span>
                                                                        )}

                                                                        {(cand.status ===
                                                                            "pending" ||
                                                                            cand.status ===
                                                                                "error") && (
                                                                            <>
                                                                                <Button
                                                                                    type="button"
                                                                                    size="sm"
                                                                                    variant="success"
                                                                                    disabled={
                                                                                        createApplicantMutation.isPending ||
                                                                                        uploadCvDriveMutation.isPending
                                                                                    }
                                                                                    onClick={() =>
                                                                                        insertSingleCandidate(
                                                                                            message.id,
                                                                                            cand
                                                                                        )
                                                                                    }
                                                                                >
                                                                                    {cand.status ===
                                                                                    "error"
                                                                                        ? t("chat.retryInsert")
                                                                                        : t("chat.yesInsert")}
                                                                                </Button>
                                                                                <Button
                                                                                    type="button"
                                                                                    size="sm"
                                                                                    variant="outline-secondary"
                                                                                    disabled={
                                                                                        createApplicantMutation.isPending ||
                                                                                        uploadCvDriveMutation.isPending
                                                                                    }
                                                                                    onClick={() =>
                                                                                        handleDismissCandidates(
                                                                                            message.id,
                                                                                            [cand.id]
                                                                                        )
                                                                                    }
                                                                                >
                                                                                    {t("common.no")}
                                                                                </Button>
                                                                            </>
                                                                        )}
                                                                    </div>
                                                                </div>
                                                            )
                                                        )}
                                                    </div>
                                                </div>
                                            )}
                                    </div>
                                )}
                            </div>
                        );
                    })}

                {isPending && (
                    <div className="message-row ai">
                        <div className="ai-message">
                            {streamingMarkdown && (
                                <div className="mb-3">
                                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                                        {streamingMarkdown}
                                    </ReactMarkdown>
                                </div>
                            )}

                            {batchProgress ? (
                                <div className="chat-scan-status" role="status" aria-live="polite">
                                    <div className="chat-scan-status-text">
                                        <Spinner animation="border" size="sm" aria-hidden="true" />
                                        <span>
                                            {t("chat.scanningProgress", {
                                                current: batchProgress.current,
                                                total: batchProgress.total,
                                            })}
                                            {batchProgress.fileName ? `: ${batchProgress.fileName}` : "..."}
                                        </span>
                                    </div>
                                    <progress
                                        className="chat-scan-progress"
                                        value={batchProgress.completed}
                                        max={batchProgress.total}
                                        aria-label={t("chat.scanningProgressAria")}
                                    />
                                </div>
                            ) : (
                                <div className="loading-message">
                                    <span>{t("chat.thinking")}</span>
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </div>

            <div className="chat-input-container">
                <ChatBarComponent
                    onSend={handleSend}
                    loading={isPending || historyLoading}
                />
            </div>
        </div>
    );
}

export default ChatComponent;