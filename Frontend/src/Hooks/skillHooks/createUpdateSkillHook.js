import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createSkill, updateSkill } from "../../Services/skillServices";

export const useCreateSkill = () => {
    const client = useQueryClient();
    return useMutation({
        mutationFn: createSkill,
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
        }
    });
};

export const useUpdateSkill = () => {
    const client = useQueryClient();

    return useMutation({
        mutationFn: updateSkill,
        onSuccess: (_data, variables) => {
            client.invalidateQueries({
                queryKey: ["skills"]
            });
            client.invalidateQueries({
                queryKey: ["skillStats"]
            });
            client.invalidateQueries({
                queryKey: ["skillDetail", variables.skillId]
            });
            client.invalidateQueries({
                queryKey: ["jobSkills"]
            });
            client.invalidateQueries({
                queryKey: ["jobDetail"]
            });
        }
    });
};
