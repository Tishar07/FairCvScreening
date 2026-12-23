import { useEffect, useRef, useState } from "react";
import { Spinner } from "react-bootstrap";
import { Briefcase, FileEarmarkPdf, List, Pen } from "react-bootstrap-icons";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "react-toastify";
import { useSendChatMessage } from "../Hooks/useChat";
import { getConversationMessages } from "../Services/conversationService";

import ChatBarComponent from "./ChatBarComponent";
import ChatDriveSyncModal from "./ChatDriveSyncModal";
import "../Style/ChatComponent.css";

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

    const queryClient = useQueryClient();
    const { mutateAsync: sendChat, isPending } = useSendChatMessage();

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

    const handleSend = async ({ message, file, files, jobId, job }) => {
        const targetSessionId = activeConversationId;
        const uploadFiles =
            Array.isArray(files) && files.length > 0
                ? files.filter(Boolean)
                : file
                ? [file]
                : [];
        const fileNames = uploadFiles.map((item) => item.name);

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
            jobTitle: job?.title || (typeof job === "string" ? job : null),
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

            const aiMessage = {
                id: `temp-ai-${Date.now() + 1}`,
                role: "ai",
                content: contentText || "Received response.",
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