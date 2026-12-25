import { useQuery } from "@tanstack/react-query";
import { getApplicantDetail, listApplications } from "../../Services/applicantServices";

export const useGetApplications = (skip = 0, limit = 10, search = "") => {
    return useQuery({
        queryKey: ["applications", skip, limit, search],
        queryFn: () => listApplications(skip, limit, search),
        placeholderData: (previousData) => previousData
    });
};

export const useGetApplicantDetails = (applicationId) => {
    return useQuery({
        queryKey: ["applicantDetail", applicationId],
        queryFn: () => getApplicantDetail(applicationId),
        enabled: Boolean(applicationId)
    });
};
