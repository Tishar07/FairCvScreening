import api from "../API/axios";

export const getDepartments = async () => {
    try {
        const res = await api.get("/departments/list_departments");
        const deptList = res.data.map(department => ({
            id: department.id,
            name: department.name
        }));

        return deptList;
    } catch (error) {
        throw new Error(error.response?.data?.detail || "Failed to fetch department");
    }
};

export const pagingDepartmentList = async (page = 1, pageSize = 25, search = "") => {
    try {
        const trimmedSearch = search.trim();
        const response = await api.get("/departments/get_departments", {
            params: {
                page,
                page_size: pageSize,
                ...(trimmedSearch ? { search: trimmedSearch } : {})
            }
        });
        return response.data;
    } catch (error) {
        throw new Error(error.response?.data?.detail || "Failed to get departments while paging for table");
    }
};

export const createDepartment = async (departmentData) => {
    try {
        const response = await api.post("/departments/createDepartment", departmentData);
        return response.data;
    } catch (error) {
        throw new Error(error.response?.data?.detail || "Failed to create department");
    }
};

export const updateDepartment = async ({ departmentId, departmentData }) => {
    try {
        const response = await api.put(`/departments/updateDepartment/${departmentId}`, departmentData);
        return response.data;
    } catch (error) {
        throw new Error(error.response?.data?.detail || "Failed to update department");
    }
};

export const getDepartmentDetail = async (departmentId) => {
    try {
        const response = await api.get(`/departments/${departmentId}`);
        return response.data;
    } catch (error) {
        throw new Error(error.response?.data?.detail || "Failed to fetch department details");
    }
};

export const getDepartmentStats = async () => {
    try {
        const response = await api.get("/departments/get_department_stats");
        return response.data;
    } catch (error) {
        throw new Error(error.response?.data?.detail || "Failed to get department stats");
    }
};

export const deleteDepartment = async (departmentId) => {
    try {
        const response = await api.delete(`/departments/deleteDepartment/${departmentId}`);
        return response.data;
    } catch (error) {
        throw new Error(error.response?.data?.detail || "Failed to delete department");
    }
};
