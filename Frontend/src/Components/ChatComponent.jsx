import { useEffect, useRef, useState } from "react";
import { Spinner } from "react-bootstrap";
import { Briefcase, List, Pen } from "react-bootstrap-icons";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { useQueryClient } from "@tanstack/react-query";
import { useSendChatMessage } from "../Hooks/useChat";
import { getConversationMessages } from "../Services/conversationService";

import ChatBarComponent from "./ChatBarComponent";
import "../Style/ChatComponent.css";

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

    const messagesContainerRef = useRef(null);
    const shouldAutoScroll = useRef(true);
    const skipHistoryFetchIdRef = useRef(null);
    const activeConversationIdRef = useRef(activeConversationId);

    const queryClient = useQueryClient();
    const { mutateAsync: sendChat, isPending } = useSendChatMessage();

    if (activeConversationId !== prevConversationId) {
        setPrevConversationId(activeConversationId);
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
    }, [messages, isPending]);

    const handleSend = async ({ message, file, jobId, job }) => {
        const targetSessionId = activeConversationId;

        const userMessage = {
            id: `temp-user-${Date.now()}`,
            role: "user",
            content: message || (file ? `Uploaded ${file.name}` : ""),
            fileName: file ? file.name : null,
            jobTitle: job?.title || (typeof job === "string" ? job : null),
        };

        setMessages((previous) => [...previous, userMessage]);
        setHistoryError(null);
        shouldAutoScroll.current = true;

        let resolvedSessionId = targetSessionId;

        try {
            const data = await sendChat({
                message,
                file,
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
            });

            const finalSessionId = data?.session_id || resolvedSessionId;
            if (
                activeConversationIdRef.current !== null &&
                finalSessionId &&
                activeConversationIdRef.current !== finalSessionId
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

            setMessages((previous) => [...previous, aiMessage]);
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

            const errorMessage = {
                id: `temp-err-${Date.now() + 1}`,
                role: "ai",
                content:
                    error.response?.data?.detail ||
                    "Sorry, something went wrong while processing your request.",
            };

            setMessages((previous) => [...previous, errorMessage]);
        }
    };

    return (
        <div className="chat-panel">
            {(conversationTitle || isMobile) && (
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
            )}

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
                                : "Ask questions about applicants, analyze CVs, or upload candidate documents to get started."}
                        </div>
                    </div>
                )}

                {!historyLoading &&
                    messages.map((message) => (
                        <div
                            key={message.id}
                            className={`message-row ${message.role}`}
                        >
                            {message.role === "user" ? (
                                <div className="user-message">
                                    {message.jobTitle && (
                                        <div className="user-job-tag">
                                            <Briefcase size={12} />
                                            <span>{message.jobTitle}</span>
                                        </div>
                                    )}
                                    <div>{message.content}</div>
                                    {message.fileName && (
                                        <div className="user-file">
                                            {message.fileName}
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
                    ))}

                {isPending && (
                    <div className="message-row ai">
                        <div className="ai-message loading-message">
                            <span>Thinking...</span>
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