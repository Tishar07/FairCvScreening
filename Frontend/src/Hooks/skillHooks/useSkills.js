import { useQuery } from "@tanstack/react-query";
import { getSkillDetail, getSkillStats, pagingSkillList } from "../../Services/skillServices";

export const useGetSkills = (page) => {
    return useQuery({
        queryKey: ["skills", page],
        queryFn: () => pagingSkillList(page, 25),
        placeholderData: (previousData) => previousData
    });
};

export const useGetSkillDetails = (skillId) => {
    return useQuery({
        queryKey: ["skillDetail", skillId],
        queryFn: () => getSkillDetail(skillId),
        enabled: Boolean(skillId)
    });
};

export const useGetSkillStats = () => {
    return useQuery({
        queryKey: ["skillStats"],
        queryFn: getSkillStats
    });
};
