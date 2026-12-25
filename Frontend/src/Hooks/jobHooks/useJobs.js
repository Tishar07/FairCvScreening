import { useQuery } from "@tanstack/react-query";
import {
    fetchJobs,
    getJobApplications,
    getJobDetail,
    getJobSkills,
    getJobStats,
    pagingJobList
} from "../../Services/jobServices";



export const useJobs = () => {
    return useQuery({
        queryKey: ["jobs"],
        queryFn: fetchJobs
    });
};

export const useGetJobs = (page, search = "") => {
    return useQuery({
        queryKey: ["jobs", page, search],
        queryFn: () => pagingJobList(page, 25, search),
        placeholderData: (previousData) => previousData
    });
};

export const useGetJobDetails=(jobId)=>{
    return useQuery({
        queryKey:["jobDetail",jobId],
        queryFn: ()=> getJobDetail(jobId),
        enabled: Boolean(jobId)
    });
};

export const useGetJobApplications = (jobId) => {
    return useQuery({
        queryKey: ["jobApplications", jobId],
        queryFn: () => getJobApplications(jobId),
        enabled: Boolean(jobId)
    });
};

export const useGetJobSkill = ()=>{
    return useQuery({
        queryKey:["jobSkills"],
        queryFn: getJobSkills
    });
}

export const useGetJobStats = () => {
    return useQuery({
        queryKey: ["jobStats"],
        queryFn: getJobStats
    });
};