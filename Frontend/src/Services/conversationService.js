import api from "../API/axios";

export const createConversation = async (message) => {
  try {
    const res = await api.post("/chat/createConversation", {
      message: message || "",
    });
    return res.data;
  } catch (error) {
    console.error("Error creating conversation:", error);
    throw error;
  }
};

export const getConversations = async (page = 1, pageSize = 15) => {
  try {
    const res = await api.get("/chat/conversations", {
      params: { page, page_size: pageSize },
    });
    return res.data;
  } catch (error) {
    console.error("Error fetching conversations:", error);
    throw error;
  }
};

export const getConversationMessages = async (conversationId) => {
  try {
    const res = await api.get(`/chat/conversations/${conversationId}/messages`);
    return res.data;
  } catch (error) {
    console.error("Error fetching conversation messages:", error);
    throw error;
  }
};

export const deleteConversation = async (conversationId) => {
  try {
    const res = await api.delete(`/chat/conversations/${conversationId}`);
    return res.data;
  } catch (error) {
    console.error("Error deleting conversation:", error);
    throw error;
  }
};


