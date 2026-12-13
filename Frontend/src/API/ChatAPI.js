import api from "./axios";
import { createConversation } from "../Services/conversationService";

export const sendChatMessage = async ({
    message,
    file,
    jobId,
    sessionId,
    onConversationCreated,
}) => {
    let resolvedSessionId = sessionId ?? null;
    let createdConversation = null;

    if (!resolvedSessionId) {
        const titleSeed =
            (message && message.trim()) ||
            (file ? file.name : "New Conversation");
        createdConversation = await createConversation(titleSeed);
        resolvedSessionId = createdConversation.id;

        if (onConversationCreated) {
            onConversationCreated(createdConversation);
        }
    }

    const formData = new FormData();
    formData.append("message", message || "");

    if (jobId !== undefined && jobId !== null) {
        formData.append("job_id", jobId);
    }
    if (resolvedSessionId !== undefined && resolvedSessionId !== null) {
        formData.append("session_id", resolvedSessionId);
    }
    if (file) {
        formData.append("file", file);
    }

    const response = await api.post("/chat/send", formData);
    return {
        ...response.data,
        conversation: response.data?.conversation || createdConversation,
    };
};
