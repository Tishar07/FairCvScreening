import api from "../API/axios";

export const getDashboardData = async (months = 6, latestLimit = 5) => {
    try {
        const response = await api.get("/dashboard/get_dashboard_data", {
            params: {
                months,
                latest_limit: latestLimit
            }
        });
        return response.data;
    } catch (error) {
        throw new Error(
            error.response?.data?.detail || "Failed to load dashboard overview"
        );
    }
};
