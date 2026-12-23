import api from "../API/axios";

export const ensureDriveFolders = async (accessToken = null) => {
    const payload = accessToken ? { access_token: accessToken } : {};
    const res = await api.post("/drive/folders/ensure", payload);
    return res.data;
};

export const getChatCvs = async () => {
    const res = await api.get("/drive/chat-cvs");
    return res.data;
};

export const uploadPendingChatCvs = async ({
    accessToken = null,
    chatCvIds = null,
} = {}) => {
    const payload = {};
    if (accessToken) {
        payload.access_token = accessToken;
    }
    if (Array.isArray(chatCvIds) && chatCvIds.length > 0) {
        payload.chat_cv_ids = chatCvIds;
    }
    const res = await api.post("/drive/chat-cvs/upload", payload);
    return res.data;
};
