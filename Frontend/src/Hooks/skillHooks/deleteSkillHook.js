import { useMutation, useQueryClient } from "@tanstack/react-query";
import { deleteSkill } from "../../Services/skillServices";

export const useDeleteSkill = () => {
    const client = useQueryClient();
    return useMutation({
        mutationFn: deleteSkill,
        onSuccess: () => {
            client.invalidateQueries({
                queryKey: ["skills"]
            });
            client.invalidateQueries({
                queryKey: ["skillStats"]
            });
            client.invalidateQueries({
                queryKey: ["jobSkills"]
            });
        },
        onError: (error) => {
            console.error("Failed to delete skill:", error);
        }
    });
};
