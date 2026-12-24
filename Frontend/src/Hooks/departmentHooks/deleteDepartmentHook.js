import { useMutation, useQueryClient } from "@tanstack/react-query";
import { deleteDepartment } from "../../Services/departmentServices";

export const useDeleteDepartment = () => {
    const client = useQueryClient();
    return useMutation({
        mutationFn: deleteDepartment,
        onSuccess: () => {
            client.invalidateQueries({
                queryKey: ["departments"]
            });
            client.invalidateQueries({
                queryKey: ["departmentStats"]
            });
            client.invalidateQueries({
                queryKey: ["departmentList"]
            });
            client.invalidateQueries({
                queryKey: ["dashboard"]
            });
        },
        onError: (error) => {
            console.error("Failed to delete department:", error);
        }
    });
};
