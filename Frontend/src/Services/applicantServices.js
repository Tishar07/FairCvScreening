import api from "../API/axios";

export const listApplications = async (skip = 0, limit = 10) => {
    try {
        const response = await api.get("/applicants/list_applications", {
            params: {
                skip,
                limit
            }
        });
        return response.data;
    } catch (error) {
        throw new Error(
            error.response?.data?.detail || "Failed to fetch applications"
        );
    }
};

export const getApplicantDetail = async (applicationId) => {
    try {
        const response = await api.get(`/applicants/get_applicantDetails/${applicationId}`);
        return response.data;
    } catch (error) {
        throw new Error(
            error.response?.data?.detail || "Failed to fetch applicant details"
        );
    }
};

export const createApplicant = async (applicantData) => {
    try {
        const { file, ...rest } = applicantData || {};
        if (file) {
            const formData = new FormData();
            formData.append("payload", JSON.stringify(rest));
            formData.append("file", file);
            const response = await api.post("/applicants/createApplicant", formData, {
                headers: {
                    "Content-Type": "multipart/form-data"
                }
            });
            return response.data;
        }

        const response = await api.post("/applicants/createApplicant", rest);
        return response.data;
    } catch (error) {
        throw new Error(
            error.response?.data?.detail || "Failed to create applicant"
        );
    }
};

export const uploadApplicantCvToDrive = async ({ cvId, file, accessToken = null }) => {
    try {
        const formData = new FormData();
        formData.append("file", file);
        if (accessToken) {
            formData.append("access_token", accessToken);
        }
        const response = await api.post(`/applicants/uploadCvToDrive/${cvId}`, formData, {
            headers: {
                "Content-Type": "multipart/form-data"
            }
        });
        return response.data;
    } catch (error) {
        throw new Error(
            error.response?.data?.detail || "Failed to upload CV to Google Drive"
        );
    }
};

export const updateApplicant = async ({ applicationId, applicantId, applicantData }) => {
    try {
        const response = await api.put(
            `/applicants/updateApplicant/${applicationId}/${applicantId}`,
            applicantData
        );
        return response.data;
    } catch (error) {
        throw new Error(
            error.response?.data?.detail || "Failed to update applicant"
        );
    }
};

export const deleteApplicant = async (applicantId) => {
    try {
        const response = await api.delete(`/applicants/deleteApplicant/${applicantId}`);
        return response.data;
    } catch (error) {
        throw new Error(
            error.response?.data?.detail || "Failed to delete applicant"
        );
    }
};

export const parseApplicantCv = async (file) => {
    try {
        const formData = new FormData();
        formData.append("file", file);
        formData.append("format", "structured_json");

        const response = await api.post("/ocr", formData, {
            headers: {
                "Content-Type": "multipart/form-data"
            }
        });
        return response.data;
    } catch (error) {
        throw new Error(
            error.response?.data?.detail || "Failed to extract CV data"
        );
    }
};
