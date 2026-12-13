import {useMutation,useQueryClient} from "@tanstack/react-query";
import { createJob, updateJob } from "../../Services/jobServices";


export const useCreateJob= () =>{
    const client = useQueryClient();
    return useMutation({
        mutationFn:createJob,
        onSuccess:()=>{
            client.invalidateQueries({
                queryKey: ['jobs']
            });
            client.invalidateQueries({
                queryKey: ['jobStats']
            });
        }
    })
}

export const useUpdateJob = () => {
    const client = useQueryClient();

    return useMutation({
        mutationFn: updateJob,

        onSuccess: (data, variables) => {
            client.invalidateQueries({
                queryKey: ["jobs"]
            });
            client.invalidateQueries({
                queryKey: ["jobStats"]
            });
            client.invalidateQueries({
                queryKey: ["jobDetail", variables.jobId]
            });
        }
    });
};
