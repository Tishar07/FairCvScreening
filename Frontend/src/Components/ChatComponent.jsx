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
                toast.error("Google did not return a Drive access token.");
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
                        statusMessage: "Inserted into system & CV saved to Google Drive."
                    });
                } catch (err) {
                    updateCandidateState(item.messageId, item.candidateId, {
                        statusMessage: `Inserted into system, but Google Drive upload failed: ${
                            err?.message || "Unknown error"
                        }`
                    });
                }
            }

            if (uploadedCount > 0) {
                toast.success(
                    `Uploaded ${uploadedCount} applicant CV${
                        uploadedCount > 1 ? "s" : ""
                    } to Google Drive!`
                );
            }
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
                setHistoryError("Could not load past messages for this conversation.");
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
    }, [activeConversationId]);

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
                `Uploaded ${driveUpload.uploaded_count} PDF${driveUpload.uploaded_count > 1 ? "s" : ""} to Google Drive.`
            );
        } else if (driveUpload.status === "partial") {
            toast.warning(
                `Uploaded ${driveUpload.uploaded_count} PDF(s) to Google Drive; ${driveUpload.failed_count} failed.`
            );
        } else if (driveUpload.status === "auth_required") {
            toast.info(
                "PDFs scanned! Click 'Sync Drive' in the chat header to authorize Google Drive upload."
            );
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
                    statusMessage: "Inserted into system & CV saved to Google Drive.",
                    resultMeta: {
                        score: finalScore,
                        status: finalStatus,
                        applicationId: res?.application_id
                    }
                });
                if (!deferDriveOAuth) {
                    toast.success(
                        `${candidate.displayName} inserted and CV uploaded to Google Drive!`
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
                    statusMessage:
                        "Inserted into system. Authorize Google Drive to save the CV.",
                    resultMeta: {
                        score: finalScore,
                        status: finalStatus,
                        applicationId: res?.application_id
                    }
                });
                if (!deferDriveOAuth) {
                    toast.info(
                        "Applicant inserted! Please authorize Google Drive to upload the CV."
                    );
                    startGoogleDriveOAuth();
                }
                return { outcome: "inserted", res, needsDriveAuth: true };
            }

            if (driveStatus === "error") {
                const detail = res?.drive_upload?.detail || "Unknown error";
                updateCandidateState(messageId, candidate.id, {
                    status: "inserted",
                    statusMessage: `Inserted into system, but Drive upload failed: ${detail}`,
                    resultMeta: {
                        score: finalScore,
                        status: finalStatus,
                        applicationId: res?.application_id
                    }
                });
                if (!deferDriveOAuth) {
                    toast.warning(
                        `${candidate.displayName} inserted, but Drive upload failed: ${detail}`
                    );
                }
                return { outcome: "inserted", res, needsDriveAuth: false };
            }

            updateCandidateState(messageId, candidate.id, {
                status: "inserted",
                statusMessage: "Inserted into system.",
                resultMeta: {
                    score: finalScore,
                    status: finalStatus,
                    applicationId: res?.application_id
                }
            });
            if (!deferDriveOAuth) {
                toast.success(`${candidate.displayName} inserted into system!`);
            }
            return { outcome: "inserted", res, needsDriveAuth: false };
        } catch (err) {
            const errMsg = err?.message || "Failed to insert applicant.";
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
                    `Inserted ${insertedCount} applicant${
                        insertedCount > 1 ? "s" : ""
                    }! Please authorize Google Drive to upload their CVs.`
                );
                startGoogleDriveOAuth();
            } else {
                toast.success(
                    `Inserted ${insertedCount} applicant${
                        insertedCount > 1 ? "s" : ""
                    } into system!`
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
                        const score = result.res?.score ?? "N/A";
                        const status = result.res?.status ?? "Pending";
                        return `- **${cand.displayName}**: Inserted into system (Match Score: **${score}%**, Status: **${status}**).`;
                    }
                    if (result?.outcome === "already_applied") {
                        return `- **${cand.displayName}**: ${result.res?.message || "Already applied within the last 30 days."}`;
                    }
                    return `- **${cand.displayName}**: Failed to insert (${result?.error || "Unknown error"}).`;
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
                        content:
                            "Okay, the scanned applicant was not inserted into the system."
                    }
                ]);
                return;
            }
        }

        const defaultContent =
            uploadFiles.length > 1
                ? `Scanning ${uploadFiles.length} PDFs`
                : uploadFiles.length === 1
                ? `Uploaded ${uploadFiles[0].name}`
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
                content: contentText || "Received response.",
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
                    "Sorry, something went wrong while processing your request.",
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
                        aria-label="Open chat history"
                        aria-controls="mobile-chat-sidebar"
                        aria-expanded={mobileSidebarOpen}
                        title="Chat history"
                    >
                        <List size={20} aria-hidden="true" />
                    </button>
                )}
                <span
                    className="chat-conversation-title"
                    title={conversationTitle || "New Chat"}
                >
                    {conversationTitle || "New Chat"}
                </span>

                <ChatDriveSyncModal />

                {isMobile && (
                    <button
                        type="button"
                        className="mobile-chat-header-btn"
                        onClick={onNewChat}
                        aria-label="Start new chat"
                        title="New Chat"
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
                        <span>Loading conversation...</span>
                    </div>
                )}

                {!historyLoading && historyError && (
                    <div className="chat-empty-state">
                        <div className="empty-state-subtitle">{historyError}</div>
                    </div>
                )}

                {!historyLoading && !historyError && messages.length === 0 && !isPending && (
                    <div className="chat-empty-state">
                        <div className="empty-state-title">Welcome to ThemisCV</div>
                        <div className="empty-state-subtitle">
                            {activeConversationId
                                ? "No messages yet in this conversation. Send a message below to continue."
                                : "Ask questions about applicants, analyze CVs, or upload one or more PDF CVs to scan and sync."}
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
                                                                    ? `Insert ${message.insertCandidates[0].displayName} into the system for ${message.insertCandidates[0].jobTitle}?`
                                                                    : `Insert scanned applicants into the system for ${message.insertCandidates[0].jobTitle}?`}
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
                                                                    Insert All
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
                                                                    Dismiss All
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
                                                                                    Inserting &amp;
                                                                                    Scoring...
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
                                                                                        Inserted (
                                                                                        {cand
                                                                                            .resultMeta
                                                                                            ?.score ??
                                                                                            "N/A"}
                                                                                        % ·{" "}
                                                                                        {cand
                                                                                            .resultMeta
                                                                                            ?.status ??
                                                                                            "Pending"}
                                                                                        )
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
                                                                                Already applied (30d)
                                                                            </Badge>
                                                                        )}

                                                                        {cand.status ===
                                                                            "dismissed" && (
                                                                            <span className="chat-insert-candidate-meta">
                                                                                Skipped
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
                                                                                        ? "Retry Insert"
                                                                                        : "Yes, Insert Applicant"}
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
                                                                                    No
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
                                            Scanning PDF {batchProgress.current} of {batchProgress.total}
                                            {batchProgress.fileName ? `: ${batchProgress.fileName}` : "..."}
                                        </span>
                                    </div>
                                    <progress
                                        className="chat-scan-progress"
                                        value={batchProgress.completed}
                                        max={batchProgress.total}
                                        aria-label="Multi-PDF scanning progress"
                                    />
                                </div>
                            ) : (
                                <div className="loading-message">
                                    <span>Thinking...</span>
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