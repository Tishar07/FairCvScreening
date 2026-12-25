import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
    getApplicationAuditTrail,
    getAuditLogs,
    getFairnessEvaluation,
    runCounterfactualFairnessProbe
} from "../Services/auditServices";

export const useAuditLogs = (filters = {}) => {
    return useQuery({
        queryKey: ["auditLogs", filters],
        queryFn: () => getAuditLogs(filters),
        placeholderData: (previousData) => previousData
    });
};

export const useApplicationAuditTrail = (applicationId) => {
    return useQuery({
        queryKey: ["applicationAuditTrail", applicationId],
        queryFn: () => getApplicationAuditTrail(applicationId),
        enabled: Boolean(applicationId)
    });
};

export const useFairnessEvaluation = () => {
    return useQuery({
        queryKey: ["fairnessEvaluation"],
        queryFn: getFairnessEvaluation
    });
};

export const useRunCounterfactualProbe = () => {
    const client = useQueryClient();

    return useMutation({
        mutationFn: runCounterfactualFairnessProbe,
        onSuccess: () => {
            client.invalidateQueries({ queryKey: ["auditLogs"] });
            client.invalidateQueries({ queryKey: ["fairnessEvaluation"] });
        }
    });
};
