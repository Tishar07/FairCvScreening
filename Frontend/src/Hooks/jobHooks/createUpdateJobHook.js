import {useMutation,useQueryClient} from "@tanstack/react-query";
import { createJob, parseJobText, updateJob } from "../../Services/jobServices";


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
            client.invalidateQueries({
                queryKey: ['dashboard']
            });
        }
    })
}

export const useParseJobText = () => {
    const client = useQueryClient();

    return useMutation({
        mutationFn: parseJobText,
        onSuccess: (data) => {
            if (data?.createdSkills?.length > 0) {
                client.invalidateQueries({
                    queryKey: ["jobSkills"]
                });
                client.invalidateQueries({
                    queryKey: ["skills"]
                });
                client.invalidateQueries({
                    queryKey: ["skillStats"]
                });
            }
        }
    });
};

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
            client.invalidateQueries({
                queryKey: ["dashboard"]
            });
        }
    });
};
