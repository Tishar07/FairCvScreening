import { useMutation, useQueryClient } from "@tanstack/react-query";
import { deleteApplicant } from "../../Services/applicantServices";

export const useDeleteApplicant = () => {
    const client = useQueryClient();

    return useMutation({
        mutationFn: deleteApplicant,
        onSuccess: () => {
            client.invalidateQueries({
                queryKey: ["applications"]
            });
            client.invalidateQueries({
                queryKey: ["jobApplications"]
            });
            client.invalidateQueries({
                queryKey: ["dashboard"]
            });
        },
        onError: (error) => {
            console.error("Failed to delete applicant:", error);
        }
    });
};
