import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createDepartment, updateDepartment } from "../../Services/departmentServices";

export const useCreateDepartment = () => {
    const client = useQueryClient();
    return useMutation({
        mutationFn: createDepartment,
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
        }
    });
};

export const useUpdateDepartment = () => {
    const client = useQueryClient();

    return useMutation({
        mutationFn: updateDepartment,
        onSuccess: (_data, variables) => {
            client.invalidateQueries({
                queryKey: ["departments"]
            });
            client.invalidateQueries({
                queryKey: ["departmentStats"]
            });
            client.invalidateQueries({
                queryKey: ["departmentDetail", variables.departmentId]
            });
            client.invalidateQueries({
                queryKey: ["departmentList"]
            });
            client.invalidateQueries({
                queryKey: ["jobs"]
            });
            client.invalidateQueries({
                queryKey: ["dashboard"]
            });
        }
    });
};
