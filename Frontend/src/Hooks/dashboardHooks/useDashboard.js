import { useQuery } from "@tanstack/react-query";
import { getDashboardData } from "../../Services/dashboardServices";

export const useGetDashboardData = (months = 6, latestLimit = 5) => {
    return useQuery({
        queryKey: ["dashboard", months, latestLimit],
        queryFn: () => getDashboardData(months, latestLimit),
        placeholderData: (previousData) => previousData
    });
};
