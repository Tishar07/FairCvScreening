import api from "../API/axios";
import { getStoredLanguage } from "../i18n/translations";

export const listApplications = async (skip = 0, limit = 10, search = "") => {
    try {
        const trimmedSearch = search.trim();
        const response = await api.get("/applicants/list_applications", {
            params: {
                skip,
                limit,
                ...(trimmedSearch ? { search: trimmedSearch } : {})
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
        const payload = {
            ...rest,
            language: rest.language || getStoredLanguage(),
        };
        if (file) {
            const formData = new FormData();
            formData.append("payload", JSON.stringify(payload));
            formData.append("file", file);
            const response = await api.post("/applicants/createApplicant", formData, {
                headers: {
                    "Content-Type": "multipart/form-data"
                }
            });
            return response.data;
        }

        const response = await api.post("/applicants/createApplicant", payload);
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
        const detail = error.response?.data?.detail || "Failed to upload CV to Google Drive";
        const err = new Error(detail);
        err.status = error.response?.status;
        err.isDriveAuthError =
            error.response?.status === 401 &&
            (error.response?.headers?.["x-drive-auth-error"] === "true" ||
                String(detail).toLowerCase().includes("google") ||
                String(detail).toLowerCase().includes("drive"));
        throw err;
    }
};

export const fetchApplicantCvPdf = async ({ cvId, accessToken = null, signal = null }) => {
    try {
        const headers = accessToken ? { "X-Google-Access-Token": accessToken } : undefined;
        const response = await api.get(`/applicants/viewCvPdf/${cvId}`, {
            responseType: "arraybuffer",
            headers,
            signal
        });
        return {
            data: new Uint8Array(response.data),
            contentType: response.headers?.["content-type"] || "application/pdf"
        };
    } catch (error) {
        if (error?.name === "CanceledError" || error?.code === "ERR_CANCELED") {
            throw error;
        }
        let detail = "Failed to load CV from Google Drive";
        const rawData = error.response?.data;
        if (rawData instanceof ArrayBuffer) {
            try {
                const decoded = new TextDecoder().decode(rawData);
                const parsed = JSON.parse(decoded);
                if (parsed?.detail) {
                    detail = parsed.detail;
                }
            } catch {
                // Keep default message when response body is not JSON.
            }
        } else if (rawData?.detail) {
            detail = rawData.detail;
        }

        const err = new Error(detail);
        err.status = error.response?.status;
        err.isDriveAuthError =
            error.response?.status === 401 &&
            (error.response?.headers?.["x-drive-auth-error"] === "true" ||
                String(detail).toLowerCase().includes("google") ||
                String(detail).toLowerCase().includes("drive"));
        throw err;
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
