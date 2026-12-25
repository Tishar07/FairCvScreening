import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
    createApplicant,
    updateApplicant,
    uploadApplicantCvToDrive
} from "../../Services/applicantServices";

export const useCreateApplicant = () => {
    const client = useQueryClient();

    return useMutation({
        mutationFn: createApplicant,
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
            client.invalidateQueries({
                queryKey: ["auditLogs"]
            });
            client.invalidateQueries({
                queryKey: ["fairnessEvaluation"]
            });
        }
    });
};

export const useUploadApplicantCvToDrive = () => {
    const client = useQueryClient();

    return useMutation({
        mutationFn: uploadApplicantCvToDrive,
        onSuccess: () => {
            client.invalidateQueries({
                queryKey: ["applications"]
            });
            client.invalidateQueries({
                queryKey: ["jobApplications"]
            });
            client.invalidateQueries({
                queryKey: ["applicantDetail"]
            });
        }
    });
};

export const useUpdateApplicant = () => {
    const client = useQueryClient();

    return useMutation({
        mutationFn: updateApplicant,
        onSuccess: (_data, variables) => {
            client.invalidateQueries({
                queryKey: ["applications"]
            });
            client.invalidateQueries({
                queryKey: ["jobApplications"]
            });
            client.invalidateQueries({
                queryKey: ["applicantDetail", variables.applicationId]
            });
            client.invalidateQueries({
                queryKey: ["dashboard"]
            });
            client.invalidateQueries({
                queryKey: ["auditLogs"]
            });
            client.invalidateQueries({
                queryKey: ["applicationAuditTrail", variables.applicationId]
            });
            client.invalidateQueries({
                queryKey: ["fairnessEvaluation"]
            });
        }
    });
};
