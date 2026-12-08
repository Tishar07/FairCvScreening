import {useMutation,useQueryClient} from "@tanstack/react-query";
import { deleteJob } from "../../Services/jobServices";

export const useDeleteJob =()=>{
    const client = useQueryClient();
    return useMutation({
        mutationFn: deleteJob,
        onSuccess : ()=>{
            client.invalidateQueries({
                queryKey: ["jobs"]
            }); 
        },
        onError: (error) => {
            console.error("Failed to delete job:", error);
        }
    })
}