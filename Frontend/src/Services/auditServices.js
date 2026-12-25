import api from "../API/axios";

export const getAuditLogs = async ({
    skip = 0,
    limit = 25,
    actorType = "",
    eventCategory = "",
    action = "",
    applicationId = "",
    jobId = "",
    onlyOverrides = false,
    search = ""
} = {}) => {
    try {
        const params = { skip, limit };
        if (actorType) params.actor_type = actorType;
        if (eventCategory) params.event_category = eventCategory;
        if (action) params.action = action;
        if (applicationId !== "" && applicationId !== null) {
            params.application_id = Number(applicationId);
        }
        if (jobId !== "" && jobId !== null) {
            params.job_id = Number(jobId);
        }
        if (onlyOverrides) params.only_overrides = true;
        if (search && search.trim()) params.search = search.trim();

        const response = await api.get("/audit/logs", { params });
        return response.data;
    } catch (error) {
        throw new Error(
            error.response?.data?.detail || "Failed to fetch AI audit logs"
        );
    }
};

export const getApplicationAuditTrail = async (applicationId) => {
    try {
        const response = await api.get(`/audit/application/${applicationId}`);
        return response.data;
    } catch (error) {
        throw new Error(
            error.response?.data?.detail || "Failed to fetch application audit trail"
        );
    }
};

export const getFairnessEvaluation = async () => {
    try {
        const response = await api.get("/audit/fairness-evaluation");
        return response.data;
    } catch (error) {
        throw new Error(
            error.response?.data?.detail || "Failed to load fairness evaluation"
        );
    }
};

export const runCounterfactualFairnessProbe = async ({
    jobId = null,
    includeLiveN8n = false,
    skills = ["Python", "FastAPI", "PostgreSQL"]
} = {}) => {
    try {
        const response = await api.post("/audit/fairness-evaluation/counterfactual-probe", {
            job_id: jobId ? Number(jobId) : null,
            include_live_n8n: Boolean(includeLiveN8n),
            skills
        });
        return response.data;
    } catch (error) {
        throw new Error(
            error.response?.data?.detail || "Failed to run counterfactual fairness probe"
        );
    }
};
