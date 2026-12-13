import { useQuery } from "@tanstack/react-query";
import { getDepartmentDetail, getDepartmentStats, pagingDepartmentList } from "../../Services/departmentServices";

export const useGetDepartments = (page) => {
    return useQuery({
        queryKey: ["departments", page],
        queryFn: () => pagingDepartmentList(page, 25),
        placeholderData: (previousData) => previousData
    });
};

export const useGetDepartmentDetails = (departmentId) => {
    return useQuery({
        queryKey: ["departmentDetail", departmentId],
        queryFn: () => getDepartmentDetail(departmentId),
        enabled: Boolean(departmentId)
    });
};

export const useGetDepartmentStats = () => {
    return useQuery({
        queryKey: ["departmentStats"],
        queryFn: getDepartmentStats
    });
};
