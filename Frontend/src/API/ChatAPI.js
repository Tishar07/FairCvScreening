import api from "./axios";
import { createConversation } from "../Services/conversationService";
import { clearStoredToken, getStoredToken } from "../Services/authServices";
import { getStoredLanguage } from "../i18n/translations";

const resolveTitleSeed = (message, uploadFiles) => {
    const trimmed = (message || "").trim();
    if (trimmed) {
        return trimmed;
    }
    if (uploadFiles.length > 1) {
        return `Review ${uploadFiles.length} CVs (${uploadFiles[0].name})`;
    }
    if (uploadFiles.length === 1) {
        return uploadFiles[0].name;
    }
    return "New Conversation";
};

const sendChatBatchStream = async ({
    formData,
    createdConversation,
    onProgress,
    onFileResult,
}) => {
    const baseUrl = (import.meta.env.VITE_SERVER_URL || "").replace(/\/+$/, "");
    const token = getStoredToken();
    const language = getStoredLanguage();
    const headers = {
        "X-App-Language": language,
        "Accept-Language": language,
    };
    if (token) {
        headers.Authorization = `Bearer ${token}`;
    }

    const response = await fetch(`${baseUrl}/chat/send-stream`, {
        method: "POST",
        headers,
        body: formData,
    });

    if (response.status === 401) {
        clearStoredToken();
        if (typeof window !== "undefined") {
            window.dispatchEvent(new Event("auth:unauthorized"));
        }
    }

    if (!response.ok) {
        let detail = `Failed to scan uploaded files (${response.status}).`;
        try {
            const errJson = await response.json();
            if (errJson?.detail) {
                detail = errJson.detail;
            }
        } catch {
            // Keep default detail if error body is not JSON.
        }
        const err = new Error(detail);
        err.response = { data: { detail }, status: response.status };
        throw err;
    }

    if (!response.body) {
        throw new Error("Streaming response is unavailable in this browser.");
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let finalPayload = null;

    const handleLine = (rawLine) => {
        const line = rawLine.trim();
        if (!line) {
            return;
        }
        const event = JSON.parse(line);
        if (event.type === "progress") {
            onProgress?.(event);
        } else if (event.type === "file_result") {
            onFileResult?.(event);
        } else if (event.type === "error") {
            const err = new Error(event.detail || "Failed to scan uploaded PDFs.");
            err.response = { data: { detail: err.message } };
            throw err;
        } else if (event.type === "done") {
            finalPayload = event;
        }
    };

    while (true) {
        const { value, done } = await reader.read();
        if (done) {
            break;
        }
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
            handleLine(line);
        }
    }

    if (buffer.trim()) {
        handleLine(buffer);
    }

    if (!finalPayload) {
        throw new Error("Chat stream ended before returning scan results.");
    }

    return {
        ...finalPayload,
        conversation: finalPayload.conversation || createdConversation,
    };
};

export const sendChatMessage = async ({
    message,
    file,
    files,
    jobId,
    sessionId,
    onConversationCreated,
    onProgress,
    onFileResult,
}) => {
    const uploadFiles = Array.isArray(files) && files.length > 0
        ? files.filter(Boolean)
        : file
        ? [file]
        : [];

    let resolvedSessionId = sessionId ?? null;
    let createdConversation = null;

    if (!resolvedSessionId) {
        const titleSeed = resolveTitleSeed(message, uploadFiles);
        createdConversation = await createConversation(titleSeed);
        resolvedSessionId = createdConversation.id;

        if (onConversationCreated) {
            onConversationCreated(createdConversation);
        }
    }

    const formData = new FormData();
    formData.append("message", message || "");
    formData.append("language", getStoredLanguage());

    if (jobId !== undefined && jobId !== null) {
        formData.append("job_id", jobId);
    }
    if (resolvedSessionId !== undefined && resolvedSessionId !== null) {
        formData.append("session_id", resolvedSessionId);
    }

    if (uploadFiles.length > 1) {
        for (const item of uploadFiles) {
            formData.append("files", item);
        }
        return sendChatBatchStream({
            formData,
            createdConversation,
            onProgress,
            onFileResult,
        });
    }

    if (uploadFiles.length === 1) {
        formData.append("file", uploadFiles[0]);
    }

    const response = await api.post("/chat/send", formData);
    return {
        ...response.data,
        conversation: response.data?.conversation || createdConversation,
    };
};
