import api from "../API/axios";

export const pagingSkillList = async (page = 1, pageSize = 25, search = "") => {
    try {
        const trimmedSearch = search.trim();
        const response = await api.get("/skills/list_skills", {
            params: {
                page,
                page_size: pageSize,
                ...(trimmedSearch ? { search: trimmedSearch } : {})
            }
        });
        return response.data;
    } catch (error) {
        throw new Error(error.response?.data?.detail || "Failed to get skills while paging for table");
    }
};

export const createSkill = async (skillData) => {
    try {
        const response = await api.post("/skills/createSkill", skillData);
        return response.data;
    } catch (error) {
        throw new Error(error.response?.data?.detail || "Failed to create skill");
    }
};

export const updateSkill = async ({ skillId, skillData }) => {
    try {
        const response = await api.put(`/skills/updateSkill/${skillId}`, skillData);
        return response.data;
    } catch (error) {
        throw new Error(error.response?.data?.detail || "Failed to update skill");
    }
};

export const getSkillDetail = async (skillId) => {
    try {
        const response = await api.get(`/skills/${skillId}`);
        return response.data;
    } catch (error) {
        throw new Error(error.response?.data?.detail || "Failed to fetch skill details");
    }
};

export const getSkillStats = async () => {
    try {
        const response = await api.get("/skills/get_skill_stats");
        return response.data;
    } catch (error) {
        throw new Error(error.response?.data?.detail || "Failed to get skill stats");
    }
};

export const deleteSkill = async (skillId) => {
    try {
        const response = await api.delete(`/skills/deleteSkill/${skillId}`);
        return response.data;
    } catch (error) {
        throw new Error(error.response?.data?.detail || "Failed to delete skill");
    }
};
