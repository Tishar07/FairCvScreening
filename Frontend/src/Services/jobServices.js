import api from "../API/axios";

export const fetchJobs = async () => {
    try {
        const response = await api.get("/jobs/get_all_jobs");
        return response.data;
    } catch (error) {
        console.warn("Could not fetch jobs from server:", error?.message || error);
        return [
            {
                id: 0,
                title: "No Jobs Found",
                description: "No job openings are currently available matching your search criteria.",
                location: "",
                level: "",
                numOpenings: 0,
                experienceRequired: 0,
                education: "",
                department: "",
                status: "NO_RESULTS"
            }
        ];
    }
};

export const pagingJobList = async (page = 1, pageSize = 2, search = "")=>{
    try{
        const trimmedSearch = search.trim();
        const response = await api.get("/jobs/list_jobs",{
            params:{
                page: page,
                page_size: pageSize,
                ...(trimmedSearch ? { search: trimmedSearch } : {})
            }
            });
        return response.data
    }catch (error){
        throw new Error(error.response?.data?.detail || "Failed to get job while paging for table");
    }
};

export const createJob = async (jobData) =>{
    try{
        const response = await api.post("/jobs/createJob",jobData)
        return response.data
    }catch(error){
        throw new Error(error.response?.data?.detail || "Failed to create job");
    }
};

export const parseJobText = async (text) => {
    try {
        const response = await api.post("/jobs/parseJobText", { text });
        return response.data;
    } catch (error) {
        throw new Error(
            error.response?.data?.detail || "Failed to extract job details from text"
        );
    }
};

export const updateJob = async ({ jobId, jobData }) => {
    try {
        const response = await api.put(`/jobs/updateJob/${jobId}`, jobData);
        return response.data;
    } catch (error) {
        throw new Error(
            error.response?.data?.detail || "Failed to update job"
        );
    }
};

export const getJobDetail = async (jobId)=>{
    try{
        const response =  await api.get(`/jobs/${jobId}`);
        console.log(response.data)
        return response.data;
    }catch (error){
        console.error("Error fetching job details:", error);
        throw error;
    }
}

export const getJobApplications = async (jobId) => {
    try {
        const response = await api.get(`/jobs/${jobId}/applications`);
        return response.data;
    } catch (error) {
        throw new Error(
            error.response?.data?.detail || "Failed to fetch job applications"
        );
    }
};

export const getJobSkills = async ()=>{
    try{
        const response = await api.get("/jobs/get_jobSkills");
        return response.data;
    }catch(error){
        console.error("Error fetching skills list:", error);
        throw error;
    }
}

export const getJobStats = async () => {
    try {
        const response = await api.get("/jobs/get_job_stats");
        return response.data;
    } catch (error) {
        throw new Error(error.response?.data?.detail || "Failed to get job stats");
    }
};

export const deleteJob = async (jobId)=>{
    try{
        const response = await api.delete(`jobs/deleteJob/${jobId}`);
        return response.data;
    }catch (error){
        console.error("Error deleting job:", error);
        throw error;     
    }
}

